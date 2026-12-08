// Pforte des Demohauses: reicht Verbindungen vom Rechner an Home Assistant und evcc weiter.
//
// Home Assistant und evcc hängen nur im internen Netz „haus“ (ohne Weg nach außen: keine Telemetrie, keine
// Wetterdienste, keine Versionsabfragen). Docker veröffentlicht für Container, die nur in einem internen Netz
// hängen, keine Ports; deshalb hängt diese Pforte in beiden Netzen und leitet TCP 1:1 weiter (auch Websockets).
//
//   node pforte.mjs 8123=homeassistant:8123 7070=evcc:7070
import net from 'node:net';

const regeln = process.argv.slice(2).map((s) => {
    const m = /^(\d+)=([a-z0-9.-]+):(\d+)$/.exec(s);
    if (!m) { console.error(`Pforte: Regel nicht lesbar: ${s}`); process.exit(2); }
    return { port: Number(m[1]), host: m[2], ziel: Number(m[3]) };
});
if (regeln.length === 0) { console.error('Pforte: keine Regel'); process.exit(2); }

for (const r of regeln) {
    const server = net.createServer((ein) => {
        const aus = net.connect({ host: r.host, port: r.ziel });
        const zu = () => { ein.destroy(); aus.destroy(); };
        ein.on('error', zu); aus.on('error', zu);
        ein.on('close', zu); aus.on('close', zu);
        ein.setKeepAlive(true, 30000); aus.setKeepAlive(true, 30000);
        ein.setNoDelay(true); aus.setNoDelay(true);
        ein.pipe(aus); aus.pipe(ein);
    });
    server.on('error', (e) => { console.error(`Pforte ${r.port}: ${e.message}`); process.exit(1); });
    server.listen(r.port, '0.0.0.0', () => console.log(`Pforte: ${r.port} → ${r.host}:${r.ziel}`));
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));
