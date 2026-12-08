// node --test test/  — Kosten-Statistiken für das Energie-Dashboard (Menge × Arbeitspreis des gültigen Vertrags)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kostenStatistiken, preisAm } from '../einrichter/lib/kosten.mjs';

const strom = [
    { id: 'a', meter_id: 'm1', start: '2025-01-01', end: '2025-12-31', working_prices: [{ from: '2025-01-01', ct_per_kwh: 30 }] },
    { id: 'b', meter_id: 'm1', start: '2026-01-01', end: null, working_prices: [{ from: '2026-01-01', ct_per_kwh: 25 }, { from: '2026-07-01', ct_per_kwh: 20 }] },
    { id: 's', meter_id: 'm1', start: '2026-01-01', end: null, is_shadow: true, working_prices: [{ from: '2026-01-01', ct_per_kwh: 1 }] },
];
const wasser = [{ id: 'w', meter_id: 'm2', start: '2025-01-01', end: null,
    trinkwasser: { working_prices: [{ from: '2025-01-01', ct_per_m3: 200 }] },
    schmutzwasser: { basis: 'trinkwasser', working_prices: [{ from: '2025-01-01', ct_per_m3: 300 }] } }];
const einsp = [{ id: 'e', meter_id: 'm3', start: '2023-01-01', end: '2043-12-31', working_prices: [{ from: '2023-01-01', ct_per_kwh: 8.2 }] }];

test('Arbeitspreis am Tag: Vertrag und Preisstufe, Schattenvertrag zählt nicht', () => {
    assert.equal(preisAm(strom, '2025-06-01'), 0.30);
    assert.equal(preisAm(strom, '2026-03-01'), 0.25);
    assert.equal(preisAm(strom, '2026-07-01'), 0.20);
    assert.equal(preisAm(strom, '2024-06-01'), null);
    assert.equal(preisAm(wasser, '2025-06-01'), 5.00);   // 2 € Trink- + 3 € Schmutzwasser je m³
});

test('Kosten-Reihe: Summe = Menge × Preis, Wechsel am Ortstag (Europe/Berlin), Zuordnung in den Energie-Einstellungen', () => {
    const backup = { utilities: {
        strom: { meters: [{ id: 'm1', external_id: 'netz' }, { id: 'm4', external_id: 'wallbox' }], contracts: strom },
        wasser: { meters: [{ id: 'm2', external_id: 'wasser' }], contracts: wasser },
        pv_einspeisung: { meters: [{ id: 'm3', external_id: 'pv_einspeisung' }], contracts: einsp },
    } };
    // 31.12.2025 22:00 Ortszeit (21:00 UTC) bis 01.01.2026 02:00: zwei Stunden zu 30 ct, zwei zu 25 ct
    const stat = (id, unit) => ({ statistic_id: `demohaus:${id}`, name: id, source: 'demohaus', unit_of_measurement: unit,
        start: '2025-12-31T21:00:00Z', scale: 0.001, state_start: 0, values: [1000, 2000, 1000, 3000] });
    const ha = { statistics: [stat('netz', 'kWh'), stat('wallbox', 'kWh'), stat('wasser', 'm³'), stat('pv_einspeisung', 'kWh')],
        energy: { energy_sources: [
            { type: 'grid', stat_energy_from: 'demohaus:netz', stat_energy_to: 'demohaus:pv_einspeisung', stat_cost: null, stat_compensation: null },
            { type: 'water', stat_energy_from: 'demohaus:wasser', stat_cost: null },
        ], device_consumption: [{ stat_consumption: 'demohaus:wallbox' }] } };
    const k = kostenStatistiken(backup, ha);
    assert.deepEqual(k.statistiken.map((s) => s.statistic_id),
        ['demohaus:netz_kosten', 'demohaus:wasser_kosten', 'demohaus:pv_einspeisung_verguetung']);
    const summe = (s) => s.values.reduce((a, b) => a + b, 0) * s.scale;
    assert.ok(Math.abs(summe(k.statistiken[0]) - (1 * 0.30 + 2 * 0.30 + 1 * 0.25 + 3 * 0.25)) < 1e-9);
    assert.ok(Math.abs(summe(k.statistiken[1]) - 7 * 5) < 1e-9);
    assert.ok(Math.abs(summe(k.statistiken[2]) - 7 * 0.082) < 1e-9);
    assert.equal(k.statistiken[0].unit_of_measurement, 'EUR');
    const [netz, w] = k.energy.energy_sources;
    assert.equal(netz.stat_cost, 'demohaus:netz_kosten');
    assert.equal(netz.stat_compensation, 'demohaus:pv_einspeisung_verguetung');
    assert.equal(w.stat_cost, 'demohaus:wasser_kosten');
    assert.equal(ha.energy.energy_sources[0].stat_cost, null, 'die Eingabe bleibt unverändert');
});
