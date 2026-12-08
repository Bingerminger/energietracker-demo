// Daten des Demohaushalts: holen (GitHub oder lokaler Ordner), prüfen, ausrichten, für die Dienste lesen.
//
// Die Daten und das Werkzeug tools/demohaus.mjs entstehen im App-Repo (Bingerminger/energietracker,
// demo-data/demohaus/). Das Demohaus lädt sie zum Stand DATEN_REF und prüft jede Datei gegen daten.sha256, bevor
// es etwas davon ausführt. Für die Entwicklung kopiert `demohaus up` mit DEMOHAUS_QUELLE einen lokalen Checkout
// hinein (dann ohne Prüfsummen, mit Hinweis).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

export const ZUSTAND = '/zustand';
export const QUELLE = join(ZUSTAND, 'quelle');
export const DATEN = join(ZUSTAND, 'daten');
export const GEHEIM = join(ZUSTAND, 'geheim');
const STAND = join(ZUSTAND, 'stand.json');
const LISTE = new URL('../daten.sha256', import.meta.url);
const APP_REPO = 'Bingerminger/energietracker';
const INT_REPO = 'Bingerminger/energietracker-integration';

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// ── Stand der Einrichtung (welche Schritte erledigt sind) ──────────────────
export function stand() {
    try { return JSON.parse(readFileSync(STAND, 'utf8')); } catch { return {}; }
}
export function standSetzen(teil) {
    const s = { ...stand(), ...teil, geaendert: new Date().toISOString() };
    mkdirSync(ZUSTAND, { recursive: true });
    writeFileSync(`${STAND}.neu`, JSON.stringify(s, null, 2));
    renameSync(`${STAND}.neu`, STAND);
    return s;
}
export function geheim(name, wert) {
    mkdirSync(GEHEIM, { recursive: true, mode: 0o700 });
    const f = join(GEHEIM, name);
    if (wert === undefined) { try { return readFileSync(f, 'utf8').trim(); } catch { return null; } }
    writeFileSync(f, String(wert), { mode: 0o600 });
    chmodSync(f, 0o600);
    return wert;
}

// ── Holen ───────────────────────────────────────────────────────────────────
/** Liste der Dateien aus dem App-Repo mit Prüfsumme (Format von sha256sum: „<hash>  <pfad>“, „-“ = noch offen). */
export function dateiliste() {
    return readFileSync(LISTE, 'utf8').split('\n').map((z) => z.trim()).filter((z) => z && !z.startsWith('#'))
        .map((z) => { const [hash, pfad] = z.split(/\s+/); return { hash, pfad }; });
}

export async function laden(url, { versuche = 3 } = {}) {
    let fehler;
    for (let i = 1; i <= versuche; i++) {
        try {
            const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(120000), headers: { 'User-Agent': 'energietracker-demohaus' } });
            if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
            return Buffer.from(await r.arrayBuffer());
        } catch (e) { fehler = e; if (i < versuche) await new Promise((res) => setTimeout(res, 2000 * i)); }
    }
    throw new Error(`${url}: ${fehler?.message ?? fehler}`);
}

/** Dateien aus dem App-Repo zum Stand `ref` holen und prüfen. */
export async function quelleVonGithub(ref) {
    const liste = dateiliste();
    const offen = liste.filter((d) => !/^[0-9a-f]{64}$/.test(d.hash));
    if (offen.length) throw new Error(`Prüfsummen fehlen in daten.sha256 für ${offen.map((d) => d.pfad).join(', ')}`);
    const tmp = `${QUELLE}.neu`;
    rmSync(tmp, { recursive: true, force: true });
    for (const d of liste) {
        const buf = await laden(`https://raw.githubusercontent.com/${APP_REPO}/${encodeURIComponent(ref)}/${d.pfad}`);
        const ist = sha256(buf);
        if (ist !== d.hash) throw new Error(`${d.pfad}: Prüfsumme falsch (${ist.slice(0, 12)}… statt ${d.hash.slice(0, 12)}…)`);
        const ziel = join(tmp, sicherPfad(d.pfad));
        mkdirSync(dirname(ziel), { recursive: true });
        writeFileSync(ziel, buf);
    }
    rmSync(QUELLE, { recursive: true, force: true });
    renameSync(tmp, QUELLE);
    return liste.length;
}

