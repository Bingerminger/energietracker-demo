#!/usr/bin/env node
// Einrichter des Demohauses (Node 24, ohne Pakete). Läuft im Container, nie auf dem Rechner selbst.
//
//   quelle-laden   Daten aus einem lokalen Checkout übernehmen (tar auf stdin, nur Entwicklung: DEMOHAUS_QUELLE)
//   vorlage-laden  Dashboard-Vorlagen aus einem lokalen Checkout der Integration (tar auf stdin, nur Entwicklung:
//                  DEMOHAUS_QUELLE_INTEGRATION; gilt nur für das folgende `vorbereiten` mit DEMOHAUS_VORLAGE_LOKAL=1)
//   vorbereiten    vor dem Start der Dienste: Daten holen und prüfen, auf heute ausrichten, Integration in die
//                  Konfiguration von Home Assistant legen, Dashboard-Vorlage in der Sprache des Hauses holen und
//                  prüfen, evcc-Konfiguration und Datenbank mit den Ladevorgängen
//   einrichten     bei laufenden Diensten, wie ein Nutzer über die Schnittstellen: Energietracker (Sicherung,
//                  Wetter, evcc, Schlüssel), Home Assistant (Ersteinrichtung, Integration, Statistik, Energie,
//                  Dashboards, Seitenleiste), evcc (Administratorpasswort)
//   pruefen        stimmt alles überein? (eigene Prüfungen, dann tools/demohaus.mjs pruefen des App-Repos)
//   zugang         Adressen ausgeben
//   geheimnis <n>  einen Schlüssel ausgeben (für Open WebUI)
//
// Jeder Schritt ist wiederholbar: Was schon da ist, wird erkannt und nicht doppelt angelegt.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HaWs, api, bericht, haAnmelden, haEinrichten, http, isObj, sensorAbweichungen, sleep, warten } from './lib/basis.mjs';
import { dashboardAusVorlage, webseite } from './lib/dashboard.mjs';
import {
    DATEN, QUELLE, VORLAGE_LOKAL, ZUSTAND, ausrichten, dashboardVorlage, etDaten, evccDaten, geheim, haDaten,
    integrationInstallieren, integrationVersion, quelleVergleichen, quelleVonGithub, stand, standSetzen, vorlageHolen,
} from './lib/daten.mjs';
import { evccDatenbank, evccKonfiguration, evccPasswort } from './lib/evcc.mjs';
import { kostenStatistiken } from './lib/kosten.mjs';
import { parseYaml } from './lib/yaml.mjs';

const E = process.env;
const SPRACHE = E.DEMOHAUS_SPRACHE === 'en' ? 'en' : 'de';
const EN = SPRACHE === 'en';
const ET = 'http://energietracker';
const HA = 'http://homeassistant:8123';
const EVCC = 'http://evcc:7070';
const KI = 'http://open-webui:8080';
const HOST = E.DEMOHAUS_HOST || '127.0.0.1';
const BROWSER = {
    ha: `http://${HOST}:${E.DEMOHAUS_PORT_HA || 18123}`,
    et: `http://${HOST}:${E.DEMOHAUS_PORT_ET || 18080}`,
    evcc: `http://${HOST}:${E.DEMOHAUS_PORT_EVCC || 17070}`,
    ki: `http://${HOST}:${E.DEMOHAUS_PORT_KI || 13000}`,
};
const HA_BENUTZER = { name: 'Demo', username: E.HA_BENUTZER || 'demo', password: E.HA_PASSWORT || '', language: SPRACHE };
const MIT_KI = E.DEMOHAUS_KI === '1';
// ./demohaus up --film (für Bilder und Filme): evcc zeigt einen klaren Mittag, das Auto lädt mit Sonne
const FILM = E.DEMOHAUS_FILM === '1';
const INTEGRATION_ORDNER = '/ha/custom_components/energietracker';
const ONBOARDING_EXTRA = ['google_translate', 'met', 'radio_browser'];   // legt Home Assistant beim Schritt core_config an
const DASH_APP = 'energietracker-app';   // Webseiten-Dashboard mit der App
const DASH_HAUS = 'demo-haus';           // Dashboard aus der Vorlage der Integration, Startseite
const NAME_LESEKEY = 'Home Assistant (Demohaus)';
const NAME_ADMINKEY = 'Einrichter (Demohaus)';
const NAME_KIKEY = 'Open WebUI (Demohaus)';

