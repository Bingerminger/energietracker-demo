// node --test test/  — der YAML-Leser des Einrichters gegen PyYAML (Datei der Farm aus derselben Vorlage)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '../einrichter/lib/yaml.mjs';

const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url);

test('Dashboard-Vorlage der Integration 1.2.0 liest sich wie mit PyYAML', () => {
    const ist = parseYaml(readFileSync(fx('dashboard-v1.2.0.yaml'), 'utf8'));
    const soll = JSON.parse(readFileSync(fx('dashboard-v1.2.0.json'), 'utf8'));
    assert.deepEqual(ist, soll);
});

test('Blocktexte, Zitate, Flussformen, Skalare', () => {
    const y = [
        'a: |',
        '  zeile 1',
        '  # kein Kommentar',
        '',
        '  zeile 3',
        'b: >-',
        '  eins',
        '  zwei',
        'c: "x: \\"y\\" \\u00e4"',
        "d: 'it''s'",
        'e: [1, 2.5, true, null, "s, t"]',
        'f: {x: 1, y: [a, b]}',
        'g: wert # Kommentar',
        'h:',
        '- k: 1',
        '  l: 2',
        '- 3',
        'i: http://host:8123/pfad',
        'j: ~',
        'k: -0.5',
    ].join('\n');
    assert.deepEqual(parseYaml(y), {
        a: 'zeile 1\n# kein Kommentar\n\nzeile 3\n', b: 'eins zwei', c: 'x: "y" ä', d: "it's",
        e: [1, 2.5, true, null, 's, t'], f: { x: 1, y: ['a', 'b'] }, g: 'wert', h: [{ k: 1, l: 2 }, 3],
        i: 'http://host:8123/pfad', j: null, k: -0.5,
    });
});

test('Anker und Tags werden abgelehnt statt falsch gelesen', () => {
    assert.throws(() => parseYaml('a: &x 1\nb: *x\n'), /Zeile 1/);
    assert.throws(() => parseYaml('a: !include x.yaml\n'), /Tags/);
});
