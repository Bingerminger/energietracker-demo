#!/usr/bin/env bash
# Schema der Tabelle `sessions` aus evcc lesen (Werkzeug des Maintainers, wenn EVCC_VERSION steigt).
#
#   werkzeug/evcc-schema.sh            gibt das Schema aller Tabellen aus und vergleicht `sessions` mit
#                                      einrichter/evcc/sessions.sql (Exit 1 bei Abweichung)
#
# Startet evcc (Version und Digest aus versions.env) im Demo-Modus mit einer Datenbank in einem eigenen Volume,
# hält es an und liest die Datenbank mit Node (node:sqlite) im Image des Einrichters. Danach wird aufgeräumt.
set -euo pipefail
HIER=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
wert() { grep "^$1=" "$HIER/versions.env" | cut -d= -f2-; }
EVCC="evcc/evcc:$(wert EVCC_VERSION)@$(wert EVCC_DIGEST)"
NODE="node:$(wert NODE_TAG)@$(wert NODE_DIGEST)"
NAME=energietracker-demo-evcc-schema
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker volume rm "$NAME" >/dev/null 2>&1 || true
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; docker volume rm "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NAME" -v "$NAME:/data" "$EVCC" evcc --demo --database /data/evcc.db >/dev/null
sleep 15
docker stop -t 10 "$NAME" >/dev/null
schema=$(docker run --rm -i -v "$NAME:/data" -e NODE_OPTIONS=--disable-warning=ExperimentalWarning "$NODE" \
    node --input-type=module - <<'JS'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync('/data/evcc.db', { readOnly: true });
for (const r of db.prepare("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name").all()) console.log(`${r.name}\t${r.sql};`);
db.close();
JS
)
printf '%s\n' "$schema" | cut -f2
soll=$(tr -d '\n' < "$HIER/einrichter/evcc/sessions.sql")
ist=$(printf '%s\n' "$schema" | awk -F'\t' '$1 == "sessions" {print $2}')
if [ "$ist" = "$soll" ]; then
    echo "✓ sessions wie einrichter/evcc/sessions.sql"
else
    echo "✗ sessions weicht ab; einrichter/evcc/sessions.sql anpassen:" >&2
    printf '%s\n' "$ist" >&2
    exit 1
fi
