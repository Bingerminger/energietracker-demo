// evcc vorbereiten, bevor der Container startet: Konfiguration mit den Namen des Haushalts und eine Datenbank mit
// den Ladevorgängen des Demohaushalts. Danach Administratorpasswort setzen (sonst fragt evcc beim ersten Aufruf
// der Einstellungen jeden danach, der die Seite öffnet).
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { http } from './basis.mjs';
import { t } from './texte.mjs';

const HIER = new URL('../evcc/', import.meta.url);

// Tabelle `sessions` wortgleich wie evcc 0.319.0 sie anlegt (werkzeug/evcc-schema.sh liest sie aus einem
// Probe-Container). Die übrigen Tabellen legt evcc beim ersten Start selbst an (GORM AutoMigrate).
export const SESSIONS_DDL = readFileSync(new URL('sessions.sql', HIER), 'utf8').trim();

const json = (s) => JSON.stringify(String(s));
const zahl = (x, standard) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : standard);

/**
 * evcc.yaml aus der Vorlage; `haus` aus den Daten des Haushalts (Namen, Leistung). `film` (./demohaus up --film):
 * Sonne wie an einem klaren Mittag statt nach der Uhrzeit.
 */
export function evccYaml(haus, sprache, film = false) {
    const en = sprache === 'en';
    const werte = {
        FILM: film ? 'true' : 'false',
        HAUS: json(haus.titel ?? (en ? 'Demo house' : 'Demohaus')),
        LADEPUNKT: json(haus.ladepunkt ?? 'Garage'),
        FAHRZEUG: json(haus.fahrzeug ?? (en ? 'Company car' : 'Dienstwagen')),
        WAERMEPUMPE: json(en ? 'Heat pump' : 'Wärmepumpe'),
        PV_KWP: zahl(haus.pv_kwp, 9.8),
        SPEICHER_KWH: zahl(haus.speicher_kwh, 10),
        SPEICHER_KW: zahl(haus.speicher_kw, 5),
        AUTO_KWH: zahl(haus.auto_kwh, 64),
        PREIS_NETZ: zahl(haus.preis_netz, 0.32),
        PREIS_EINSPEISUNG: zahl(haus.preis_einspeisung, 0.08),
    };
    let text = readFileSync(new URL('evcc.yaml', HIER), 'utf8');
    for (const [k, v] of Object.entries(werte)) text = text.split(`{{${k}}}`).join(String(v));
    const offen = text.match(/\{\{[A-Z_]+\}\}/g);
    if (offen) throw new Error(t('e.c_platzhalter', { liste: offen.join(', ') }));
    return text;
}

/** Zeitstempel wie evcc ihn schreibt: „2026-12-01 18:00:00+01:00“ (Ortszeit mit Versatz). */
export function evccZeit(iso) {
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?[+-]\d{2}:\d{2}$/.test(String(iso))) return String(iso);   // schon so
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) throw new Error(t('e.c_zeit', { wert: iso }));
    const teile = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
    }).formatToParts(d).map((p) => [p.type, p.value]));
    const versatz = teile.timeZoneName === 'GMT' ? '+00:00' : teile.timeZoneName.replace('GMT', '');
    return `${teile.year}-${teile.month}-${teile.day} ${teile.hour}:${teile.minute}:${teile.second}${versatz}`;
}

/**
 * Datenbank anlegen (nur wenn es noch keine gibt: evcc schreibt danach selbst hinein). Erst in eine temporäre
 * Datei, dann umbenennen, damit ein Abbruch keine halbe Datenbank hinterlässt.
 */
export function evccDatenbank(datei, sitzungen) {
    if (existsSync(datei)) return { neu: false, anzahl: null };
    const tmp = `${datei}.neu`;
    rmSync(tmp, { force: true });
    const db = new DatabaseSync(tmp);
    try {
        db.exec(SESSIONS_DDL);
        const ins = db.prepare(`INSERT INTO sessions (created, finished, loadpoint, identifier, vehicle, odometer, meter_start_kwh,
            meter_end_kwh, charged_kwh, charge_duration, soc_start, soc_end, added_range, solar_percentage, price, price_per_kwh,
            co2_per_kwh, reference_price_per_kwh, reference_co2_per_kwh) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
        db.exec('BEGIN');
        for (const s of sitzungen) {
            ins.run(evccZeit(s.created), evccZeit(s.finished), s.loadpoint, s.identifier ?? '', s.vehicle, s.odometer ?? null,
                s.meter_start_kwh ?? null, s.meter_end_kwh ?? null, s.charged_kwh, s.charge_duration ?? null, s.soc_start ?? null,
                s.soc_end ?? null, s.added_range ?? null, s.solar_percentage ?? null, s.price ?? null, s.price_per_kwh ?? null,
                s.co2_per_kwh ?? null, s.reference_price_per_kwh ?? null, s.reference_co2_per_kwh ?? null);
        }
        db.exec('COMMIT');
    } finally {
        db.close();
    }
    renameSync(tmp, datei);
    return { neu: true, anzahl: sitzungen.length };
}

export function evccKonfiguration(ordner, haus, sprache, film = false) {
    const ziel = join(ordner, 'evcc.yaml');
    const text = evccYaml(haus, sprache, film);
    const alt = existsSync(ziel) ? readFileSync(ziel, 'utf8') : null;
    if (alt === text) return false;
    writeFileSync(ziel, text);
    return true;
}

/** Administratorpasswort setzen, wenn noch keins gesetzt ist; liefert 'gesetzt' | 'war-gesetzt'. */
export async function evccPasswort(base, passwort) {
    const st = await http('GET', `${base}/api/auth/status`);
    if (st.status !== 501) return 'war-gesetzt';   // 501 = noch kein Passwort (server/http_auth.go)
    const r = await http('PUT', `${base}/api/auth/password`, { json: { current: '', new: passwort } });
    if (r.status >= 300) throw new Error(t('e.c_passwort', { status: r.status, text: r.text.slice(0, 80) }));
    return 'gesetzt';
}
