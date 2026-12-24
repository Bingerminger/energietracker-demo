// Bausteine des Einrichters: HTTP, Warten, Bericht, Websocket von Home Assistant, Ersteinrichtung ohne Browser.
// Quelle: tools/farm/lib.mjs im App-Repo (Bingerminger/energietracker, Zweig main, Stand v3.14.0; Erwartung der
// Integration 1.3.0 aus v3.15.0), kopiert und für das Demohaus angepasst (keine Supervisor-Aufrufe, keine Integration
// aus einem Arbeitsstand).
// Node 22 oder neuer: fetch und WebSocket sind eingebaut, keine Pakete.

import { t } from './texte.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// ── Bericht ─────────────────────────────────────────────────────────────────
export function bericht() {
    let ok = 0;
    const fehler = [];
    const start = Date.now();
    const check = (name, cond, info = '') => {
        const pass = Boolean(cond);
        console.log(`  ${pass ? '✓' : '✗'} ${name}${info !== '' ? ` (${info})` : ''}`);
        if (pass) ok++; else fehler.push(name);
        return pass;
    };
    /** Beobachtung ohne Urteil (zählt nicht als Prüfung). */
    const hinweis = (text) => console.log(`  · ${text}`);
    const abschnitt = async (titel, fn) => {
        console.log(`\n== ${titel}`);
        try {
            return await fn();
        } catch (e) {
            check(t('e.ohne_abbruch', { titel }), false, String(e?.message ?? e));
            return undefined;
        }
    };
    const ende = (wort = t('e.wort_pruefungen')) => {
        const dauer = Math.round((Date.now() - start) / 1000);
        console.log(`\n${t(fehler.length === 0 ? 'e.ende_gruen' : 'e.ende_rot', { ok, fehler: fehler.length, wort, s: dauer })}`);
        for (const f of fehler) console.log(`  ✗ ${f}`);
        return fehler.length === 0 ? 0 : 1;
    };
    return { check, hinweis, abschnitt, ende, fehler: () => fehler.length };
}

export async function warten(was, sekunden, fn, pauseMs = 2000) {
    const bis = Date.now() + sekunden * 1000;
    let letzter = '';
    for (;;) {
        try {
            const r = await fn();
            if (r) return r;
        } catch (e) { letzter = String(e?.message ?? e); }
        if (Date.now() > bis) throw new Error(`${t('e.warten', { was, s: sekunden })}${letzter ? ` (${letzter})` : ''}`);
        await sleep(pauseMs);
    }
}

// ── HTTP ────────────────────────────────────────────────────────────────────
export async function http(method, url, { headers = {}, json, form, body, timeout = 60000, roh = false } = {}) {
    const h = { Accept: 'application/json', ...headers };
    let b = body;
    if (json !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(json); }
    if (form !== undefined) { h['Content-Type'] = 'application/x-www-form-urlencoded'; b = new URLSearchParams(form).toString(); }
    const r = await fetch(url, { method, headers: h, body: b, redirect: 'manual', signal: AbortSignal.timeout(timeout) });
    if (roh) return { status: r.status, headers: r.headers, buffer: Buffer.from(await r.arrayBuffer()) };
    const text = await r.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* keine JSON-Antwort */ }
    return { status: r.status, headers: r.headers, text, data };
}
/** Energietracker: Antwort in der Hülle {success, data}; `d` ist der Inhalt. `base` endet vor `/api`. */
export async function api(base, method, path, opts = {}) {
    const r = await http(method, `${base}/api${path}`, opts);
    const d = r.data && typeof r.data === 'object' && 'data' in r.data ? r.data.data : r.data;
    return { ...r, d };
}

