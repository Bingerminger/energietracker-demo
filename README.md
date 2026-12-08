# Demohaus – Energietracker im Zusammenspiel

**Ein Befehl, ein fertig eingerichtetes Haus:** Home Assistant mit der Integration „Energietracker“, der
Energietracker selbst und evcc, alle mit **demselben Demohaushalt** (Wärmepumpe, PV mit Speicher, Wallbox mit E-Auto,
Haushaltsstrom, Wasser) und **stimmigen Zahlen** in jedem Teil. Ohne eigene Daten, ohne Verbindung zu deinem Home
Assistant, nur mit Docker.

> Kurzfassung in Arbeit; die ausführliche Anleitung (Deutsch und Englisch) folgt.

## Starten

```bash
./demohaus up            # aufbauen, einrichten, prüfen, Zugänge ausgeben (beim ersten Mal einige Minuten)
./demohaus check         # stimmen App, Sensoren, evcc und Statistik überein?
./demohaus zugang        # Adressen, Benutzer, Passwörter
./demohaus down          # anhalten, Daten bleiben
./demohaus down --alles  # alles entfernen: Container, Daten, Netz, Zugänge
```

Optionen für `up`: `--sprache en` (Haushalt und Oberflächen auf Englisch), `--ki` (Open WebUI am Ollama deines
Rechners, mit dem Werkzeug „energietracker“), `--lan` (im Heimnetz erreichbar, mit Warnung).

### Für Bilder und Filme

`./demohaus up --film` (oder `DEMOHAUS_FILM=1 ./demohaus up`): **evcc zeigt einen klaren Mittag**, unabhängig von
der Uhrzeit deines Rechners. Die PV liefert rund 6 kW, das E-Auto lädt mit Sonne. Ohne den Schalter folgt die Sonne
in evcc der Uhrzeit (nachts lädt das Auto nicht); ein `./demohaus up` ohne `--film` schaltet zurück.

**Voraussetzungen:** Docker mit Compose v2 auf Linux (x86_64 oder arm64, auch Raspberry Pi OS 64 bit) oder macOS
(Docker Desktop, OrbStack), rund 1 GB Arbeitsspeicher für die Container und 5 GB Platz für die Images.

## Was drin ist

| Dienst | Adresse (Standard) | Was du siehst |
|---|---|---|
| Home Assistant | http://127.0.0.1:18123 | Startseite „Demohaus“ aus der Vorlage der Integration, **Energietracker in der Seitenleiste**, Energie-Dashboard mit drei Jahren Statistik und Kosten |
| Energietracker | http://127.0.0.1:18080 | der Demohaushalt mit Verträgen, Abschlägen, Prognose nach dem Wetter |
| evcc | http://127.0.0.1:17070 | Ladepunkt „Garage“ mit dem „Dienstwagen“, alle Ladevorgänge des Haushalts |
| Open WebUI (`--ki`) | http://127.0.0.1:13000 | Fragen an den Energietracker über die KI-Schnittstelle |

## Sicher gebaut

- **Ports nur auf 127.0.0.1**, ins Heimnetz nur mit `--lan` (dann auch der Energietracker mit Passwort).
- **Zugänge bei jedem neuen Aufbau zufällig**, nur in `.env` (Rechte 600).
- **Feste Versionen mit Digest** (`versions.env`), Integration als Release-ZIP mit Prüfsumme, Daten mit Prüfsummen
  (`einrichter/daten.sha256`).
- **Home Assistant und evcc ohne Weg nach außen** (internes Docker-Netz), Analytics aus. Nach außen gehen nur der
  Abruf der Images, die Downloads von GitHub (Daten, Integration) und das Wetter des Energietrackers (Open-Meteo).

## Wie es gebaut ist

`compose.yml` mit den Diensten, `einrichter/` (Node ohne Pakete) richtet alles über die Schnittstellen ein, wie es
ein Mensch in den Oberflächen täte. Die Daten des Demohaushalts entstehen im
[Energietracker](https://github.com/Bingerminger/energietracker) (`demo-data/demohaus/`, `tools/demohaus.mjs`) und
werden beim Start auf heute ausgerichtet. Die Werkzeuge für ein neues Release liegen in `werkzeug/`.

---

**English in brief:** `./demohaus up` starts Home Assistant with the Energietracker integration, the Energietracker
app and evcc, all set up with one demo household and matching numbers; `./demohaus check` verifies them,
`./demohaus down --alles` removes everything. Docker with Compose v2 on Linux (x86_64/arm64) or macOS is all you need.

Lizenz: AGPL-3.0-or-later wie der Energietracker. evcc-Konfiguration nach `cmd/demo.yaml` von evcc (MIT).
