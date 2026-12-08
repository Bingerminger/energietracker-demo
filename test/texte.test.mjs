// node --test test/  — Meldungen auf Deutsch und Englisch: eine Stelle (einrichter/texte/), vollständig, benutzt,
// kein Text am Rand vorbei; die Sprache folgt --sprache, sonst LC_ALL/LC_MESSAGES/LANG.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { meldeSprache, t, textDatei } from '../einrichter/lib/texte.mjs';

const wurzel = new URL('../', import.meta.url);
const lies = (p) => readFileSync(new URL(p, wurzel), 'utf8');
const DE = textDatei('de');
const EN = textDatei('en');
const platzhalter = (s) => [...s.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]).sort();
const skript = lies('demohaus');
const js = ['einrichter/main.mjs', ...readdirSync(new URL('einrichter/lib/', wurzel)).map((f) => `einrichter/lib/${f}`)]
    .map((f) => [f, lies(f)]);

test('de.txt und en.txt: dieselben Schlüssel und Platzhalter, keine leeren und keine doppelten', () => {
    assert.deepEqual([...DE.keys()].sort(), [...EN.keys()].sort());
    for (const [k, de] of DE) {
        assert.ok(de.trim() && EN.get(k).trim(), `${k} leer`);
        assert.deepEqual(platzhalter(de), platzhalter(EN.get(k)), k);
    }
    for (const datei of ['de', 'en']) {
        const keys = lies(`einrichter/texte/${datei}.txt`).split('\n').filter((z) => z && !z.startsWith('#')).map((z) => z.split('=')[0]);
        assert.equal(new Set(keys).size, keys.length, `${datei}.txt: Schlüssel doppelt`);
    }
});

test('Jeder Schlüssel im Code steht in den Texten, und jeder Text wird benutzt', () => {
    const imSkript = new Set(skript.match(/\bsh\.[a-z_]+/g));
    const imJs = new Set(js.flatMap(([, s]) => s.match(/'e\.[a-z_]+'/g) ?? []).map((k) => k.slice(1, -1)));
    // dynamisch: t(`e.q_${d.zustand}`) mit den Zuständen aus quelleVergleichen
    for (const z of ['fehlt', 'gleich', 'anders', 'offen']) imJs.add(`e.q_${z}`);
    for (const k of [...imSkript, ...imJs]) assert.ok(DE.has(k), `${k} fehlt in den Texten`);
    const unbenutzt = [...DE.keys()].filter((k) => !imSkript.has(k) && !imJs.has(k));
    assert.deepEqual(unbenutzt, []);
});

test('Kein Text am Rand vorbei: Meldungen im Skript nur über t', () => {
    const erlaubt = ['say ""', 'info "docker image rm$bilder"'];
    const zeilen = skript.split('\n').filter((z) => !z.trim().startsWith('#'));
    const roh = zeilen.filter((z) => /\b(say|ok|nok|info|fail) "/.test(z) && !erlaubt.some((e) => z.includes(e))
        && !/\b(say|ok|nok|info|fail) "\$\(t /.test(z) && !/^\s*(say|ok|nok|info|fail)\(\)/.test(z));
    assert.deepEqual(roh, []);
});

test('Kein Text am Rand vorbei: Prüfungen, Hinweise und Fehler des Einrichters nur über t', () => {
    const namen = new Set(['Energietracker', 'Home Assistant', 'evcc', 'Analytics', 'Open WebUI']);
    for (const [f, s] of js) {
        if (f.endsWith('yaml.mjs') || f.endsWith('texte.mjs')) continue;   // Fehler des YAML-Lesers nennen die Zeile, für Entwickler
        for (const m of s.matchAll(/\b(check|hinweis|abschnitt|warten)\(\s*(['`])([^'`]*)\2/g)) {
            assert.ok(namen.has(m[3]), `${f}: ${m[1]}(${m[2]}${m[3]}${m[2]})`);
        }
        for (const m of s.matchAll(/new Error\(\s*(['`])([^'`]*)\1/g)) {
            assert.match(m[2], /^(HTTP \$\{r\.status\}|\$\{url\}: .*|\$\{m\.error\?\.code \?\? 'error'\}: .*)$/, `${f}: new Error(${m[2]})`);
        }
    }
});

test('t(): Platzhalter, Zeilenumbruch, Rückfall auf Englisch, unbekannter Schlüssel sichtbar', () => {
    meldeSprache('de');
    assert.equal(t('sh.port_bereich', { port: 80 }), 'Port 80 liegt außerhalb von 1024 bis 65535');
    assert.match(t('sh.lan_warnung', { host: '10.0.0.2' }), /\n {2}\(http:\/\/10\.0\.0\.2:…\)/);
    assert.equal(t('gibt.es.nicht'), '[gibt.es.nicht]');
    meldeSprache('en');
    assert.equal(t('e.ende_rot', { ok: 3, fehler: 1, wort: 'checks', s: 2 }), 'RED: 3 ok, 1 errors, checks 2 s');
});

/** ./demohaus hilfe mit einer Umgebung (ohne Docker: die Hilfe braucht keins). */
function hilfe(env, ...args) {
    return execFileSync('bash', ['demohaus', 'hilfe', ...args], { cwd: new URL('.', wurzel), encoding: 'utf8',
        env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env } });
}

test('Sprache der Meldungen: --sprache, sonst LC_ALL, LC_MESSAGES, LANG (de* = Deutsch), sonst Englisch', () => {
    const de = /^Demohaus: /; const en = /^Demo house: /;
    assert.match(hilfe({ LANG: 'de_DE.UTF-8' }), de);
    assert.match(hilfe({ LANG: 'de_AT.UTF-8' }), de);
    assert.match(hilfe({ LANG: 'C.UTF-8' }), en);
    assert.match(hilfe({ LANG: 'en_GB.UTF-8' }), en);
    assert.match(hilfe({}), en);
    assert.match(hilfe({ LANG: 'en_US.UTF-8', LC_ALL: 'de_DE.UTF-8' }), de);
    assert.match(hilfe({ LANG: 'de_DE.UTF-8', LC_MESSAGES: 'en_US.UTF-8' }), en);
    assert.match(hilfe({ LANG: 'de_DE.UTF-8' }, '--sprache', 'en'), en);
    assert.match(hilfe({ LANG: 'C' }, '--sprache=de'), de);
});

test('Film-Schalter nur im README, nicht in der Hilfe', () => {
    for (const lang of ['de_DE.UTF-8', 'C.UTF-8']) assert.doesNotMatch(hilfe({ LANG: lang }), /film/i);
    assert.match(lies('README.md'), /--film/);
    assert.match(skript, /--film\) FILM=1/);
});

test('Das Image des Einrichters bringt die Texte mit', () => {
    assert.match(lies('einrichter/Dockerfile'), /^COPY texte\/ \.\/texte\/$/m);
    assert.match(lies('compose.yml'), /DEMOHAUS_MELDUNGEN: \$\{DEMOHAUS_MELDUNGEN:-en\}/);
});
