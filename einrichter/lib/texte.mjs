// Meldungen auf Deutsch oder Englisch aus texte/de.txt und texte/en.txt (dieselben Dateien liest das Skript
// ./demohaus). Sprache aus DEMOHAUS_MELDUNGEN (setzt ./demohaus: --sprache, sonst LANG), Standard Englisch.
import { readFileSync } from 'node:fs';

const ORDNER = new URL('../texte/', import.meta.url);

/** „schlüssel=Text“ je Zeile, # für Kommentare; \n im Text wird ein Zeilenumbruch. */
export function textDatei(sprache) {
    const m = new Map();
    for (const zeile of readFileSync(new URL(`${sprache}.txt`, ORDNER), 'utf8').split('\n')) {
        if (!zeile.trim() || zeile.startsWith('#')) continue;
        const i = zeile.indexOf('=');
        if (i > 0) m.set(zeile.slice(0, i), zeile.slice(i + 1));
    }
    return m;
}

const cache = new Map();
const datei = (s) => { if (!cache.has(s)) cache.set(s, textDatei(s)); return cache.get(s); };
let sprache = process.env.DEMOHAUS_MELDUNGEN === 'de' ? 'de' : 'en';

export function meldeSprache(s) { if (s) sprache = s === 'de' ? 'de' : 'en'; return sprache; }

/** Text zum Schlüssel mit Platzhaltern {name}; fehlt er, der englische, sonst [schlüssel]. */
export function t(schluessel, werte = {}) {
    let s = datei(sprache).get(schluessel) ?? datei('en').get(schluessel) ?? `[${schluessel}]`;
    for (const [k, v] of Object.entries(werte)) s = s.split(`{${k}}`).join(String(v));
    return s.replaceAll('\\n', '\n');
}
