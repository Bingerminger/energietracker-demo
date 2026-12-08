#!/usr/bin/env bash
# Prüfsummen der Daten des Demohaushalts neu schreiben (Werkzeug des Maintainers bei jedem Release).
#
#   werkzeug/daten-pruefsummen.sh <Checkout des App-Repos>
#
# Liest die Pfade aus einrichter/daten.sha256, rechnet die SHA-256 der Dateien im Checkout (der Stand muss
# DATEN_REF aus versions.env entsprechen, also dem Tag des Release) und schreibt die Liste neu.
set -euo pipefail
HIER=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
LISTE="$HIER/einrichter/daten.sha256"
QUELLE=${1:?Aufruf: werkzeug/daten-pruefsummen.sh <Checkout des App-Repos>}
[ -d "$QUELLE" ] || { echo "kein Ordner: $QUELLE" >&2; exit 2; }
if command -v sha256sum >/dev/null 2>&1; then summe() { sha256sum "$1" | awk '{print $1}'; }
else summe() { shasum -a 256 "$1" | awk '{print $1}'; }; fi

neu=$(mktemp)
trap 'rm -f "$neu"' EXIT
while IFS= read -r zeile || [ -n "$zeile" ]; do
    case "$zeile" in
        ''|'#'*) printf '%s\n' "$zeile" >> "$neu"; continue ;;
    esac
    pfad=${zeile#*  }
    [ -f "$QUELLE/$pfad" ] || { echo "fehlt im Checkout: $pfad" >&2; exit 1; }
    printf '%s  %s\n' "$(summe "$QUELLE/$pfad")" "$pfad" >> "$neu"
done < "$LISTE"
cp "$neu" "$LISTE"
echo "daten.sha256 neu geschrieben ($(git -C "$QUELLE" describe --tags --always 2>/dev/null || echo 'Stand unbekannt'))"
grep -v '^#' "$LISTE"
