// node --test test/  — evcc vorbereiten: Konfiguration aus der Vorlage, Datenbank mit Ladevorgängen, ZIP-Prüfung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { evccDatenbank, evccYaml, evccZeit } from '../einrichter/lib/evcc.mjs';
import { zipNamen } from '../einrichter/lib/daten.mjs';

test('Zeitstempel wie evcc: Ortszeit mit Versatz, Sommer- und Winterzeit', () => {
    assert.equal(evccZeit('2026-12-01T17:00:00Z'), '2026-12-01 18:00:00+01:00');
    assert.equal(evccZeit('2026-07-01T17:00:00Z'), '2026-07-01 19:00:00+02:00');
    assert.equal(evccZeit('2026-12-01 18:00:00+01:00'), '2026-12-01 18:00:00+01:00');
});

test('evcc.yaml: alle Platzhalter gefüllt, Namen als YAML-Zeichenketten', () => {
    const y = evccYaml({ ladepunkt: 'Garage', fahrzeug: 'Dienstwagen "neu"', pv_kwp: 9.8 }, 'de');
    assert.doesNotMatch(y, /\{\{[A-Z_]+\}\}/);
    assert.match(y, /title: "Garage"/);
    assert.match(y, /title: "Dienstwagen \\"neu\\""/);
    assert.match(y, /title: "Wärmepumpe"/);
    assert.match(evccYaml({}, 'en'), /title: "Demo house"/);
});

test('Datenbank: Tabelle sessions wie evcc 0.319, Zeilen vollständig, zweiter Aufruf lässt sie stehen', () => {
    const dir = mkdtempSync(join(tmpdir(), 'demohaus-evcc-'));
    try {
        const f = join(dir, 'evcc.db');
        const s = [{ created: '2026-12-01 18:00:00+01:00', finished: '2026-12-01 21:30:00+01:00', loadpoint: 'Garage', vehicle: 'Dienstwagen',
            charged_kwh: 21.5, charge_duration: 12600000000000, solar_percentage: 0, price: 6.45, price_per_kwh: 0.3, meter_start_kwh: 1000, meter_end_kwh: 1021.5 }];
        assert.deepEqual(evccDatenbank(f, s), { neu: true, anzahl: 1 });
        assert.deepEqual(evccDatenbank(f, [...s, ...s]), { neu: false, anzahl: null });
        const db = new DatabaseSync(f);
        const z = db.prepare('SELECT created, loadpoint, vehicle, charged_kwh, charge_duration FROM sessions').all();
        db.close();
        assert.equal(z.length, 1);
        assert.equal(z[0].created, '2026-12-01 18:00:00+01:00');
        assert.equal(z[0].charge_duration, 12600000000000);
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ZIP: Namen aus dem zentralen Verzeichnis', () => {
    // kleinste gültige ZIP-Datei mit einem Eintrag „a/../b“ (nur Verzeichnis, ohne Inhalt)
    const name = Buffer.from('a/../b');
    const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(name.length, 28);
    const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(46 + name.length, 12); eocd.writeUInt32LE(0, 16);
    assert.deepEqual(zipNamen(Buffer.concat([cd, name, eocd])), ['a/../b']);
});
