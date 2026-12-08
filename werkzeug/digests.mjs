#!/usr/bin/env node
// Digests der Images für versions.env (Werkzeug des Maintainers bei jedem Release, Node 22 oder neuer, ohne Pakete).
//
//   node werkzeug/digests.mjs            Digest je Image aus der Registry lesen und versions.env anpassen
//   node werkzeug/digests.mjs --pruefen  nur vergleichen: Exit 1, wenn ein Digest nicht zum Tag passt
//                                        oder eine Plattform (linux/amd64, linux/arm64) fehlt
//
// Gelesen wird ohne Anmeldung über die Registry-Schnittstelle (ghcr.io, Docker Hub). Der Digest ist der des
// Index (Multi-Arch), damit derselbe Eintrag auf x86_64 und arm64 (auch Raspberry Pi OS 64 bit) passt.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATEI = fileURLToPath(new URL('../versions.env', import.meta.url));
const PRUEFEN = process.argv.includes('--pruefen');
const PLATTFORMEN = ['linux/amd64', 'linux/arm64'];
const ACCEPT = [
    'application/vnd.oci.image.index.v1+json',
    'application/vnd.docker.distribution.manifest.list.v2+json',
    'application/vnd.oci.image.manifest.v1+json',
    'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');

// Image → Variablen in versions.env (Name des Images, Tag, Digest)
const IMAGES = [
    { name: 'ghcr.io/bingerminger/energietracker', tag: 'ET_VERSION', digest: 'ET_DIGEST' },
    { name: 'ghcr.io/home-assistant/home-assistant', tag: 'HA_VERSION', digest: 'HA_DIGEST' },
    { name: 'evcc/evcc', tag: 'EVCC_VERSION', digest: 'EVCC_DIGEST' },
    { name: 'node', tag: 'NODE_TAG', digest: 'NODE_DIGEST' },
    { name: 'ghcr.io/open-webui/open-webui', tag: 'OPEN_WEBUI_VERSION', digest: 'OPEN_WEBUI_DIGEST' },
];

function registry(name) {
    if (name.startsWith('ghcr.io/')) {
        const repo = name.slice('ghcr.io/'.length);
        return { base: `https://ghcr.io/v2/${repo}`, token: `https://ghcr.io/token?service=ghcr.io&scope=repository:${repo}:pull` };
    }
    const repo = name.includes('/') ? name : `library/${name}`;
    return { base: `https://registry-1.docker.io/v2/${repo}`, token: `https://auth.docker.io/token?service=registry.docker.io&scope=repository:${repo}:pull` };
}

async function index(name, tag) {
    const r = registry(name);
    const t = await fetch(r.token, { signal: AbortSignal.timeout(30000) }).then((x) => x.json());
    const m = await fetch(`${r.base}/manifests/${tag}`, {
        headers: { Accept: ACCEPT, Authorization: `Bearer ${t.token ?? t.access_token}` }, signal: AbortSignal.timeout(30000),
    });
    if (m.status !== 200) throw new Error(`${name}:${tag}: HTTP ${m.status}`);
    const digest = m.headers.get('docker-content-digest');
    const j = await m.json();
    const plattformen = (j.manifests ?? [])
        // arm64 heißt in manchen Indizes linux/arm64/v8; das ist dieselbe Plattform
        .map((x) => `${x.platform?.os}/${x.platform?.architecture}${x.platform?.variant && x.platform.variant !== 'v8' ? `/${x.platform.variant}` : ''}`)
        .filter((p) => !p.startsWith('unknown'));
    return { digest, plattformen };
}

const text = readFileSync(DATEI, 'utf8');
const werte = Object.fromEntries([...text.matchAll(/^([A-Z0-9_]+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
let neu = text;
let fehler = 0;
for (const img of IMAGES) {
    const tag = werte[img.tag];
    if (!tag) { console.log(`✗ ${img.tag} fehlt in versions.env`); fehler++; continue; }
    try {
        const { digest, plattformen } = await index(img.name, tag);
        const fehlt = PLATTFORMEN.filter((p) => !plattformen.includes(p));
        const gleich = werte[img.digest] === digest;
        console.log(`${gleich && fehlt.length === 0 ? '✓' : '✗'} ${img.name}:${tag} ${digest} (${plattformen.join(', ')})`
            + `${fehlt.length ? `, fehlt: ${fehlt.join(', ')}` : ''}${gleich ? '' : `, versions.env: ${werte[img.digest] || 'leer'}`}`);
        if (fehlt.length) fehler++;
        if (!gleich) {
            if (PRUEFEN) fehler++;
            else neu = neu.replace(new RegExp(`^${img.digest}=.*$`, 'm'), `${img.digest}=${digest}`);
        }
    } catch (e) {
        console.log(`✗ ${img.name}:${tag}: ${e.message}`);
        fehler++;
    }
}
if (!PRUEFEN && neu !== text) { writeFileSync(DATEI, neu); console.log('versions.env angepasst'); }
process.exit(fehler ? 1 : 0);
