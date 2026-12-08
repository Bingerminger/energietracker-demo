<p align="center"><img src="https://raw.githubusercontent.com/Bingerminger/energietracker/main/docs/assets/promo/logo.svg" alt="Energietracker" width="88"></p>
<h1 align="center">Energietracker-Demohaus</h1>
<p align="center"><a href="README.md">English</a> · <b>Deutsch</b></p>

<p align="center"><b>Ein Befehl, ein fertig eingerichtetes Haus: der Energietracker im Zusammenspiel mit Home Assistant und evcc.</b><br>
Ein Demohaushalt, dieselben Zahlen in jedem Teil, auf deinem eigenen Rechner. Ohne eigene Daten, ohne Verbindung zu
deinem Home Assistant, nur mit Docker.</p>

```bash
git clone https://github.com/Bingerminger/energietracker-demo.git
cd energietracker-demo
./demohaus up --sprache de
```

**Dann Home Assistant öffnen** unter <http://127.0.0.1:18123>, mit Benutzer und Passwort, die `up` am Ende ausgibt.
Der erste Start dauert wegen des Downloads einige Minuten, jeder weitere rund eine Minute. Ohne `--sprache` nimmt das
Demohaus die Sprache deines Systems (Deutsch bei `LANG=de*`).

## Warum es das Demohaus gibt

**Der Energietracker zeigt seine Stärken im Zusammenspiel:** Home Assistant misst, der Energietracker rechnet ab, die
Integration bringt Saldo und Fristen zurück nach Home Assistant, evcc lädt das Auto. Jeder Teil hat seine eigene
Doku; das Demohaus zeigt sie als **einen Haushalt, durch den du klicken kannst**.

- **Vor der Installation:** sehen, wie die Teile zusammenspielen, an einem Haushalt mit drei Jahren Vorgeschichte.
- **Vor jedem Release:** dasselbe Haus ist die letzte Abnahme des Maintainers, gebaut mit den Versionen dieses
  Release.
- **Für die Projektseite:** Bilder und Film entstehen in diesem Haus.

## Energietracker im Zusammenspiel