/** Heute in Europe/Berlin (oder DEMOHAUS_HEUTE für Proben). */
function heute() {
    if (/^\d{4}-\d{2}-\d{2}$/.test(E.DEMOHAUS_HEUTE || '')) return E.DEMOHAUS_HEUTE;
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
const say = (t) => console.log(t);

// ── quelle-laden ────────────────────────────────────────────────────────────
function quelleLaden() {
    rmSync(QUELLE, { recursive: true, force: true });
    mkdirSync(QUELLE, { recursive: true });
    execFileSync('tar', ['-x', '-f', '-', '-C', QUELLE], { stdio: ['inherit', 'inherit', 'inherit'] });
    standSetzen({ quelle: { modus: 'lokal', zeit: new Date().toISOString() } });
    for (const d of quelleVergleichen()) say(`  ${d.zustand === 'fehlt' ? '✗' : '·'} ${d.pfad}: ${d.zustand}`);
    return 0;
}

// ── vorlage-laden ───────────────────────────────────────────────────────────
/** Dashboard-Vorlagen aus einem lokalen Checkout der Integration (tar auf stdin, DEMOHAUS_QUELLE_INTEGRATION). */
function vorlageLaden() {
    rmSync(VORLAGE_LOKAL, { recursive: true, force: true });
    mkdirSync(VORLAGE_LOKAL, { recursive: true });
    execFileSync('tar', ['-x', '-f', '-', '-C', VORLAGE_LOKAL], { stdio: ['inherit', 'inherit', 'inherit'] });
    return 0;
}

// ── vorbereiten ─────────────────────────────────────────────────────────────
async function vorbereiten() {
    const B = bericht();
    const { check, hinweis, abschnitt } = B;
    const s0 = stand();

    await abschnitt('Daten des Demohaushalts', async () => {
        if (s0.quelle?.modus === 'lokal') {
            const v = quelleVergleichen();
            check('Daten aus dem lokalen Checkout (DEMOHAUS_QUELLE)', v.every((d) => d.zustand !== 'fehlt'),
                v.filter((d) => d.zustand === 'fehlt').map((d) => d.pfad).join(', '));
            const anders = v.filter((d) => d.zustand === 'anders').length;
            if (anders) hinweis(`${anders} Datei(en) weichen von daten.sha256 ab (Entwicklung; ein Release prüft streng)`);
        } else if (s0.quelle?.modus === 'github' && s0.quelle.ref === E.DATEN_REF && existsSync(QUELLE)) {
            check(`Daten zum Stand ${E.DATEN_REF} schon geladen und geprüft`, true);
        } else {
            const n = await quelleVonGithub(E.DATEN_REF);
            standSetzen({ quelle: { modus: 'github', ref: E.DATEN_REF, zeit: new Date().toISOString() } });
            check(`${n} Dateien zum Stand ${E.DATEN_REF} geladen, Prüfsummen stimmen`, true);
        }
    });
    if (B.fehler()) return B.ende('Vorbereitung');

    await abschnitt('Auf heute ausrichten', async () => {
        const s = stand();
        if (s.daten?.heute && existsSync(DATEN)) {
            check(`schon ausgerichtet auf ${s.daten.heute} (${s.daten.sprache})`, true);
            if (s.daten.sprache !== SPRACHE) hinweis(`Sprache bleibt ${s.daten.sprache}; für ${SPRACHE}: demohaus down --alles, dann up --sprache ${SPRACHE}`);
            // Die Daten bleiben auf dem Tag des ersten Aufbaus (ein zweites up richtet nichts neu aus)
            if (s.daten.heute !== heute()) hinweis(`Die Daten enden am Tag vor ${s.daten.heute}; auf heute bringt sie ./demohaus down --alles und dann ./demohaus up`);
            return;
        }
        const h = heute();
        ausrichten(h, SPRACHE);
        standSetzen({ daten: { heute: h, sprache: SPRACHE } });
        check(`alle Fassungen auf ${h} ausgerichtet (letzter Tag gestern), Sprache ${SPRACHE}`, true);
    });

    await abschnitt('Integration „Energietracker“ für Home Assistant', async () => {
        const v = integrationVersion(INTEGRATION_ORDNER);
        if (v && `v${v}` === E.INTEGRATION_VERSION) { check(`Integration ${v} liegt schon in custom_components`, true); return; }
        const r = await integrationInstallieren(E.INTEGRATION_VERSION, E.INTEGRATION_SHA256, INTEGRATION_ORDNER);
        check(`Integration ${r.version} aus dem Release-ZIP (Prüfsumme stimmt, ${r.dateien} Einträge)${v ? `, ersetzt ${v}` : ''}`, true);
    });

    await abschnitt('Dashboard-Vorlage der Integration', async () => {
        const lokal = E.DEMOHAUS_VORLAGE_LOKAL === '1';
        const v = await vorlageHolen(stand().daten?.sprache ?? SPRACHE, { ref: E.DASHBOARD_REF, lokal });
        if (lokal) {
            check(`examples/${v.datei} aus dem lokalen Checkout (DEMOHAUS_QUELLE_INTEGRATION)`, true);
            if (!v.gleich) hinweis(`examples/${v.datei} weicht von der Prüfsumme in versions.env ab (Entwicklung; ein Release prüft streng)`);
        } else check(`examples/${v.datei} zum Stand ${String(E.DASHBOARD_REF).slice(0, 7)} geladen, Prüfsumme stimmt`, true);
    });

    await abschnitt('evcc', async () => {
        if (!existsSync(join(DATEN, 'evcc.json'))) { check('Ladevorgänge vorhanden', false, 'evcc.json fehlt'); return; }
        const { sitzungen, haus } = evccDaten();
        const neu = evccKonfiguration('/evcc', haus, SPRACHE, FILM);
        check(`Konfiguration (Ladepunkt „${haus.ladepunkt}“, Fahrzeug „${haus.fahrzeug}“)${neu ? '' : ' unverändert'}`, true);
        if (FILM) hinweis('Film: evcc zeigt einen klaren Mittag, unabhängig von der Uhrzeit (das Auto lädt mit Sonne)');
        const db = evccDatenbank('/evcc/evcc.db', sitzungen);
        check(db.neu ? `Datenbank mit ${db.anzahl} Ladevorgängen angelegt` : 'Datenbank schon da (evcc schreibt selbst weiter)', true);
        if (db.neu) standSetzen({ evcc: { sitzungen: db.anzahl } });
    });
    return B.ende('Vorbereitung');
}

// ── einrichten ──────────────────────────────────────────────────────────────
async function etSchluessel(auth, name, scope, datei) {
    const vorhanden = (await api(ET, 'GET', '/auth/keys', { headers: auth })).d;
    const liste = Array.isArray(vorhanden) ? vorhanden : (vorhanden?.keys ?? []);
    const alt = liste.filter((k) => k.name === name);
    const gemerkt = geheim(datei);
    if (gemerkt && alt.length === 1) return { key: gemerkt, neu: false };
    for (const k of alt) await api(ET, 'DELETE', `/auth/keys/${k.id}`, { headers: auth });
    const r = await api(ET, 'POST', '/auth/keys', { headers: auth, json: { name, scope } });
    if (r.status !== 201 || !r.d?.key) throw new Error(`Schlüssel „${name}“ nicht angelegt (HTTP ${r.status})`);
    geheim(datei, r.d.key);
    return { key: r.d.key, neu: true };
}

async function einrichten() {
    const B = bericht();
    const { check, hinweis, abschnitt } = B;
    if (!existsSync(DATEN)) { check('vorbereitet', false, 'erst „vorbereiten“'); return B.ende('Einrichtung'); }
    const { backup, ort } = etDaten();
    let etAuth = {};
    let lesekey = '';

    await abschnitt('Energietracker', async () => {
        const health = await warten('Energietracker', 180, async () => {
            const r = await api(ET, 'GET', '/health');
            return r.status === 200 ? r.d : null;
        });
        check(`erreichbar, Version ${health?.version}`, String(health?.version) === E.ET_VERSION, `erwartet ${E.ET_VERSION}`);
        const admin = geheim('et-adminkey');
        if (admin) etAuth = { Authorization: `Bearer ${admin}` };
        const s = stand();
        if (!s.et?.importiert) {
            const imp = await api(ET, 'POST', '/backup/import', { headers: etAuth, json: backup, timeout: 300000 });
            if (!check('Sicherung des Demohaushalts eingespielt (POST /api/backup/import)', imp.status === 200,
                `HTTP ${imp.status}${imp.status !== 200 ? ` ${imp.text.slice(0, 200)}` : ''}`)) return;
            // Nach dem Einspielen zeigt die App sonst „Wieder in Betrieb“ mit Schritten für eine echte Wiederherstellung
            await api(ET, 'DELETE', '/backup/followup', { headers: etAuth });
            standSetzen({ et: { importiert: new Date().toISOString() } });
        } else check('Sicherung schon eingespielt', true);
        const a = await etSchluessel(etAuth, NAME_ADMINKEY, 'admin', 'et-adminkey');
        etAuth = { Authorization: `Bearer ${a.key}` };
        const einst = { evcc_endpoint: EVCC, weather_auto_fill: true, language: SPRACHE, mcp_enabled: MIT_KI };
        const st = await api(ET, 'PATCH', '/settings', { headers: etAuth, json: einst });
        check('evcc (http://evcc:7070), Wetterabgleich und Sprache eingestellt', st.status === 200, `HTTP ${st.status} ${st.status !== 200 ? st.text.slice(0, 160) : ''}`);
        const w = await api(ET, 'POST', '/temperatures/sync-open-meteo', { headers: etAuth, json: {}, timeout: 180000 });
        if (w.status === 200) check(`Wetter von Open-Meteo abgeglichen (${w.d?.imported ?? '?'} Tage neu: Archiv ${w.d?.archive_rows ?? 0}, Vorhersage ${w.d?.forecast_rows ?? 0})`, true);
        else hinweis(`Wetterabgleich: HTTP ${w.status} ${w.text.slice(0, 120)} (ohne Netz bleibt das Wetter aus der Sicherung)`);
        lesekey = (await etSchluessel(etAuth, NAME_LESEKEY, 'read', 'et-lesekey')).key;
        check('Lese-Schlüssel für Home Assistant', Boolean(lesekey));
        if (MIT_KI) check('Schlüssel für Open WebUI (KI-Schnittstelle)', Boolean((await etSchluessel(etAuth, NAME_KIKEY, 'mcp', 'et-kikey')).key));
        if (E.ET_PASSWORT) {
            const ses = (await api(ET, 'GET', '/session', { headers: etAuth })).d;
            if (ses?.mode === 'password' || ses?.auth_mode === 'password') check('Anmeldung mit Passwort schon an', true);
            else {
                const p = await api(ET, 'POST', '/session/password', { headers: etAuth, json: { password: E.ET_PASSWORT } });
                check('Anmeldung mit Passwort eingeschaltet (--lan)', p.status === 200, `HTTP ${p.status}`);
            }
        }
    });
    if (B.fehler()) return B.ende('Einrichtung');

    let ws;
    await abschnitt('Home Assistant', async () => {
        // Nach der Ersteinrichtung und einem Neustart gibt es /api/onboarding nicht mehr (404): Dann ist Home Assistant
        // genauso bereit, die Anmeldung läuft über login_flow
        await warten('Home Assistant', 300, async () => [200, 404].includes((await http('GET', `${HA}/api/onboarding`)).status), 3000);
        const { access, neu } = await warten('Ersteinrichtung', 120, async () => haEinrichten(HA, HA_BENUTZER), 3000);
        check(neu ? `Ersteinrichtung, Benutzer „${HA_BENUTZER.username}“` : `Benutzer „${HA_BENUTZER.username}“ angemeldet`, true);
        // Erst weiter, wenn Home Assistant ganz gestartet ist (gleich nach der Ersteinrichtung laden noch Integrationen,
        // etwa Analytics: „Not loaded“)
        await warten('Home Assistant läuft', 240, async () => (await http('GET', `${HA}/api/config`, { headers: { Authorization: `Bearer ${access}` } })).data?.state === 'RUNNING');
        ws = await HaWs.verbinden(HA, access);
        await ws.call({ type: 'config/core/update', location_name: ort.name, latitude: ort.lat, longitude: ort.lon, elevation: 0,
            unit_system: 'metric', time_zone: 'Europe/Berlin', currency: 'EUR', country: 'DE', language: SPRACHE });
        check(`Ort ${ort.name} (gerundet), Europe/Berlin, EUR, metrisch, Sprache ${SPRACHE}`, true);
        const an = await warten('Analytics', 60, async () => {
            await ws.call({ type: 'analytics/preferences', preferences: { base: false, diagnostics: false, usage: false, statistics: false, snapshots: false } })
                .catch(() => ws.call({ type: 'analytics/preferences', preferences: { base: false, diagnostics: false, usage: false, statistics: false } }));
            return ws.call({ type: 'analytics' });
        });
        check('Analytics aus (keine Telemetrie)', Object.values(an?.preferences ?? {}).every((v) => v !== true), JSON.stringify(an?.preferences ?? {}));
        // Die Ersteinrichtung legt Wetter (met.no), Radio und Sprachausgabe an (im Hintergrund, kurz nach dem Schritt
        // core_config). Ohne Weg nach außen bleiben sie als Fehler stehen und können nie arbeiten: immer entfernen.
        const auth0 = { Authorization: `Bearer ${access}` };
        const extra = async () => {
            const e = await http('GET', `${HA}/api/config/config_entries/entry`, { headers: auth0 });
            return (Array.isArray(e.data) ? e.data : []).filter((x) => ONBOARDING_EXTRA.includes(x.domain));
        };
        if (neu) await warten('Integrationen der Ersteinrichtung', 30, async () => (await extra()).length >= ONBOARDING_EXTRA.length, 1000).catch(() => null);
        const weg = await extra();
        for (const e of weg) await http('DELETE', `${HA}/api/config/config_entries/entry/${e.entry_id}`, { headers: auth0 });
        if (weg.length || neu) check(`Integrationen der Ersteinrichtung ohne Netz entfernt (${weg.map((e) => e.domain).join(', ') || 'keine'})`, true);

        // Integration
        const auth = { Authorization: `Bearer ${access}` };
        const alt = await http('GET', `${HA}/api/config/config_entries/entry?domain=energietracker`, { headers: auth });
        let entry = (Array.isArray(alt.data) ? alt.data : []).find((e) => e.state === 'loaded');
        for (const e of (Array.isArray(alt.data) ? alt.data : []).filter((x) => x !== entry)) {
            await http('DELETE', `${HA}/api/config/config_entries/entry/${e.entry_id}`, { headers: auth });
        }
        if (entry) check('Integration schon eingerichtet', true, entry.title);
        else {
            const flow = await http('POST', `${HA}/api/config/config_entries/flow`, { headers: auth, json: { handler: 'energietracker', show_advanced_options: false } });
            const res = await http('POST', `${HA}/api/config/config_entries/flow/${flow.data?.flow_id}`,
                { headers: auth, json: { url: ET, token: lesekey, verify_ssl: true } });
            check('Integration eingerichtet (http://energietracker, Lese-Schlüssel)', res.data?.type === 'create_entry',
                `${res.data?.type ?? res.status} ${JSON.stringify(res.data?.errors ?? '')}`);
            entry = res.data?.result;
        }
        if (!entry?.entry_id) return;

        // Statistik: stündliche Werte je Zähler und die Kosten dazu; eingespielt mit haEinspielen aus tools/demohaus.mjs
        // (Blöcke zu 5.000 Zeilen, danach energy/save_prefs). Was schon bis zur letzten Stunde da ist, bleibt.
        const { ha, w } = await haDaten();
        const kosten = kostenStatistiken(backup, ha, SPRACHE);
        const alle = [...(ha.statistics ?? []), ...kosten.statistiken];
        const istLetzte = async (id, letzte) => {
            const r = await ws.call({ type: 'recorder/statistics_during_period', start_time: new Date(Date.parse(letzte.start) - 3600e3).toISOString(),
                statistic_ids: [id], period: 'hour', types: ['sum'] });
            const l = (r?.[id] ?? []).at(-1);
            return l && l.start === Date.parse(letzte.start) && Math.abs(Number(l.sum) - Number(letzte.sum)) < 1e-6 ? l : null;
        };
        const noetig = [];
        let stunden = 0;
        for (const s of alle) {
            const letzte = w.haZeilen(s).at(-1);
            stunden += s.values.length;
            if (!(await istLetzte(s.statistic_id, letzte))) noetig.push({ s, letzte });
        }
        await w.haEinspielen(ws, { statistics: noetig.map((x) => x.s), energy: kosten.energy });
        for (const x of noetig) await warten(`Statistik ${x.s.statistic_id}`, 300, () => istLetzte(x.s.statistic_id, x.letzte), 2000);
        check(`Langzeitstatistik: ${ha.statistics.length} Zähler und ${kosten.statistiken.length} Kosten-Reihen (${noetig.length} neu eingespielt, `
            + `${stunden} Stundenwerte)`, ha.statistics.length > 0);
        const v = await ws.call({ type: 'energy/validate' });
        const befunde = JSON.stringify(v).match(/"type":"[a-z_]+"/g) ?? [];
        const mitKosten = (kosten.energy.energy_sources ?? []).filter((q) => q.stat_cost || q.stat_compensation).length;
        check(`Energie-Dashboard eingerichtet (Kosten an ${mitKosten} Quellen), Prüfung von Home Assistant ohne Befund`, befunde.length === 0,
            befunde.slice(0, 5).join(', '));

        // Dashboard aus der Vorlage der Integration als Übersicht; dazu der Energietracker in der Seitenleiste
        const summary = (await api(ET, 'GET', '/summary', { headers: etAuth })).d;
        const erwartet = 5 + (summary?.meters ?? []).length;
        const eintraege = await warten('Sensoren der Integration', 120, async () => {
            const e = (await ws.call({ type: 'config/entity_registry/list' })).filter((x) => x.platform === 'energietracker');
            return e.length >= erwartet ? e : null;
        }).catch(() => null);
        if (!check('Sensoren der Integration angelegt', eintraege, eintraege ? `${eintraege.length}` : 'zu wenige')) return;
        const dashboards = await ws.call({ type: 'lovelace/dashboards/list' });
        const anlegen = async (url_path, title, icon) => {
            if (dashboards.some((x) => x.url_path === url_path)) return;
            await ws.call({ type: 'lovelace/dashboards/create', url_path, title, icon, show_in_sidebar: true, require_admin: false, mode: 'storage' });
        };
        try {
            const v = dashboardVorlage(SPRACHE);
            const d = dashboardAusVorlage(parseYaml(v.text), summary, eintraege);
            await anlegen(DASH_HAUS, EN ? 'Demo house' : 'Demohaus', 'mdi:view-dashboard-outline');
            await ws.call({ type: 'lovelace/config/save', url_path: DASH_HAUS, config: d.config });
            // Startseite für alle Benutzer (sonst öffnet Home Assistant 2026.12 sein neues „Übersicht“-Dashboard)
            const core = await ws.call({ type: 'frontend/get_system_data', key: 'core' }).catch(() => null);
            await ws.call({ type: 'frontend/set_system_data', key: 'core', value: { ...(isObj(core?.value) ? core.value : {}), default_panel: DASH_HAUS } });
            check(`Dashboard „${EN ? 'Demo house' : 'Demohaus'}“ aus examples/${v.datei} der Integration als Startseite `
                + `(${d.weg} Abschnitte ohne Verbrauchsart weg)`, d.offen.length === 0, d.offen.join(', '));
        } catch (e) { check('Dashboard aus der Vorlage', false, e.message); }
        await anlegen(DASH_APP, 'Energietracker', 'mdi:home-lightning-bolt-outline');
        await ws.call({ type: 'lovelace/config/save', url_path: DASH_APP, config: webseite(BROWSER.et) });
        check(`Energietracker in der Seitenleiste (${BROWSER.et})`, true);
        standSetzen({ ha: { ...(stand().ha ?? {}), eingerichtet: new Date().toISOString() } });
    });
    ws?.close();

    await abschnitt('evcc', async () => {
        await warten('evcc', 120, async () => (await http('GET', `${EVCC}/api/state`)).status === 200);
        const p = await evccPasswort(EVCC, E.EVCC_PASSWORT);
        check(p === 'gesetzt' ? 'Administratorpasswort gesetzt' : 'Administratorpasswort war schon gesetzt', true);
        const n = (await http('GET', `${EVCC}/api/sessions`)).data;
        check(`Ladevorgänge in evcc: ${Array.isArray(n) ? n.length : '?'}`, Array.isArray(n) && n.length > 0);
    });

    zugangSchreiben();
    return B.ende('Einrichtung');
}

function zugangSchreiben() {
    const z = { ha: BROWSER.ha, et: BROWSER.et, evcc: BROWSER.evcc, ki: MIT_KI ? BROWSER.ki : null, benutzer: HA_BENUTZER.username, sprache: SPRACHE };
    writeFileSync(join(ZUSTAND, 'zugang.json'), JSON.stringify(z, null, 2));
}

// ── pruefen ─────────────────────────────────────────────────────────────────
async function pruefen() {
    const B = bericht();
    const { check, hinweis, abschnitt } = B;
    const etAuth = geheim('et-adminkey') ? { Authorization: `Bearer ${geheim('et-adminkey')}` } : {};
    let summary; let access;
    await abschnitt('Energietracker', async () => {
        const h = (await api(ET, 'GET', '/health')).d;
        check(`Version ${h?.version}`, String(h?.version) === E.ET_VERSION);
        summary = (await api(ET, 'GET', '/summary', { headers: etAuth })).d;
        check(`Übersicht mit ${(summary?.meters ?? []).length} Zählern`, (summary?.meters ?? []).length > 0);
        const s = (await api(ET, 'GET', '/settings', { headers: etAuth })).d;
        check('evcc-Adresse http://evcc:7070', s?.evcc_endpoint === EVCC, s?.evcc_endpoint);
        check(`Wetterabgleich an (Ort ${s?.location_name ?? '?'})`, s?.weather_auto_fill !== false);
    });
    await abschnitt('Home Assistant', async () => {
        access = await haAnmelden(HA, HA_BENUTZER);
        const ws = await HaWs.verbinden(HA, access);
        try {
            const auth = { Authorization: `Bearer ${access}` };
            const ent = await http('GET', `${HA}/api/config/config_entries/entry`, { headers: auth });
            const eintraege = Array.isArray(ent.data) ? ent.data : [];
            const et = eintraege.find((e) => e.domain === 'energietracker');
            check('Integration geladen', et?.state === 'loaded', et?.state ?? 'fehlt');
            const extra = eintraege.filter((e) => ONBOARDING_EXTRA.includes(e.domain)).map((e) => e.domain);
            check('keine Integrationen mit Weg nach außen (met, radio_browser, google_translate)', extra.length === 0, extra.join(', '));
            const an = await ws.call({ type: 'analytics' });
            check('Analytics aus', Object.values(an?.preferences ?? {}).every((v) => v !== true));
            const reg = (await ws.call({ type: 'config/entity_registry/list' })).filter((x) => x.platform === 'energietracker');
            const states = await http('GET', `${HA}/api/states`, { headers: auth });
            const zustand = new Map((Array.isArray(states.data) ? states.data : []).map((s) => [s.entity_id, s]));
            const todo = (await api(ET, 'GET', '/todo', { headers: etAuth })).d;
            const ver = String(E.INTEGRATION_VERSION).replace(/^v/, '');
            const ab = sensorAbweichungen(reg.filter((e) => e.entity_id.startsWith('sensor.')), zustand, summary, todo, ver);
            check(`Sensoren der Integration = Energietracker (${reg.length} Entitäten)`, ab.falsch.length === 0, ab.falsch.slice(0, 6).join('; '));
            const haus = await ws.call({ type: 'lovelace/config', url_path: DASH_HAUS }).catch(() => null);
            check('Dashboard aus der Vorlage, alle Platzhalter ersetzt', !/sensor\.[A-Z][A-Z0-9_]*/.test(JSON.stringify(haus ?? {})) && (haus?.views ?? []).length > 0);
            // Vorlage in der Sprache des Hauses: dashboard.de.yaml beginnt mit „Zu tun“, dashboard.yaml mit „To do“
            const kopf = haus?.views?.[0]?.sections?.[0]?.cards?.[0]?.heading;
            check(`… in der Sprache des Hauses (${SPRACHE})`, kopf === (EN ? 'To do' : 'Zu tun'), kopf ?? 'fehlt');
            const core = await ws.call({ type: 'frontend/get_system_data', key: 'core' }).catch(() => null);
            check('… und Startseite für alle', core?.value?.default_panel === DASH_HAUS, core?.value?.default_panel ?? 'nicht gesetzt');
            const app = await ws.call({ type: 'lovelace/config', url_path: DASH_APP }).catch(() => null);
            const panels = await ws.call({ type: 'get_panels' });
            check('Energietracker in der Seitenleiste', panels?.[DASH_APP] && app?.strategy?.url === BROWSER.et, app?.strategy?.url ?? 'fehlt');
            const v = await ws.call({ type: 'energy/validate' });
            const befunde = JSON.stringify(v).match(/"type":"[a-z_]+"/g) ?? [];
            check('Energie-Dashboard ohne Befund', befunde.length === 0, befunde.slice(0, 5).join(', '));
        } finally { ws.close(); }
    });
    await abschnitt('evcc', async () => {
        const n = (await http('GET', `${EVCC}/api/sessions`)).data;
        const soll = stand().evcc?.sitzungen;
        check(`Ladevorgänge des Haushalts in evcc (${Array.isArray(n) ? n.length : '?'}${soll ? `, angelegt ${soll}` : ''})`, Array.isArray(n) && n.length >= (soll ?? 1));
        const st = (await http('GET', `${EVCC}/api/state`)).data;
        const s = st?.result ?? st;
        check(`Live-Anzeige: ${s?.siteTitle ?? '?'}, Ladepunkt ${(s?.loadpoints ?? []).map((l) => l.title).join(', ')}`, (s?.loadpoints ?? []).length > 0);
        if (FILM) {
            // gleich nach dem Start hat evcc noch keinen Messwert; die Sonne kommt mit dem ersten Takt (10 s)
            const pv = await warten('Sonne in evcc', 90, async () => {
                const x = (await http('GET', `${EVCC}/api/state`)).data;
                const w = Number((x?.result ?? x)?.pvPower);
                return w > 1000 ? w : null;
            }, 5000).catch(() => null);
            const y = (await http('GET', `${EVCC}/api/state`)).data;
            const lp = (y?.result ?? y)?.loadpoints?.[0];
            check(`Film: Mittagssonne in evcc (PV ${pv ? Math.round(pv) : '?'} W)`, pv);
            hinweis(`Ladepunkt ${lp?.title ?? '?'}: ${lp?.charging ? `lädt mit ${Math.round(Number(lp.chargePower) || 0)} W` : 'lädt noch nicht (evcc schaltet nach rund einer Minute Überschuss zu)'}`);
        }
    });
    if (MIT_KI) {
        await abschnitt('Open WebUI (--ki)', async () => {
            await warten('Open WebUI', 300, async () => (await http('GET', `${KI}/health`)).status === 200, 3000);
            const s = await http('POST', `${KI}/api/v1/auths/signin`, { json: { email: '', password: '' } });
            const h = { Authorization: `Bearer ${s.data?.token ?? ''}` };
            const ts = await http('GET', `${KI}/api/v1/configs/tool_servers`, { headers: h });
            const c = (ts.data?.TOOL_SERVER_CONNECTIONS ?? []).find((x) => x?.info?.id === 'energietracker');
            check('Werkzeugserver „energietracker“ (KI-Schnittstelle) eingetragen', ts.status === 200 && c?.type === 'mcp', `HTTP ${ts.status}`);
            const v = await http('POST', `${KI}/api/v1/configs/tool_servers/verify`, { headers: h, json: c ?? {}, timeout: 60000 });
            check('Open WebUI erreicht die KI-Schnittstelle', v.status === 200, `HTTP ${v.status}`);
            const m = await http('GET', `${KI}/api/models`, { headers: h });
            const n = (m.data?.data ?? []).length;
            if (n > 0) check(`Modelle aus dem Ollama des Rechners: ${n}`, true);
            else hinweis('keine Modelle: Ollama läuft nicht auf dem Rechner (Port 11434) oder hat kein Modell');
        });
    }
    // Abgleich der Zahlen über alle Dienste: Werkzeug des App-Repos (dieselbe Quelle wie die Daten)
    const werkzeug = join(QUELLE, 'tools', 'demohaus.mjs');
    if (existsSync(werkzeug) && access) {
        console.log('\n== Abgleich der Zahlen (tools/demohaus.mjs pruefen)');
        try {
            execFileSync(process.execPath, [werkzeug, 'pruefen', '--et', ET, '--ha', HA, '--ha-token', access, '--evcc', EVCC, '--aus', DATEN],
                { stdio: ['ignore', 'inherit', 'inherit'], cwd: QUELLE, timeout: 600000, env: { ...E, ET_API_KEY: geheim('et-adminkey') ?? '' } });
            check('Abgleich der Zahlen', true);
        } catch (e) { check('Abgleich der Zahlen', false, `Exit ${e.status ?? e.message}`); }
    } else hinweis('tools/demohaus.mjs fehlt: nur die eigenen Prüfungen');
    return B.ende();
}

// ── Ablauf ──────────────────────────────────────────────────────────────────
const [befehl, ...rest] = process.argv.slice(2);
let rc = 2;
try {
    if (befehl === 'quelle-laden') rc = quelleLaden();
    else if (befehl === 'vorlage-laden') rc = vorlageLaden();
    else if (befehl === 'vorbereiten') rc = await vorbereiten();
    else if (befehl === 'einrichten') rc = await einrichten();
    else if (befehl === 'pruefen') rc = await pruefen();
    else if (befehl === 'zugang') { say(readFileSync(join(ZUSTAND, 'zugang.json'), 'utf8')); rc = 0; }
    else if (befehl === 'geheimnis') { const g = geheim(rest[0] ?? ''); if (g) { process.stdout.write(g); rc = 0; } else rc = 1; }
    else { console.error('Aufruf: main.mjs quelle-laden|vorlage-laden|vorbereiten|einrichten|pruefen|zugang|geheimnis <name>'); }
} catch (e) {
    console.error(`✗ ${e?.message ?? e}`);
    rc = 1;
}
process.exit(rc);
