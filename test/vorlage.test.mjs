// node --test test/  — Dashboard-Vorlagen der Integration: deutsch und englisch, festgelegt in versions.env
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dashboardAusVorlage } from '../einrichter/lib/dashboard.mjs';
import { sha256, vorlageFuer } from '../einrichter/lib/daten.mjs';
import { parseYaml } from '../einrichter/lib/yaml.mjs';

const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url);
const versionen = Object.fromEntries(readFileSync(new URL('../versions.env', import.meta.url), 'utf8').split('\n')
    .filter((z) => /^[A-Z_0-9]+=/.test(z)).map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));
const EN = 'dashboard-v1.3.0.yaml';   // Integration 1.3.0: kürzere Namen einiger Kacheln (dashboard-v1.2.0.yaml bleibt für yaml.test)
const DE = 'dashboard.de.yaml';

test('versions.env: fester Commit und Prüfsumme je Sprache, Testdateien sind genau diese Stände', () => {
    assert.match(versionen.DASHBOARD_REF, /^[0-9a-f]{40}$/);
    assert.deepEqual(vorlageFuer('de', versionen), { datei: 'dashboard.de.yaml', pruefsumme: versionen.DASHBOARD_DE_SHA256 });
    assert.deepEqual(vorlageFuer('en', versionen), { datei: 'dashboard.yaml', pruefsumme: versionen.DASHBOARD_SHA256 });
    assert.equal(sha256(readFileSync(fx(DE))), versionen.DASHBOARD_DE_SHA256, 'test/fixtures/dashboard.de.yaml = DASHBOARD_DE_SHA256');
    assert.equal(sha256(readFileSync(fx(EN))), versionen.DASHBOARD_SHA256, 'test/fixtures/dashboard-v1.3.0.yaml = DASHBOARD_SHA256');
});

test('Deutsche Vorlage liest sich wie mit PyYAML', () => {
    assert.deepEqual(parseYaml(readFileSync(fx(DE), 'utf8')), JSON.parse(readFileSync(fx('dashboard.de.json'), 'utf8')));
});

test('Beide Vorlagen ergeben im Demohaus dasselbe Dashboard, nur die Texte sind anders', () => {
    // Haushalt wie das Demohaus: Strom mit Vertrag, Wasser, Einspeisung, Erzeugung; ohne Gas, Fernwärme, Öl, Pellets
    const summary = { instance_id: 'i', meters: [
        { key: 'm_strom', utility: 'strom', contract: {} }, { key: 'm_wasser', utility: 'wasser', contract: {} },
        { key: 'm_pv_e', utility: 'pv_einspeisung', contract: {} }, { key: 'm_pv_g', utility: 'pv_erzeugung' },
        { key: 'm_waerme', utility: 'waerme' },
    ] };
    const sensoren = ['balance', 'year_to_date', 'forecast_12m', 'days_since_reading', 'payouts_open'];
    const eintraege = [
        ...['todo_count', 'todo_next', 'todo_next_date', 'todo_upcoming', 'todo_upcoming_date']
            .map((k) => ({ unique_id: `i_${k}`, entity_id: `sensor.et_${k}` })),
        ...summary.meters.flatMap((m) => sensoren.map((k) => ({ unique_id: `i_${m.key}_${k}`, entity_id: `sensor.${m.key}_${k}` }))),
    ];
    const en = dashboardAusVorlage(parseYaml(readFileSync(fx(EN), 'utf8')), summary, eintraege);
    const de = dashboardAusVorlage(parseYaml(readFileSync(fx(DE), 'utf8')), summary, eintraege);
    assert.deepEqual(de.offen, []);
    assert.equal(de.weg, en.weg);
    assert.equal(de.weg, 4, 'Gas, Fernwärme, Heizöl, Holzpellets');
    const ohneText = (c) => JSON.parse(JSON.stringify(c, (k, v) => (['heading', 'name', 'title', 'content'].includes(k) ? '' : v)));
    assert.deepEqual(ohneText(de.config), ohneText(en.config));
    assert.equal(de.config.views[0].sections[0].cards[0].heading, 'Zu tun');
    assert.equal(en.config.views[0].sections[0].cards[0].heading, 'To do');
    const ueberschriften = de.config.views[0].sections.map((s) => s.cards[0].heading);
    assert.deepEqual(ueberschriften, ['Zu tun', 'Nächster Termin', 'Strom', 'Wasser', 'PV-Einspeisung', 'PV-Erzeugung', 'Heizwärme']);
});