/** Abgleich einer lokal geladenen Quelle mit der Liste (nur Hinweise, die Entwicklung darf abweichen). */
export function quelleVergleichen() {
    return dateiliste().map((d) => {
        const f = join(QUELLE, sicherPfad(d.pfad));
        if (!existsSync(f)) return { ...d, zustand: 'fehlt' };
        const ist = sha256(readFileSync(f));
        return { ...d, ist, zustand: d.hash === ist ? 'gleich' : (/^[0-9a-f]{64}$/.test(d.hash) ? 'anders' : 'offen') };
    });
}

function sicherPfad(p) {
    const n = normalize(p);
    if (n.startsWith('/') || n.split('/').includes('..')) throw new Error(`Pfad nicht erlaubt: ${p}`);
    return n;
}

// ── Integration aus dem Release-ZIP ─────────────────────────────────────────
/** Namen im ZIP aus dem zentralen Verzeichnis (ohne Pakete), um Pfade vor dem Auspacken zu prüfen. */
export function zipNamen(buf) {
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP: Ende des Verzeichnisses fehlt');
    const anzahl = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);
    const namen = [];
    for (let k = 0; k < anzahl; k++) {
        if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP: Verzeichnis beschädigt');
        const ln = buf.readUInt16LE(p + 28); const le = buf.readUInt16LE(p + 30); const lc = buf.readUInt16LE(p + 32);
        namen.push(buf.toString('utf8', p + 46, p + 46 + ln));
        p += 46 + ln + le + lc;
    }
    return namen;
}

export function integrationVersion(ordner) {
    try { return String(JSON.parse(readFileSync(join(ordner, 'manifest.json'), 'utf8')).version ?? '') || null; } catch { return null; }
}

/** ZIP laden, Prüfsumme und Pfade prüfen, nach `ziel` auspacken (alter Stand wird ersetzt). */
export async function integrationInstallieren(version, pruefsumme, ziel) {
    const buf = await laden(`https://github.com/${INT_REPO}/releases/download/${encodeURIComponent(version)}/energietracker.zip`);
    const ist = sha256(buf);
    if (ist !== pruefsumme) throw new Error(`energietracker.zip ${version}: Prüfsumme falsch (${ist.slice(0, 12)}… statt ${String(pruefsumme).slice(0, 12)}…)`);
    const namen = zipNamen(buf);
    const boese = namen.filter((n) => n.startsWith('/') || n.includes('\\') || n.split('/').includes('..'));
    if (boese.length) throw new Error(`energietracker.zip: Pfade nicht erlaubt: ${boese.join(', ')}`);
    if (!namen.includes('manifest.json')) throw new Error('energietracker.zip: manifest.json fehlt');
    const tmp = '/tmp/integration';
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    writeFileSync(join(tmp, 'energietracker.zip'), buf);
    const neu = `${ziel}.neu`;
    rmSync(neu, { recursive: true, force: true });
    mkdirSync(neu, { recursive: true });
    execFileSync('unzip', ['-q', '-o', join(tmp, 'energietracker.zip'), '-d', neu], { stdio: ['ignore', 'inherit', 'inherit'] });
    const v = integrationVersion(neu);
    if (`v${v}` !== version && v !== version) throw new Error(`energietracker.zip: Version ${v} statt ${version}`);
    rmSync(ziel, { recursive: true, force: true });
    mkdirSync(dirname(ziel), { recursive: true });
    renameSync(neu, ziel);
    rmSync(tmp, { recursive: true, force: true });
    return { dateien: namen.length, version: v };
}