// ── Home Assistant ──────────────────────────────────────────────────────────
/** Websocket mit Anfrage/Antwort. */
export class HaWs {
    static verbinden(base, token) {
        return new Promise((resolve, reject) => {
            const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/api/websocket`);
            const c = new HaWs(ws);
            const timer = setTimeout(() => { ws.close(); reject(new Error(t('e.b_ws_zeit'))); }, 30000);
            ws.onmessage = (ev) => {
                const m = JSON.parse(String(ev.data));
                if (m.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
                else if (m.type === 'auth_ok') { clearTimeout(timer); resolve(c); }
                else if (m.type === 'auth_invalid') { clearTimeout(timer); ws.close(); reject(new Error(t('e.b_ws_abgelehnt'))); }
                else c.#an(m);
            };
            ws.onerror = () => { clearTimeout(timer); reject(new Error(t('e.b_ws_fehler'))); };
            ws.onclose = () => c.#zu();
        });
    }
    #ws; #id = 0; #offen = new Map();
    constructor(ws) { this.#ws = ws; }
    #an(m) {
        if (m.type === 'result' && this.#offen.has(m.id)) {
            const { resolve, reject, timer } = this.#offen.get(m.id);
            clearTimeout(timer);
            this.#offen.delete(m.id);
            if (m.success) resolve(m.result); else reject(new Error(`${m.error?.code ?? 'error'}: ${m.error?.message ?? ''}`));
        }
    }
    #zu() { for (const { reject, timer } of this.#offen.values()) { clearTimeout(timer); reject(new Error(t('e.b_ws_zu'))); } this.#offen.clear(); }
    call(msg, sekunden = 60) {
        const id = ++this.#id;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => { this.#offen.delete(id); reject(new Error(t('e.b_ws_antwort', { typ: msg.type, s: sekunden }))); }, sekunden * 1000);
            this.#offen.set(id, { resolve, reject, timer });
            this.#ws.send(JSON.stringify({ id, ...msg }));
        });
    }
    close() { try { this.#ws.close(); } catch { /* schon zu */ } }
}

/** Anmelden mit Benutzername und Passwort (login_flow), liefert das Zugangstoken. */
export async function haAnmelden(base, { username, password }) {
    const clientId = `${base}/`;
    const lf = await http('POST', `${base}/auth/login_flow`, { json: { client_id: clientId, handler: ['homeassistant', null], redirect_uri: clientId } });
    const r = await http('POST', `${base}/auth/login_flow/${lf.data?.flow_id}`, { json: { username, password, client_id: clientId } });
    if (r.data?.type !== 'create_entry') throw new Error(t('e.b_anmeldung', { benutzer: username, info: JSON.stringify(r.data?.errors ?? r.status) }));
    const tok = await http('POST', `${base}/auth/token`, { form: { grant_type: 'authorization_code', code: r.data.result, client_id: clientId } });
    if (!tok.data?.access_token) throw new Error(t('e.b_token', { benutzer: username, status: tok.status }));
    return tok.data.access_token;
}

/**
 * Ersteinrichtung ohne Browser; ist sie schon erledigt, anmelden. Liefert das Zugangstoken und ob die Einrichtung
 * gerade erst lief (dann legt Home Assistant beim Schritt „core_config“ ein paar Integrationen von selbst an).
 */
export async function haEinrichten(base, benutzer) {
    const clientId = `${base}/`;
    const on = await http('GET', `${base}/api/onboarding`);
    const schritte = on.status === 200 && Array.isArray(on.data) ? on.data : [{ step: 'user', done: true }];
    let access;
    if (!schritte.find((s) => s.step === 'user')?.done) {
        const u = await http('POST', `${base}/api/onboarding/users`, { json: { client_id: clientId, ...benutzer } });
        if (!u.data?.auth_code) throw new Error(t('e.b_benutzer', { status: u.status }));
        const tok = await http('POST', `${base}/auth/token`, { form: { grant_type: 'authorization_code', code: u.data.auth_code, client_id: clientId } });
        access = tok.data?.access_token;
        if (!access) throw new Error(t('e.b_kein_token'));
    } else {
        access = await haAnmelden(base, benutzer);
    }
    const auth = { Authorization: `Bearer ${access}` };
    const offen = schritte.filter((x) => !x.done && x.step !== 'user');
    for (const s of offen) {
        const body = s.step === 'integration' ? { client_id: clientId, redirect_uri: `${base}/?auth_callback=1` } : {};
        await http('POST', `${base}/api/onboarding/${s.step}`, { headers: auth, json: body });
    }
    return { access, neu: offen.length > 0 };
}

// ── Erwartung der Integration aus /api/summary (für die Prüfung) ────────────
/** `a` mindestens `b` (SemVer ohne Zusatz); unlesbar zählt als alt. */
export function versionMindestens(a, b) {
    const p = (v) => String(v ?? '').replace(/^v/, '').split('.').map((n) => parseInt(n, 10));
    const x = p(a); const y = p(b);
    if (x.length < 3 || x.some(Number.isNaN)) return false;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return true;
}
const TODO_OHNE_WERT = new Set(['todo_next', 'todo_next_date', 'todo_upcoming', 'todo_upcoming_date']);
/** Integration 1.3.0: Kalender und Aufgabenlisten am Gerät „Energietracker“, ohne Zahl (wie tools/farm/lib.mjs). */
const LISTEN_13 = ['calendar_deadlines', 'calendar_payments', 'todo_list', 'notices'];
/** Integration 1.3.0: Preis-Sensoren je Zähler (logic.py PRICE_FIELDS, price_sensor_keys, PRICE_LEAD). */
const PREIS_FELD = { working_price: 'working_price', feed_in_tariff: 'working_price', working_price_m3: 'working_price_m3', base_price_day: 'base_price_day' };
const PREIS_VORLAUF_MS = { base_price_day: 10_000 };
const zahl = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
function preisSchluessel(m) {
    const p = isObj(m.price) ? m.price : null;
    if (!p) return [];
    const n = isObj(p.next) ? p.next : {};
    const hat = (f) => zahl(p[f]) !== null || zahl(n[f]) !== null;
    const keys = [];
    if (hat('working_price')) keys.push(m.utility === 'pv_einspeisung' ? 'feed_in_tariff' : 'working_price');
    if (hat('working_price_m3')) keys.push('working_price_m3');
    if (hat('base_price_day')) keys.push('base_price_day');
    return keys;
}
function preisWert(m, key, jetzt) {
    const p = isObj(m.price) ? m.price : {};
    const n = isObj(p.next) ? p.next : {};
    const at = n.at ? Date.parse(n.at) : NaN;
    const block = Number.isFinite(at) && jetzt >= at - (PREIS_VORLAUF_MS[key] ?? 0) ? n : p;
    return zahl(block[PREIS_FELD[key]]);
}
function preisEinheit(m, key, waehrung) {
    if (key === 'working_price_m3') return `${waehrung}/m³`;
    if (key === 'base_price_day') return `${waehrung}/day`;
    return `${waehrung}/${m.consumption_unit || 'kWh'}`;
}

/** Was die Integration aus der Übersicht macht (wie tools/farm/lib.mjs `erwartung`, Stand Integration 1.3.0). */
export function erwartung(summary, version = null, jetzt = Date.now()) {
    const ab11 = versionMindestens(version, '1.1.0');
    const ab13 = versionMindestens(version, '1.3.0');
    const waehrung = String(summary?.currency || 'EUR');
    const meters = (summary?.meters ?? []).filter((m) => isObj(m) && m.key);
    const gruppen = []; const seen = new Set();
    for (const m of summary?.meters ?? []) {
        const gc = isObj(m) ? m.group_contract : null;
        if (!isObj(gc) || !gc.group_id || !isObj(gc.contract)) continue;
        const key = `${m.utility}.group.${gc.group_id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const g = { key, contract: gc.contract, group: true, consumption_unit: m.consumption_unit, utility: m.utility };
        if (ab11 && 'group_forecast_12m' in m) g.forecast_12m = m.group_forecast_12m;
        if (isObj(gc.price)) g.price = gc.price;   // logic.py group_meters: der Grundpreis der Gruppe am Gerät der Gruppe
        gruppen.push(g);
    }
    const werte = new Map();
    const einheiten = new Map();
    for (const m of [...meters, ...gruppen]) {
        let keys;
        if (m.group) {
            keys = ['balance', ...('forecast_12m' in m ? ['forecast_12m', 'forecast_12m_cost'] : [])];
        } else {
            keys = ['balance', 'year_to_date', 'forecast_12m', 'days_since_reading']
                .filter((k) => !(k === 'balance' && m.contract == null) && !(k === 'forecast_12m' && m.tank != null));
            if (ab11 && isObj(m.tank)) keys.push('tank_stock', 'tank_level');
            if (ab11 && isObj(m.contract) && m.contract.payouts_received != null) keys.push('payouts_received', 'payouts_open', 'payouts_open_at_settle');
        }
        for (const k of keys) {
            const wert = k === 'balance' ? m.contract?.balance
                : k === 'days_since_reading' ? m.days_since_reading
                : k === 'forecast_12m_cost' ? m.forecast_12m?.cost
                : k === 'tank_stock' ? m.tank?.stock
                : k === 'tank_level' ? m.tank?.percent
                // Integration 1.3.0: „Bereits ausgezahlt“ zeigt die Abschläge bis heute samt Auszahlungen, wenn die App
                // sie schickt (logic.py meter_value: payouts_paid_to_date, sonst payouts_received)
                : k === 'payouts_received' && ab13 && m.contract?.payouts_paid_to_date != null ? m.contract.payouts_paid_to_date
                : k.startsWith('payouts_') ? m.contract?.[k]
                : m[k]?.value;
            const sw = `${m.key}_${k}`;
            werte.set(sw, wert ?? null);
            if (k === 'tank_stock') einheiten.set(sw, m.tank?.unit || null);
            else if (k === 'tank_level') einheiten.set(sw, '%');
            else if (k.startsWith('payouts_')) einheiten.set(sw, waehrung);
            else if (m.group && k === 'forecast_12m') einheiten.set(sw, m.consumption_unit || null);
            else if (m.group && k === 'forecast_12m_cost') einheiten.set(sw, waehrung);
        }
        if (ab13) {
            for (const k of preisSchluessel(m)) {
                const sw = `${m.key}_${k}`;
                werte.set(sw, preisWert(m, k, jetzt));
                einheiten.set(sw, preisEinheit(m, k, waehrung));
            }
        }
    }
    const listen = ab13 ? LISTEN_13.length : 0;
    return { geraete: 1 + meters.length + gruppen.length, sensoren: 5 + werte.size + listen, werte, einheiten, ab13 };
}

/** Sensoren der Integration gegen die API (wie tools/farm/lib.mjs `sensorAbweichungen`). */
export function sensorAbweichungen(sensoren, zustand, summary, todo, version = null) {
    const soll = erwartung(summary, version);
    const prefix = `${summary?.instance_id}_`;
    const falsch = []; let leer = 0;
    for (const e of sensoren) {
        const uid = String(e.unique_id ?? '');
        const sw = uid.startsWith(prefix) ? uid.slice(prefix.length) : uid;
        const roh = zustand.get(e.entity_id);
        const ist = isObj(roh) ? roh.state : roh;
        if (sw === 'todo_count') {
            if (Number(ist) !== Number(todo?.count)) falsch.push(`${sw}=${ist}`);
            continue;
        }
        if (TODO_OHNE_WERT.has(sw)) continue;
        if (soll.ab13 && LISTEN_13.includes(sw)) continue;
        if (!soll.werte.has(sw)) { falsch.push(`${sw} unerwartet`); continue; }
        const wert = soll.werte.get(sw);
        if (wert === null) {
            leer++;
            if (ist !== 'unknown') falsch.push(`${sw}=${ist} statt leer`);
        } else if (!(Math.abs(Number(ist) - Number(wert)) <= 1e-6 * Math.max(1, Math.abs(Number(wert))))) {
            falsch.push(`${sw}=${ist} statt ${wert}`);
        }
        if (soll.einheiten.has(sw) && isObj(roh)) {
            const einheit = roh.attributes?.unit_of_measurement ?? null;
            if (einheit !== soll.einheiten.get(sw)) falsch.push(`${sw} in ${einheit} statt ${soll.einheiten.get(sw)}`);
        }
    }
    return { falsch, leer };
}
