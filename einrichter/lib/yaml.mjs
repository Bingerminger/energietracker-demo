// Kleiner YAML-Leser für die Dashboard-Vorlage der Integration (examples/dashboard.yaml), ohne Pakete.
//
// Kann, was eine Lovelace-Konfiguration braucht: Abbildungen und Listen in Blockform (auch „- schluessel: wert“),
// Blocktexte (| |- |+ > >-), Kommentare, Zeichenketten in einfachen und doppelten Anführungszeichen, einzeilige
// Flussformen ([a, b] und {a: 1}) und die Skalare des Kernschemas von YAML 1.2 (wie js-yaml im Rohkonfigurations-
// Editor von Home Assistant). Anker, Verweise, Tags und mehrere Dokumente lehnt er mit Zeilennummer ab, statt sie
// falsch zu lesen; dann fehlt nur das Dashboard aus der Vorlage, der Rest der Einrichtung läuft weiter.

export function parseYaml(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    let i = 0;
    const n = lines.length;

    const fail = (msg, zeile = i) => { throw new Error(`YAML Zeile ${zeile + 1}: ${msg}`); };
    const indentOf = (l) => {
        const m = /^( *)(\t?)/.exec(l);
        if (m[2]) fail('Tabulator in der Einrückung');
        return m[1].length;
    };
    const leer = (l) => { const t = l.trim(); return t === '' || t.startsWith('#'); };
    const skip = () => {
        while (i < n && (leer(lines[i]) || /^(---|\.\.\.)\s*(#.*)?$/.test(lines[i]))) {
            if (/^---/.test(lines[i]) && i > 0 && lines.slice(0, i).some((l) => !leer(l) && !/^---/.test(l))) fail('mehrere Dokumente');
            i++;
        }
    };
    const istListe = (rest) => rest === '-' || rest.startsWith('- ');

    function knoten(minIndent) {
        skip();
        if (i >= n) return null;
        const ind = indentOf(lines[i]);
        if (ind < minIndent) return null;
        const rest = lines[i].slice(ind);
        if (istListe(rest)) return liste(ind);
        if (/^[[{]/.test(rest)) { const v = einzeilig(rest); i++; return v; }
        if (!schluessel(rest)) { const v = einzeilig(rest); i++; return v; }
        return abbildung(ind);
    }

    function liste(ind) {
        const arr = [];
        for (;;) {
            skip();
            if (i >= n) break;
            const li = indentOf(lines[i]);
            if (li < ind) break;
            if (li > ind) fail('unerwartete Einrückung in der Liste');
            const rest = lines[i].slice(li);
            if (!istListe(rest)) break;
            const nach = rest === '-' ? '' : rest.slice(2);
            const a = nach.trimStart();
            const spalte = li + 2 + (nach.length - a.length);
            if (a === '' || a.startsWith('#')) {
                i++;
                arr.push(knoten(ind + 1));
            } else if (istListe(a) || schluessel(a)) {
                // „- schluessel: wert“ oder „- - x“: dieselbe Zeile ab der Spalte des Inhalts weiterlesen
                lines[i] = ' '.repeat(spalte) + a;
                arr.push(istListe(a) ? liste(spalte) : abbildung(spalte));
            } else if (/^[|>]/.test(a)) {
                i++;
                arr.push(blocktext(a, ind));
            } else {
                arr.push(einzeilig(a));
                i++;
            }
        }
        return arr;
    }

    function abbildung(ind) {
        const obj = {};
        for (;;) {
            skip();
            if (i >= n) break;
            const li = indentOf(lines[i]);
            if (li < ind) break;
            if (li > ind) fail('unerwartete Einrückung');
            const rest = lines[i].slice(li);
            if (istListe(rest)) break;
            const k = schluessel(rest);
            if (!k) fail('Schlüssel erwartet');
            if (Object.prototype.hasOwnProperty.call(obj, k.key)) fail(`Schlüssel „${k.key}“ doppelt`);
            const v = k.after.trim();
            const zeile = i;
            i++;
            if (v === '' || v.startsWith('#')) {
                skip();
                if (i < n) {
                    const ni = indentOf(lines[i]);
                    const nr = lines[i].slice(ni);
                    if (ni > ind) obj[k.key] = knoten(ni);
                    else if (ni === ind && istListe(nr)) obj[k.key] = liste(ind);
                    else obj[k.key] = null;
                } else obj[k.key] = null;
            } else if (/^[|>]/.test(v)) {
                obj[k.key] = blocktext(v, ind);
            } else {
                const merk = i;
                i = zeile;
                obj[k.key] = einzeilig(v);
                i = merk;
            }
        }
        return obj;
    }

    /** „schluessel: …“ am Anfang von `rest`; liefert Schlüssel und den Rest nach dem Doppelpunkt. */
    function schluessel(rest) {
        let m;
        if (rest.startsWith('"') || rest.startsWith("'")) {
            const q = zitat(rest);
            if (!q) return null;
            m = /^\s*:(\s|$)(.*)$/.exec(rest.slice(q.laenge));
            return m ? { key: q.wert, after: m[2] ?? '' } : null;
        }
        if (/^[?&*!%@`]/.test(rest)) return null;
        m = /^([^#{}[\],:]+?|[^#{}[\],]+?)\s*:(?:\s+(.*)|)$/.exec(rest);
        if (!m) return null;
        const key = m[1].trim();
        if (key === '' || key.startsWith('- ')) return null;
        return { key, after: m[2] ?? '' };
    }

    function zitat(s) {
        if (s.startsWith("'")) {
            let out = ''; let j = 1;
            for (; j < s.length; j++) {
                if (s[j] === "'") { if (s[j + 1] === "'") { out += "'"; j++; } else return { wert: out, laenge: j + 1 }; }
                else out += s[j];
            }
            return null;
        }
        let out = ''; let j = 1;
        const esc = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/', '0': '\0', ' ': ' ', b: '\b', e: '\x1b', a: '\x07' };
        for (; j < s.length; j++) {
            const c = s[j];
            if (c === '"') return { wert: out, laenge: j + 1 };
            if (c !== '\\') { out += c; continue; }
            const e = s[++j];
            if (e in esc) out += esc[e];
            else if (e === 'x' || e === 'u' || e === 'U') {
                const len = e === 'x' ? 2 : e === 'u' ? 4 : 8;
                const hex = s.slice(j + 1, j + 1 + len);
                if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length !== len) return null;
                out += String.fromCodePoint(parseInt(hex, 16));
                j += len;
            } else return null;
        }
        return null;
    }

    /** Wert in einer Zeile: Zitat, Flussform oder Skalar (Kommentar dahinter erlaubt). */
    function einzeilig(v) {
        if (/^[&*!]/.test(v)) fail('Anker, Verweise und Tags werden nicht gelesen');
        if (v.startsWith('"') || v.startsWith("'")) {
            const q = zitat(v);
            if (!q) fail('Zeichenkette nicht geschlossen');
            const r = v.slice(q.laenge).trim();
            if (r !== '' && !r.startsWith('#')) fail('Text nach der Zeichenkette');
            return q.wert;
        }
        if (v.startsWith('[') || v.startsWith('{')) {
            const f = fluss(v, 0);
            const r = v.slice(f.ende).trim();
            if (r !== '' && !r.startsWith('#')) fail('Text nach der Flussform');
            return f.wert;
        }
        const c = /\s#/.exec(v);
        return skalar((c ? v.slice(0, c.index) : v).trim());
    }

    function fluss(s, j) {
        const ws = () => { while (j < s.length && /\s/.test(s[j])) j++; };
        const wert = () => {
            ws();
            if (s[j] === '[' || s[j] === '{') { const f = fluss(s, j); j = f.ende; return f.wert; }
            if (s[j] === '"' || s[j] === "'") {
                const q = zitat(s.slice(j));
                if (!q) fail('Zeichenkette nicht geschlossen');
                j += q.laenge;
                return q.wert;
            }
            const m = /^[^,\]}]*/.exec(s.slice(j));
            let roh = m[0];
            const doppel = /:\s/.exec(roh);
            if (doppel) roh = roh.slice(0, doppel.index);
            j += roh.length;
            return skalar(roh.trim());
        };
        if (s[j] === '[') {
            j++; const arr = [];
            ws();
            if (s[j] === ']') return { wert: arr, ende: j + 1 };
            for (;;) {
                arr.push(wert()); ws();
                if (s[j] === ',') { j++; ws(); if (s[j] === ']') return { wert: arr, ende: j + 1 }; continue; }
                if (s[j] === ']') return { wert: arr, ende: j + 1 };
                fail('Flussliste nicht geschlossen');
            }
        }
        j++; const obj = {};
        ws();
        if (s[j] === '}') return { wert: obj, ende: j + 1 };
        for (;;) {
            const k = wert(); ws();
            if (s[j] !== ':') fail('Doppelpunkt in der Flussabbildung erwartet');
            j++;
            obj[String(k)] = wert(); ws();
            if (s[j] === ',') { j++; ws(); if (s[j] === '}') return { wert: obj, ende: j + 1 }; continue; }
            if (s[j] === '}') return { wert: obj, ende: j + 1 };
            fail('Flussabbildung nicht geschlossen');
        }
    }

    function blocktext(kopf, elternIndent) {
        const m = /^([|>])([-+]?)([1-9]?)([-+]?)\s*(#.*)?$/.exec(kopf);
        if (!m) fail('Blocktext-Kopf nicht lesbar', i - 1);
        const gefaltet = m[1] === '>';
        const chomp = m[2] || m[4];
        let inhaltIndent = m[3] ? elternIndent + Number(m[3]) : null;
        const roh = [];
        while (i < n) {
            const l = lines[i];
            if (l.trim() === '') { roh.push(''); i++; continue; }
            const li = indentOf(l);
            if (inhaltIndent === null) {
                if (li <= elternIndent) break;
                inhaltIndent = li;
            }
            if (li < inhaltIndent) break;
            roh.push(l.slice(inhaltIndent));
            i++;
        }
        // Leere Zeilen am Ende gehören zum Chomping, nicht zum Inhalt
        let ende = roh.length;
        while (ende > 0 && roh[ende - 1] === '') ende--;
        const inhalt = roh.slice(0, ende);
        const leerAmEnde = roh.length - ende;
        let text;
        if (!gefaltet) text = inhalt.join('\n');
        else {
            text = '';
            for (let k = 0; k < inhalt.length; k++) {
                const z = inhalt[k];
                if (k === 0) { text = z; continue; }
                const vor = inhalt[k - 1];
                if (z === '' || vor === '' || /^\s/.test(z) || /^\s/.test(vor)) text += '\n' + z;
                else text += ' ' + z;
            }
        }
        if (inhalt.length === 0) return chomp === '+' ? '\n'.repeat(leerAmEnde) : '';
        if (chomp === '-') return text;
        if (chomp === '+') return text + '\n' + '\n'.repeat(leerAmEnde);
        return text + '\n';
    }

    const wurzel = knoten(0);
    skip();
    if (i < n) fail('Inhalt nach dem Ende des Dokuments');
    return wurzel;
}

/** Skalar nach dem Kernschema von YAML 1.2 (wie js-yaml). */
export function skalar(s) {
    if (s === '' || s === '~' || s === 'null' || s === 'Null' || s === 'NULL') return null;
    if (s === 'true' || s === 'True' || s === 'TRUE') return true;
    if (s === 'false' || s === 'False' || s === 'FALSE') return false;
    if (/^[-+]?[0-9]+$/.test(s)) return parseInt(s, 10);
    if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s.slice(2), 16);
    if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
    if (/^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(s)) return parseFloat(s);
    if (/^[-+]?\.(inf|Inf|INF)$/.test(s)) return s.startsWith('-') ? -Infinity : Infinity;
    if (/^\.(nan|NaN|NAN)$/.test(s)) return NaN;
    return s;
}