| Teil | Rolle im Haus | Was du dort siehst |
|---|---|---|
| **Home Assistant** | misst | Startseite „Demohaus“ mit Saldo, Zu tun und Prognose; **Energietracker in der Seitenleiste**; Energie-Dashboard mit drei Jahren Statistik und Kosten |
| **Integration „Energietracker“** | bringt den Energietracker nach Home Assistant | Sensoren für Saldo, Verbrauch, Prognose und Zu tun; die Startseite kommt aus ihrer [Dashboard-Vorlage](https://github.com/Bingerminger/energietracker-integration#dashboard-in-einer-minute) |
| **Energietracker** | rechnet ab | Verträge, Abschläge, Saldo je Vertrag, Prognose nach dem Wetter, Fristen und Briefe |
| **evcc** | lädt das Auto | Ladepunkt „Garage“ mit dem Dienstwagen, alle Ladevorgänge des Haushalts |
| **Open WebUI** (`--ki`) | deine KI fragt nach | Fragen an den Energietracker über seine KI-Schnittstelle (MCP), am Ollama deines Rechners |

**Ein Haushalt, überall dieselben Zahlen.** Der Haushalt: Wärmepumpe, PV mit 9,8 kWp und Speicher, Wallbox mit
E-Auto, Haushaltsstrom, Wasser. Er stammt aus den Beispieldaten des Energietrackers und wird auf den Tag des Aufbaus
ausgerichtet. `./demohaus check` belegt, dass die Teile übereinstimmen:

| Verglichen | mit |
|---|---|
| Saldo je Vertrag im Energietracker | Saldo-Sensor der Integration |
| Monatsmengen je Zähler im Energietracker | Langzeitstatistik in Home Assistant |
| Ladevorgänge je Monat in evcc | Wallbox im Energietracker |

## Was du durchspielen kannst

| Frage | Wo | Was du siehst |
|---|---|---|
| **Bekomme ich Geld zurück?** | Startseite in Home Assistant, dann der Energietracker | Saldo je Vertrag bis heute und erwartet bei der Abrechnung |
| **Lädt das Auto mit Sonne?** | evcc, dann die Wallbox im Energietracker | Ladevorgänge mit ihrem Sonnenanteil; im Energietracker die Wallbox mit Kosten |
| **Was braucht die Wärmepumpe im Winter?** | Energietracker | Verbrauch nach dem Wetter, Effizienz |
| **Was bringen PV und Speicher?** | Energie-Dashboard in Home Assistant | Einspeisung und Eigenverbrauch über drei Jahre, mit Kosten |
| **Wann kann ich kündigen, lohnt ein Wechsel?** | Zu tun auf der Startseite, Verträge im Energietracker | letzter Tag für die Kündigung, Erinnerung, Brief |
| **Kann meine KI das beantworten?** (`--ki`) | Open WebUI | die KI schlägt die Zahlen im Energietracker nach, statt zu raten |

Wie der Energietracker jede dieser Fragen beantwortet, steht in seinen
[Anwendungsfällen](https://github.com/Bingerminger/energietracker/blob/main/docs/anleitungen/anwendungsfaelle.md).

## Voraussetzungen

| | |
|---|---|
| **System** | Linux auf x86_64 oder arm64 (auch Raspberry Pi OS 64 bit) oder macOS mit Apple-Chip (Docker Desktop oder OrbStack) |
| **Docker** | mit Compose v2 (`docker compose`); sonst nichts auf dem Rechner |
| **Arbeitsspeicher für Docker** | mindestens 2 GB (das Haus braucht rund 0,6 GB, beim Einrichten 0,8 GB); mit `--ki` rund 1,3 GB mehr |
| **Platz** | rund 5 GB für die Images (Download rund 0,8 GB); mit `--ki` rund 1,4 GB mehr Download |
| **Netz** | Images aus den Registries, Daten und Integration von GitHub, Wetter von Open-Meteo |

## Befehle

| Befehl | Was er tut |
|---|---|
| `./demohaus up` | aufbauen, einrichten wie ein Nutzer, prüfen, Zugänge ausgeben; ein zweites `up` richtet nichts doppelt ein |
| `./demohaus check` | stimmen App, Sensoren, evcc und Statistik überein? |
| `./demohaus status` | laufende Dienste und Adressen |
| `./demohaus zugang` | Adressen, Benutzer und Passwörter noch einmal |
| `./demohaus down` | anhalten; die Daten bleiben, `up` startet wieder |
| `./demohaus down --alles` | alles entfernen: Container, Daten, Netze, Zugänge |

| Option für `up` | |
|---|---|
| `--sprache de` oder `--sprache en` | Sprache des Hauses und der Meldungen; ohne die Option die Sprache deines Systems (`LANG`: Deutsch bei `de*`, sonst Englisch). Ein Haus behält seine Sprache. |
| `--ki` | Open WebUI am Ollama deines Rechners, mit dem Werkzeug „energietracker“ |
| `--lan` | im Heimnetz erreichbar (siehe [Sicherheit](#sicherheit)) |

## Zugänge

**`up` gibt jede Adresse mit ihrem Zugang aus,** `./demohaus zugang` zeigt sie noch einmal. Die Passwörter sind für
jedes neue Haus zufällig und stehen nur in `.env` neben dem Skript (Rechte 600).

| Dienst | Adresse | Zugang |
|---|---|---|
| Home Assistant | <http://127.0.0.1:18123> | Benutzer `demo`, zufälliges Passwort |
| Energietracker | <http://127.0.0.1:18080> | ohne, nur von diesem Rechner (mit `--lan`: zufälliges Passwort) |
| evcc | <http://127.0.0.1:17070> | zufälliges Administratorpasswort |
| Open WebUI (`--ki`) | <http://127.0.0.1:13000> | ohne, nur von diesem Rechner |

Andere Ports: `DEMOHAUS_PORT_HA`, `DEMOHAUS_PORT_ET`, `DEMOHAUS_PORT_EVCC`, `DEMOHAUS_PORT_KI`, etwa
`DEMOHAUS_PORT_HA=18124 ./demohaus up`.

## Sicherheit

- **Nur auf 127.0.0.1:** Andere Geräte erreichen nichts.
- **`--lan` mit Warnung:** Die Ports gehen erst ins Heimnetz, wenn alle Zugänge gesetzt sind (sonst könnte jemand im
  Netz die Ersteinrichtung von Home Assistant übernehmen), und der Energietracker bekommt ein Passwort. Nicht
  zusammen mit `--ki`.
- **Home Assistant und evcc ohne Weg nach außen:** Sie hängen in einem internen Docker-Netz; eine kleine Pforte reicht
  ihre Ports an deinen Rechner durch. Keine Telemetrie (Analytics von Home Assistant aus), Open WebUI im
  Offline-Modus. `check` belegt, dass beide den Energietracker erreichen, das Internet aber nicht.
- **Wenig geht nach außen:** die Images, die Daten des Haushalts und die Integration von GitHub (je mit Prüfsumme),
  das Wetter von Open-Meteo für den gerundeten Ort des Hauses.
- **Gehärtete Container:** keine neuen Rechte, der Energietracker mit weniger Rechten und nur lesbarem Dateisystem,
  nichts startet nach einem Neustart von Docker von selbst.
- **Keine Daten von dir:** Das Haus verbindet sich nie mit deinem Home Assistant, deinem evcc oder anderen Geräten.

## Was geprüft wird

**`up` endet mit einer Prüfung, `./demohaus check` wiederholt sie** (wenige Sekunden). Grün nur, wenn alles stimmt:

| Teil | Geprüft |
|---|---|
| **Energietracker** | die Version des Release, die Zähler des Haushalts, evcc-Adresse und Wetterabgleich eingestellt |
| **Home Assistant** | Integration geladen, ihre Sensoren gleich dem Energietracker, keine Integration, die Internet braucht, Analytics aus, Startseite aus der Vorlage in der Sprache des Hauses mit allen Platzhaltern ersetzt, Energietracker in der Seitenleiste, Energie-Dashboard ohne Befund |
| **evcc** | die Ladevorgänge des Haushalts, die Live-Anzeige; mit `--film` die Sonne |
| **Die Zahlen** | der Abgleich der drei Fassungen des Haushalts (Tabelle oben), durch `tools/demohaus.mjs` des Energietrackers, dieselbe Quelle wie die Daten |
| **Netz** | Home Assistant und evcc erreichen den Energietracker, github.com aber nicht |

## Versionen

**Das Demohaus trägt die Nummer des Energietracker-Release,** für das es gebaut ist. [`versions.env`](versions.env)
legt jeden Teil fest: Energietracker, Home Assistant, die Integration (Release-ZIP mit Prüfsumme), ihre
Dashboard-Vorlagen (Commit mit Prüfsumme), evcc, Open WebUI, den Einrichter, jedes Image mit Tag und Digest, und die
Daten des Haushalts (Commit des Energietrackers, Prüfsummen in [`einrichter/daten.sha256`](einrichter/daten.sha256)).
Mit jedem Release des Energietrackers ziehen die Versionen nach, und die CI baut das ganze Haus unter Linux (x86_64
und arm64).

## Abbauen

- **`./demohaus down`** hält das Haus an; die Daten bleiben.
- **`./demohaus down --alles`** entfernt Container, Volumes, Netze, das Image des Einrichters und `.env`. Die
  geladenen Images bleiben, weil andere Projekte sie vielleicht mitnutzen; der Befehl nennt, wie du sie auch
  entfernst.

**Das Demohaus zeigt den Tag seines Aufbaus.** Ein späteres `up` behält seine Daten; für heute
`./demohaus down --alles` und dann `./demohaus up`.

## Grenzen

- **Keine App für Home Assistant OS:** Die App braucht Home Assistant OS, das Demohaus betreibt Home Assistant als
  Container. Der Energietracker läuft daneben und steht als Webseite in der Seitenleiste. Die App selbst:
  [energietracker-ha](https://github.com/Bingerminger/energietracker-ha).
- **Erfundene Daten:** Haushalt, Verträge, Zählerstände und Ladevorgänge sind ausgedacht. Das Haus steht für das
  Wetter an einem festen Ort (Leipzig); das Wetter ist echt.
- **Home Assistant ohne Internet:** Was Internet braucht (Wetter in Home Assistant, Marketplace, Cloud), geht im
  Demohaus nicht.
- **KI nur mit deinem eigenen Ollama** auf diesem Rechner (Port 11434): Das Demohaus lädt kein Modell, Open WebUI
  läuft ohne Anmeldung und deshalb nur auf 127.0.0.1.
- **Nicht für deine eigenen Daten:** Für dein Zuhause den Energietracker dauerhaft installieren (siehe
  [Mehr](#mehr)).

## Fehlersuche

| Was du siehst | Warum, und was zu tun ist |
|---|---|
| „error getting credentials“ beim Laden der Images | die Anmeldehilfe von Docker Desktop kommt nicht an den Schlüsselbund. Docker Desktop öffnen (oder `docker login`), dann erneut `./demohaus up`. |
| „Port 18123 ist schon belegt“ | ein anderes Programm nutzt den Port. Einen anderen wählen: `DEMOHAUS_PORT_HA=18124 ./demohaus up` (ebenso `_ET`, `_EVCC`, `_KI`). |
| „Docker läuft nicht“ | Docker starten; unter Linux den Benutzer in die Gruppe `docker` aufnehmen. |
| „Docker hat nur … MB Arbeitsspeicher“ | Docker Desktop: Einstellungen → Ressourcen, mindestens 2 GB. |
| `up` brach mittendrin ab | `./demohaus up` noch einmal macht dort weiter; `./demohaus down --alles` fängt von vorn an. |
| „Die Daten enden am Tag vor …“ | das Haus zeigt den Tag seines Aufbaus: `./demohaus down --alles`, dann `./demohaus up`. |
| das Haus hat die falsche Sprache | ein Haus behält seine Sprache: `./demohaus down --alles`, dann `./demohaus up --sprache de`. |
| Open WebUI zeigt keine Modelle | Ollama läuft nicht auf diesem Rechner oder hat kein Modell. |

## Für Bilder und Filme

`./demohaus up --film` (oder `DEMOHAUS_FILM=1 ./demohaus up`): **evcc zeigt einen klaren Mittag**, unabhängig von
der Uhrzeit deines Rechners. Die PV liefert rund 6 kW, das E-Auto lädt mit Sonne. Ohne den Schalter folgt die Sonne
in evcc der Uhrzeit (nachts lädt das Auto nicht); ein `up` ohne `--film` schaltet zurück.

## Entwicklung

- **Tests:** `node --test test/*.test.mjs` und `shellcheck demohaus werkzeug/*.sh`; der
  [Workflow](.github/workflows/demohaus.yml) führt sie aus und baut das Haus auf Deutsch (x86_64) und Englisch (arm64).
- **Lokale Quellen statt GitHub:** `DEMOHAUS_QUELLE=<Checkout von energietracker>` für die Daten,
  `DEMOHAUS_QUELLE_INTEGRATION=<Checkout von energietracker-integration>` für die Dashboard-Vorlagen.
- **Alle Meldungen** von Skript und Einrichter stehen in [`einrichter/texte/`](einrichter/texte/), deutsch und
  englisch.
- **Neues Release:** `node werkzeug/digests.mjs` (Digests aus den Registries), `werkzeug/daten-pruefsummen.sh`
  (Prüfsummen der Daten).

## Mehr

| | |
|---|---|
| **Energietracker** | [Repository](https://github.com/Bingerminger/energietracker), [Projektseite](https://bingerminger.github.io/energietracker/), [Demo im Browser](https://bingerminger.github.io/energietracker/demo/) |
| **Dauerhaft installieren** | [Installation](https://github.com/Bingerminger/energietracker/blob/main/docs/betrieb/installation.md), [Docker](https://github.com/Bingerminger/energietracker/blob/main/docs/betrieb/docker.md), [App für Home Assistant OS](https://github.com/Bingerminger/energietracker-ha) |
| **Handbuch** | [Kompendium](https://github.com/Bingerminger/energietracker/blob/main/docs/README.md), [alle Funktionen](https://github.com/Bingerminger/energietracker/blob/main/docs/einstieg/funktionen.md) |
| **Im Zusammenspiel mit** | [Home Assistant](https://github.com/Bingerminger/energietracker/blob/main/docs/anleitungen/home-assistant.md), [Integration](https://github.com/Bingerminger/energietracker-integration#deutsch), [evcc](https://github.com/Bingerminger/energietracker/blob/main/docs/anleitungen/evcc.md), [KI-Assistent](https://github.com/Bingerminger/energietracker/blob/main/docs/anleitungen/ki-assistent.md) |
| **Fragen und Ideen** | [Discussions](https://github.com/Bingerminger/energietracker/discussions); Fehler des Demohauses in den [Issues](https://github.com/Bingerminger/energietracker-demo/issues) hier |

**Ein Stern auf GitHub hilft anderen, den Energietracker zu finden:** für den
[Energietracker](https://github.com/Bingerminger/energietracker) selbst und für die
[Integration](https://github.com/Bingerminger/energietracker-integration).

## Lizenz

[GNU AGPL v3.0 oder neuer](LICENSE), wie der Energietracker. Die evcc-Konfiguration folgt der Demo-Konfiguration von
evcc (MIT); Home Assistant, evcc, Open WebUI und Node laufen als ihre eigenen Images. Einzelheiten in
[CREDITS.md](CREDITS.md).
