// Kosten im Energie-Dashboard von Home Assistant. Bei externer Statistik (demohaus:…) nimmt Home Assistant keinen
// festen Preis, nur eine eigene Kosten-Statistik (stat_cost, bei der Einspeisung stat_compensation). Der Einrichter
// rechnet sie aus den Stundenwerten des Demohaushalts: Menge × Arbeitspreis des Vertrags, der an dem Tag gilt
// (Strom und Einspeisung ct/kWh, Wasser Trink- plus Schmutzwasser ct/m³). Ohne Grundpreis, Boni und
// Netzentgelt-Zeitfenster: Das Dashboard zeigt die Arbeitskosten, die Abrechnung bleibt im Energietracker.
//
// Form wie homeassistant.json (D1): ganze Zehntausendstel Euro je Stunde ab `start`, damit dieselben Bausteine
// (haZeilen/haMeta/haEinspielen aus tools/demohaus.mjs) sie einspielen.

const SKALA = 0.0001;   // 1/100 Cent
const H = 3600e3;
const TAG = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Arbeitspreis in Euro je Einheit am Tag `d` aus den Verträgen eines Zählers (ohne Schattenverträge). */
export function preisAm(vertraege, d) {
    const gilt = vertraege.filter((c) => !c.is_shadow && (!c.start || c.start <= d) && (!c.end || d <= c.end));
    const c = gilt.sort((a, b) => String(b.start ?? '').localeCompare(String(a.start ?? '')))[0];
    if (!c) return null;
    const stufe = (liste, feld) => {
        const p = (Array.isArray(liste) ? liste : []).filter((x) => x.from <= d && Number.isFinite(Number(x[feld])))
            .sort((a, b) => b.from.localeCompare(a.from))[0];
        return p ? Number(p[feld]) : null;
    };
    if (c.trinkwasser) {   // Wasser: Trinkwasser plus Schmutzwasser nach Menge (Niederschlag geht nach Fläche)
        const t = stufe(c.trinkwasser.working_prices, 'ct_per_m3');
        const s = c.schmutzwasser?.basis === 'trinkwasser' ? stufe(c.schmutzwasser.working_prices, 'ct_per_m3') : 0;
        return t === null ? null : (t + (s ?? 0)) / 100;
    }
    const ct = stufe(c.working_prices, 'ct_per_kwh');
    return ct === null ? null : ct / 100;
}

/**
 * Kosten-Statistiken für alle Zähler mit eigenem Vertrag. `backup` = ausgerichtete Sicherung (Verträge), `ha` =
 * homeassistant.json (ausgerichtet). Liefert die neuen Statistiken und die Energie-Einstellungen mit stat_cost /
 * stat_compensation.
 */
export function kostenStatistiken(backup, ha, sprache = 'de') {
    const zaehler = new Map();
    for (const u of Object.values(backup.utilities ?? {})) {
        for (const m of u.meters ?? []) {
            if (!m.external_id) continue;
            const v = (u.contracts ?? []).filter((c) => c.meter_id === m.id);
            if (v.length) zaehler.set(m.external_id, v);
        }
    }
    const neu = [];
    const kostenId = new Map();
    for (const s of ha.statistics ?? []) {
        const key = String(s.statistic_id).replace(/^demohaus:/, '');
        const vertraege = zaehler.get(key);
        if (!vertraege || !Array.isArray(s.values)) continue;
        const t0 = Date.parse(s.start);
        let roh = 0; let gerundet = 0; let tag = null; let preis = null; let bis = -Infinity;
        const values = s.values.map((v, i) => {
            const t = t0 + i * H;
            if (t >= bis) {   // Preis je Ortstag neu nachsehen
                tag = TAG.format(new Date(t));
                preis = preisAm(vertraege, tag) ?? preis ?? 0;
                bis = t + H;
            }
            roh += v * s.scale * preis;
            const neuGerundet = Math.round(roh / SKALA);
            const d = neuGerundet - gerundet;
            gerundet = neuGerundet;
            return d;
        });
        const id = `${s.statistic_id}_${key === 'pv_einspeisung' ? 'verguetung' : 'kosten'}`;
        const wort = key === 'pv_einspeisung' ? (sprache === 'en' ? 'compensation' : 'Vergütung') : (sprache === 'en' ? 'cost' : 'Kosten');
        neu.push({ statistic_id: id, name: `${s.name} ${wort}`, source: s.source ?? 'demohaus', unit_of_measurement: 'EUR', unit_class: null,
            has_mean: false, mean_type: 0, start: s.start, scale: SKALA, state_start: 0, values });
        kostenId.set(s.statistic_id, id);
    }
    const energy = JSON.parse(JSON.stringify(ha.energy ?? {}));
    for (const q of energy.energy_sources ?? []) {
        if (q.type === 'grid') {
            if (q.stat_energy_from && kostenId.has(q.stat_energy_from)) q.stat_cost = kostenId.get(q.stat_energy_from);
            if (q.stat_energy_to && kostenId.has(q.stat_energy_to)) q.stat_compensation = kostenId.get(q.stat_energy_to);
        } else if (q.type === 'water' || q.type === 'gas') {
            if (q.stat_energy_from && kostenId.has(q.stat_energy_from)) q.stat_cost = kostenId.get(q.stat_energy_from);
        }
    }
    return { statistiken: neu, energy };
}
