// node --test test/  — evcc vorbereiten: Konfiguration aus der Vorlage, Datenbank mit Ladevorgängen, ZIP-Prüfung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { runInNewContext } from 'node:vm';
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

/** sonne() aus dem gemeinsamen Skript der evcc.yaml, ausgeführt zu einer festen Ortszeit des Rechners. */
function sonneUm(yaml, jahr, monat, tag, stunde, minute = 0) {
    const skript = yaml.split('\njavascript:\n')[1].split('\nmeters:\n')[0].split('    script: |\n')[1]
        .split('\n').map((z) => z.slice(6)).join('\n');
    const fest = new Date(jahr, monat - 1, tag, stunde, minute).getTime();
    class Uhr extends Date { constructor(...a) { super(...(a.length ? a : [fest])); } }
    return runInNewContext(`${skript}\nsonne();`, { Date: Uhr, Math });
}

test('Sonne nach der Uhrzeit: nachts 0, an einem Dezembermittag wenig, im Juni viel', () => {
    const y = evccYaml({ pv_kwp: 9.8 }, 'de');
    assert.match(y, /var film = false;/);
    assert.equal(sonneUm(y, 2026, 12, 8, 0, 30), 0);
    assert.equal(sonneUm(y, 2026, 12, 8, 20), 0);
    const dezember = sonneUm(y, 2026, 12, 8, 12, 30);
    assert.ok(dezember > 2000 && dezember < 3000, `Dezembermittag ${dezember}`);
    assert.ok(sonneUm(y, 2026, 6, 21, 13) > 6000);
});

test('Film-Schalter: klarer Mittag zu jeder Uhrzeit und Jahreszeit, ruhig (rund 62 % der Spitzenleistung)', () => {
    const y = evccYaml({ pv_kwp: 9.8 }, 'de', true);
    assert.match(y, /var film = true;/);
    for (const [m, t, h] of [[12, 8, 0], [12, 8, 12], [12, 8, 21], [6, 21, 3], [3, 1, 18]]) {
        const w = sonneUm(y, 2026, m, t, h);
        assert.ok(w >= 9800 * 0.62 * 0.97 && w <= 9800 * 0.62, `${t}.${m}. ${h} Uhr: ${w}`);
    }
    // ohne den Schalter bleibt alles wie vorher: die Konfiguration unterscheidet sich nur in dieser Zeile
    const ohne = evccYaml({ pv_kwp: 9.8 }, 'de').split('\n');
    const mit = y.split('\n');
    assert.equal(mit.length, ohne.length);
    assert.deepEqual(mit.filter((z, i) => z !== ohne[i]), ['      var film = true;']);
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