// ── Dashboard-Vorlage der Integration ───────────────────────────────────────
// examples/ steckt nicht im Release-ZIP. Das Demohaus lädt die Vorlage deshalb zu einem festen Commit des
// Integrations-Repos (DASHBOARD_REF) und prüft sie gegen die Prüfsumme aus versions.env: dashboard.de.yaml für ein
// deutsches Haus, dashboard.yaml für ein englisches. Für die Entwicklung legt `demohaus up` mit
// DEMOHAUS_QUELLE_INTEGRATION die Dateien eines lokalen Checkouts nach VORLAGE_LOKAL (nur für diesen Lauf).
export const VORLAGE = join(ZUSTAND, 'vorlage');
export const VORLAGE_LOKAL = join(ZUSTAND, 'vorlage-lokal');

/** Datei und Prüfsumme der Vorlage für die Sprache des Hauses. */
export function vorlageFuer(sprache, env = process.env) {
    return sprache === 'de'
        ? { datei: 'dashboard.de.yaml', pruefsumme: env.DASHBOARD_DE_SHA256 }
        : { datei: 'dashboard.yaml', pruefsumme: env.DASHBOARD_SHA256 };
}

/**
 * Vorlage holen und unter VORLAGE ablegen: aus dem lokalen Checkout (`lokal`, Abweichung von der Prüfsumme nur als
 * Hinweis) oder von GitHub zum Commit `ref` (Prüfsumme muss stimmen). Liefert {datei, quelle, gleich}.
 */
export async function vorlageHolen(sprache, { ref, lokal = false, env = process.env } = {}) {
    const { datei, pruefsumme } = vorlageFuer(sprache, env);
    let buf;
    if (lokal) {
        const f = join(VORLAGE_LOKAL, 'examples', datei);
        if (!existsSync(f)) throw new Error(`examples/${datei} fehlt im lokalen Checkout (DEMOHAUS_QUELLE_INTEGRATION)`);
        buf = readFileSync(f);
    } else {
        rmSync(VORLAGE_LOKAL, { recursive: true, force: true });
        if (!/^[0-9a-f]{40}$/.test(String(ref))) throw new Error(`DASHBOARD_REF ist kein Commit: ${ref}`);
        if (!/^[0-9a-f]{64}$/.test(String(pruefsumme))) throw new Error(`Prüfsumme für examples/${datei} fehlt in versions.env`);
        buf = await laden(`https://raw.githubusercontent.com/${INT_REPO}/${ref}/examples/${datei}`);
        const ist = sha256(buf);
        if (ist !== pruefsumme) throw new Error(`examples/${datei}: Prüfsumme falsch (${ist.slice(0, 12)}… statt ${String(pruefsumme).slice(0, 12)}…)`);
    }
    mkdirSync(VORLAGE, { recursive: true });
    writeFileSync(join(VORLAGE, `${datei}.neu`), buf);
    renameSync(join(VORLAGE, `${datei}.neu`), join(VORLAGE, datei));
    return { datei, quelle: lokal ? 'lokal' : ref, gleich: sha256(buf) === pruefsumme };
}

/** Die abgelegte Vorlage für die Sprache des Hauses (von `vorbereiten` geholt und geprüft). */
export function dashboardVorlage(sprache) {
    const { datei } = vorlageFuer(sprache);
    const f = join(VORLAGE, datei);
    if (!existsSync(f)) throw new Error(`Dashboard-Vorlage ${datei} fehlt (erst ./demohaus up)`);
    return { datei, text: readFileSync(f, 'utf8') };
}

// ── Ausrichten und Lesen ────────────────────────────────────────────────────
export const DATEIEN = ['energietracker.json', 'homeassistant.json', 'evcc.json'];
// Pflicht in der Quelle: ohne viertelstunden.json legte das Werkzeug die Sicherung still ohne Viertelstunden an
const QUELL_DATEIEN = [...DATEIEN, 'truth.json', 'viertelstunden.json'];
const QUELL_ORDNER = join(QUELLE, 'demo-data', 'demohaus');

