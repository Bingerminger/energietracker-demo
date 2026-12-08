// node --test test/  — README auf Englisch und Deutsch: dieselben Abschnitte, alle Befehle und Optionen, die Meldungen
// der Fehlersuche so, wie das Skript sie ausgibt, Stil des Energietrackers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { meldeSprache, t } from '../einrichter/lib/texte.mjs';

const lies = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const EN = lies('README.md');
const DE = lies('README.de.md');
const ueberschriften = (s) => s.split('\n').filter((z) => /^#{1,3} /.test(z));
const fliesstext = (s) => s.replace(/```[\s\S]*?```/g, '').split('\n').filter((z) => !z.startsWith('|') && !z.startsWith('<'));

test('Beide Sprachen: Umschalter oben, gleich viele Abschnitte in derselben Reihenfolge', () => {
    assert.match(EN, /<b>English<\/b> · <a href="README\.de\.md">Deutsch<\/a>/);
    assert.match(DE, /<a href="README\.md">English<\/a> · <b>Deutsch<\/b>/);
    assert.equal(ueberschriften(EN).length, ueberschriften(DE).length);
    assert.deepEqual(ueberschriften(EN).map((z) => z.split(' ')[0]), ueberschriften(DE).map((z) => z.split(' ')[0]));
    assert.ok(ueberschriften(DE).includes('## Energietracker im Zusammenspiel'));
    assert.ok(ueberschriften(EN).includes('## Energietracker, all together'));
    assert.ok(ueberschriften(DE).includes('## Was geprüft wird'));
    assert.ok(ueberschriften(EN).includes('## What is checked'));
});

test('Alle Befehle und Optionen in beiden Sprachen, der Film-Schalter unter „Für Bilder und Filme“', () => {
    for (const s of [EN, DE]) {
        for (const w of ['./demohaus up', './demohaus check', './demohaus status', './demohaus zugang', './demohaus down',
            './demohaus down --alles', '--sprache', '--ki', '--lan', 'DEMOHAUS_PORT_HA', 'DEMOHAUS_QUELLE',
            'DEMOHAUS_QUELLE_INTEGRATION', 'versions.env', 'CREDITS.md']) {
            assert.ok(s.includes(w), w);
        }
    }
    assert.match(DE.split('## Für Bilder und Filme')[1].split('\n## ')[0], /--film.*DEMOHAUS_FILM=1/s);
    assert.match(EN.split('## For pictures and films')[1].split('\n## ')[0], /--film.*DEMOHAUS_FILM=1/s);
});

test('Fehlersuche zitiert die Meldungen, wie das Skript sie ausgibt', () => {
    const faelle = [['sh.port_belegt', { port: 18123, name: 'HA', vorschlag: 18124 }], ['sh.docker_aus', {}],
        ['sh.speicher_wenig', { mb: '…' }], ['e.v_daten_alt', { tag: '…' }]];
    for (const [sprache, readme] of [['de', DE], ['en', EN]]) {
        meldeSprache(sprache);
        const tabelle = readme.split(sprache === 'de' ? '## Fehlersuche' : '## Troubleshooting')[1].split('\n## ')[0];
        for (const [k, w] of faelle) {
            // zitiert wird der Anfang der Meldung bis zum ersten Satzzeichen
            const anfang = t(k, w).split(/[.;(]/)[0].trim();
            assert.ok(tabelle.includes(anfang), `${sprache}: „${anfang}“ (${k})`);
        }
    }
});

test('Stil: keine Gedankenstriche im Fließtext, keine Emoji in Überschriften, Verweise statt Kopien', () => {
    for (const [name, s] of [['README.md', EN], ['README.de.md', DE]]) {
        const striche = fliesstext(s).filter((z) => / [–—] /.test(z));
        assert.deepEqual(striche, [], name);
        for (const u of ueberschriften(s)) assert.doesNotMatch(u, /[☀-➿\u{1f300}-\u{1faff}]/u, u);
        // Installation, Integration, App und KI stehen in ihren Repos und werden verlinkt
        for (const ziel of ['energietracker-ha', 'energietracker-integration', 'ki-assistent.md', 'installation.md']) {
            assert.ok(s.includes(ziel), `${name}: ${ziel}`);
        }
    }
});
