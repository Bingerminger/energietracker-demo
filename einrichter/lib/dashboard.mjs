// Dashboard aus der Vorlage der Integration (examples/dashboard.yaml) mit den Entity-IDs des Demohauses.
// Quelle: `dashboardAusVorlage` in tools/farm/vm-pruefen.mjs des App-Repos (Bingerminger/energietracker, Zweig main,
// Stand v3.14.0), kopiert: Platzhalter → Entity-ID über die unique_id der Integration, Abschnitte von Verbrauchsarten,
// die der Haushalt nicht hat, fallen weg (wie Schritt 2 der Anleitung in der Vorlage).

// Platzhalter in examples/dashboard.yaml (Integration 1.2.0): Gerät → Verbrauchsart, Sensor → Schlüssel der Integration
const DASH_ART = { ELECTRICITY: 'strom', GAS: 'gas', WATER: 'wasser', DISTRICT_HEATING: 'fernwaerme', HEATING_OIL: 'heizoel',
    PELLETS: 'pellets', PV_FEED_IN: 'pv_einspeisung', PV_GENERATION: 'pv_erzeugung', HEAT: 'waerme' };
const DASH_SENSOR = { BALANCE: 'balance', CONSUMPTION_THIS_YEAR: 'year_to_date', FORECAST_12_MONTHS: 'forecast_12m',
    DAYS_SINCE_READING: 'days_since_reading', STOCK: 'tank_stock', FILL_LEVEL: 'tank_level', STILL_OUTSTANDING: 'payouts_open' };
const DASH_TODO = { TO_DO: 'todo_count', NEXT_ITEM: 'todo_next', NEXT_ITEM_DUE: 'todo_next_date', NEXT_APPOINTMENT: 'todo_upcoming',
    NEXT_APPOINTMENT_ON: 'todo_upcoming_date' };

/** Vorlage füllen: Platzhalter → Entity-ID über unique_id; Abschnitte fehlender Verbrauchsarten weg; Rest unbekannt. */
export function dashboardAusVorlage(vorlage, summary, eintraege) {
    const inst = summary.instance_id;
    const nachUid = new Map(eintraege.map((e) => [e.unique_id, e.entity_id]));
    const zaehler = (art) => {
        const m = (summary.meters ?? []).filter((x) => x.utility === art);
        return m.find((x) => x.contract) ?? m.find((x) => !x.is_sub_meter) ?? m[0] ?? null;
    };
    const aufloesen = (ph) => {
        const name = ph.slice('sensor.'.length);
        if (name.startsWith('ENERGIETRACKER_')) return nachUid.get(`${inst}_${DASH_TODO[name.slice(15)]}`) ?? null;
        const praefix = Object.keys(DASH_ART).sort((a, b) => b.length - a.length).find((p) => name.startsWith(`${p}_`));
        const m = praefix ? zaehler(DASH_ART[praefix]) : null;
        const key = praefix ? DASH_SENSOR[name.slice(praefix.length + 1)] : null;
        return m && key ? nachUid.get(`${inst}_${m.key}_${key}`) ?? null : null;
    };
    const ph = (x) => JSON.stringify(x).match(/sensor\.[A-Z][A-Z0-9_]*/g) ?? [];
    const cfg = JSON.parse(JSON.stringify(vorlage));
    let weg = 0;
    for (const v of cfg.views ?? []) {
        for (const feld of ['sections', 'cards']) {
            if (!Array.isArray(v[feld])) continue;
            v[feld] = v[feld].filter((s) => { const ok = ph(s).every((p) => aufloesen(p)); if (!ok) weg++; return ok; });
        }
    }
    let text = JSON.stringify(cfg);
    for (const p of new Set(ph(cfg))) text = text.split(p).join(aufloesen(p));
    return { config: JSON.parse(text), weg, offen: ph(JSON.parse(text)) };
}

/** Webseiten-Dashboard („Webseite“ in Home Assistant): die Seite füllt den ganzen Bereich neben der Seitenleiste. */
export function webseite(url) {
    return { strategy: { type: 'iframe', url } };
}
