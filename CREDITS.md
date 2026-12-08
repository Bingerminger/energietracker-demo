# Credits and third-party notices · Danksagungen und Hinweise zu Drittanbietern

**English** · [Deutsch](#deutsch)

The demo house itself (script, compose file, setup container, tests, documentation) is written for this project
and licensed under the [GNU AGPL v3.0 or later](LICENSE), like Energietracker.

## Part of this repository

| Component | Licence | Where |
|---|---|---|
| [evcc](https://github.com/evcc-io/evcc) demo configuration (`cmd/demo.yaml` of evcc 0.319.0) | MIT, Copyright evcc.io | `einrichter/evcc/evcc.yaml` follows it (one charge point, names of the household, PV with a daily curve); licence text in [`einrichter/evcc/LICENSE.evcc`](einrichter/evcc/LICENSE.evcc) |
| table `sessions` of evcc 0.319.0 | MIT, Copyright evcc.io | `einrichter/evcc/sessions.sql`, word for word as evcc creates it, so that the charging sessions of the household can be stored before the first start |

## Used as images, not part of this repository

`./demohaus up` pulls these images by tag and digest ([`versions.env`](versions.env)) and runs them unchanged.
Nothing of them is copied into this repository.

| Image | Licence |
|---|---|
| [Energietracker](https://github.com/Bingerminger/energietracker) (`ghcr.io/bingerminger/energietracker`) | AGPL-3.0-or-later; its own third-party notices in its [CREDITS.md](https://github.com/Bingerminger/energietracker/blob/main/CREDITS.md) |
| [Home Assistant](https://www.home-assistant.io/) (`ghcr.io/home-assistant/home-assistant`), container edition | Apache-2.0 |
| [evcc](https://evcc.io/) (`evcc/evcc`) | MIT |
| [Node.js](https://nodejs.org/) (`node`, Alpine), base of the setup container and the gate | MIT |
| [Open WebUI](https://github.com/open-webui/open-webui) (`ghcr.io/open-webui/open-webui`), only with `--ki` | Open WebUI License (BSD-3-Clause with a branding clause) |

The integration [Energietracker for Home Assistant](https://github.com/Bingerminger/energietracker-integration)
(AGPL-3.0-or-later) comes as its release ZIP with a checksum, its dashboard templates from a fixed commit with a
checksum.

## Data

- **The demo household** (readings, contracts, statistics, charging sessions) comes from the sample data of
  Energietracker (`demo-data/demohaus/`, `tools/demohaus.mjs`), invented for demonstration.
- **Weather:** Energietracker fetches the daily temperatures for the place of the house from
  **[Open-Meteo](https://open-meteo.com/)**, licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the app names the source.
- **Electricity prices:** the sample data include day-ahead wholesale prices, source **Bundesnetzagentur |
  SMARD.de**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as noted in the
  [CREDITS.md](https://github.com/Bingerminger/energietracker/blob/main/CREDITS.md) of Energietracker.

Product names belong to their owners; this project is not affiliated with Home Assistant, evcc or Open WebUI.

---

## Deutsch

Das Demohaus selbst (Skript, Compose-Datei, Einrichter, Tests, Doku) ist für dieses Projekt geschrieben und steht
unter der [GNU AGPL v3.0 oder neuer](LICENSE), wie der Energietracker.

### Teil dieses Repositorys

| Bestandteil | Lizenz | Wo |
|---|---|---|
| Demo-Konfiguration von [evcc](https://github.com/evcc-io/evcc) (`cmd/demo.yaml` von evcc 0.319.0) | MIT, Copyright evcc.io | `einrichter/evcc/evcc.yaml` folgt ihr (ein Ladepunkt, Namen des Haushalts, PV mit Tagesgang); Lizenztext in [`einrichter/evcc/LICENSE.evcc`](einrichter/evcc/LICENSE.evcc) |
| Tabelle `sessions` von evcc 0.319.0 | MIT, Copyright evcc.io | `einrichter/evcc/sessions.sql`, wortgleich wie evcc sie anlegt, damit die Ladevorgänge des Haushalts vor dem ersten Start in der Datenbank stehen |

### Als Image genutzt, nicht Teil dieses Repositorys

`./demohaus up` zieht diese Images mit Tag und Digest ([`versions.env`](versions.env)) und betreibt sie unverändert.
Nichts davon wird in dieses Repository kopiert.

| Image | Lizenz |
|---|---|
| [Energietracker](https://github.com/Bingerminger/energietracker) (`ghcr.io/bingerminger/energietracker`) | AGPL-3.0-or-later; seine eigenen Hinweise in seiner [CREDITS.md](https://github.com/Bingerminger/energietracker/blob/main/CREDITS.md) |
| [Home Assistant](https://www.home-assistant.io/) (`ghcr.io/home-assistant/home-assistant`), Container-Fassung | Apache-2.0 |
| [evcc](https://evcc.io/) (`evcc/evcc`) | MIT |
| [Node.js](https://nodejs.org/) (`node`, Alpine), Grundlage von Einrichter und Pforte | MIT |
| [Open WebUI](https://github.com/open-webui/open-webui) (`ghcr.io/open-webui/open-webui`), nur mit `--ki` | Open WebUI License (BSD-3-Clause mit einer Klausel zum Markenauftritt) |

Die Integration [Energietracker für Home Assistant](https://github.com/Bingerminger/energietracker-integration)
(AGPL-3.0-or-later) kommt als Release-ZIP mit Prüfsumme, ihre Dashboard-Vorlagen von einem festen Commit mit
Prüfsumme.

### Daten

- **Der Demohaushalt** (Zählerstände, Verträge, Statistik, Ladevorgänge) stammt aus den Beispieldaten des
  Energietrackers (`demo-data/demohaus/`, `tools/demohaus.mjs`), für die Vorführung erfunden.
- **Wetter:** Der Energietracker holt die Tagestemperaturen für den Ort des Hauses von
  **[Open-Meteo](https://open-meteo.com/)**, Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); die
  App nennt die Quelle.
- **Strompreise:** Die Beispieldaten enthalten Börsenpreise (Day-Ahead), Quelle **Bundesnetzagentur | SMARD.de**,
  Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), wie in der
  [CREDITS.md](https://github.com/Bingerminger/energietracker/blob/main/CREDITS.md) des Energietrackers vermerkt.

Produktnamen gehören ihren Inhabern; dieses Projekt steht in keiner Verbindung zu Home Assistant, evcc oder Open
WebUI.