export const WERKZEUG = join(QUELLE, 'tools', 'demohaus.mjs');

/**
 * tools/demohaus.mjs ausrichten: verschiebt alle Fassungen um dieselben ganzen Tage (letzter Tag = gestern) und
 * übersetzt mit --sprache en (demo-data/translations.json). Erst in einen neuen Ordner, dann tauschen.
 */
export function ausrichten(heute, sprache) {
    for (const f of QUELL_DATEIEN) if (!existsSync(join(QUELL_ORDNER, f))) throw new Error(`Daten fehlen: demo-data/demohaus/${f}`);
    if (!existsSync(WERKZEUG)) throw new Error('tools/demohaus.mjs fehlt in der Quelle');
    const tmp = `${DATEN}.neu`;
    rmSync(tmp, { recursive: true, force: true });
    execFileSync(process.execPath, [WERKZEUG, 'ausrichten', '--heute', heute, '--sprache', sprache, '--aus', QUELL_ORDNER, '--nach', tmp],
        { stdio: ['ignore', 'inherit', 'inherit'], cwd: QUELLE, timeout: 300000 });
    for (const f of DATEIEN) if (!existsSync(join(tmp, f))) throw new Error(`ausrichten hat ${f} nicht geschrieben`);
    rmSync(DATEN, { recursive: true, force: true });
    renameSync(tmp, DATEN);
}

const lesen = (f) => JSON.parse(readFileSync(join(DATEN, f), 'utf8'));
/** Bausteine aus tools/demohaus.mjs (dieselbe Quelle wie die Daten: Form der Statistik). */
async function werkzeug() {
    return import(WERKZEUG);
}

/** Sicherung für den Energietracker und der Ort des Hauses (für Home Assistant). */
export function etDaten() {
    const backup = lesen('energietracker.json');
    const s = backup.settings ?? {};
    const ort = {
        name: s.location_name || 'Demohaus',
        lat: Number.isFinite(Number(s.latitude)) ? Math.round(Number(s.latitude) * 100) / 100 : 51.0,
        lon: Number.isFinite(Number(s.longitude)) ? Math.round(Number(s.longitude) * 100) / 100 : 10.0,
    };
    return { backup, ort };
}

/**
 * Statistik und Energie-Einstellungen für Home Assistant (homeassistant.json) und die Bausteine dazu aus
 * tools/demohaus.mjs (haZeilen, haMeta, haEinspielen): Die Stundenwerte stehen dort knapp (ganze Tausendstel ab
 * `start`), das Werkzeug macht daraus die Zeilen für recorder/import_statistics und spielt sie in Blöcken ein.
 */
export async function haDaten() {
    const ha = lesen('homeassistant.json');
    const w = await werkzeug();
    for (const f of ['haZeilen', 'haMeta', 'haEinspielen']) {
        if (typeof w[f] !== 'function') throw new Error(`tools/demohaus.mjs exportiert ${f} nicht`);
    }
    return { ha, w };
}

/**
 * Ladevorgänge für die Tabelle `sessions` von evcc (evcc.json: Zeilen mit den Spalten der Tabelle, Zeiten in
 * Ortszeit mit Versatz) und die Namen von Ladepunkt und Fahrzeug.
 */
export function evccDaten() {
    const j = lesen('evcc.json');
    const sitzungen = j.sessions ?? [];
    const haeufig = (feld) => {
        const z = new Map();
        for (const s of sitzungen) z.set(s[feld], (z.get(s[feld]) ?? 0) + 1);
        return [...z.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    };
    const haus = { ...(j.haus ?? {}), ladepunkt: j.loadpoint ?? haeufig('loadpoint'), fahrzeug: j.vehicle ?? haeufig('vehicle') };
    return { sitzungen, haus };
}
