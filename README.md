<p align="center"><img src="https://raw.githubusercontent.com/Bingerminger/energietracker/main/docs/assets/promo/logo.svg" alt="Energietracker" width="88"></p>
<h1 align="center">Energietracker demo house</h1>
<p align="center"><b>English</b> · <a href="README.de.md">Deutsch</a></p>

<p align="center"><b>One command, one house set up and ready: Energietracker, all together with Home Assistant and evcc.</b><br>
One demo household, the same figures in every part, on your own computer. No data of yours, no connection to your
Home Assistant, only Docker.</p>

```bash
git clone https://github.com/Bingerminger/energietracker-demo.git
cd energietracker-demo
./demohaus up
```

**Then open Home Assistant** at <http://127.0.0.1:18123> with the user and password that `up` prints at the end.
The first start takes a few minutes for the download, later ones about a minute.

## Why the demo house exists

**Energietracker is at its best together with other tools:** Home Assistant measures, Energietracker settles the
bill, the integration brings balance and deadlines back into Home Assistant, evcc charges the car. Each part has its
own documentation; the demo house shows them as **one household that you can click through**.

- **Before you install:** see how the parts play together with a household that looks lived in, with three years of
  history.
- **Before every release:** the same house is the last acceptance test of the maintainer, built with the versions of
  that release.
- **For the project page:** pictures and the film come from this house.

## Energietracker, all together

| Part | Role in the house | What you see there |
|---|---|---|
| **Home Assistant** | measures | start page "Demo house" with balance, to do and forecast; **Energietracker in the sidebar**; energy dashboard with three years of statistics and costs |
| **Integration "Energietracker"** | brings Energietracker into Home Assistant | sensors for balance, consumption, forecast and to do; the start page comes from its [dashboard template](https://github.com/Bingerminger/energietracker-integration#dashboard-in-one-minute) |
| **Energietracker** | settles the bill | contracts, advance payments, balance per contract, forecast by the weather, deadlines and letters |
| **evcc** | charges the car | charge point "Garage" with the company car, every charging session of the household |
| **Open WebUI** (`--ki`) | your AI asks | questions to Energietracker through its AI interface (MCP), on the Ollama of your computer |

**One household, the same figures everywhere.** The household: heat pump, PV with 9.8 kWp and a battery, wallbox with
an electric car, household electricity, water. It comes from the sample data of Energietracker and is aligned to the
day you build the house. `./demohaus check` proves that the parts agree:

| Compared | with |
|---|---|
| balance per contract in Energietracker | the balance sensor of the integration |
| monthly amounts per meter in Energietracker | the long-term statistics in Home Assistant |
| charging sessions per month in evcc | the wallbox in Energietracker |

## What you can play through

| Question | Where | What you see |
|---|---|---|
| **Will I get money back?** | start page in Home Assistant, then Energietracker | balance per contract up to today and expected at the bill |
| **Does the car charge with sunshine?** | evcc, then the wallbox in Energietracker | charging sessions with their solar share; in Energietracker the wallbox with its costs |
| **What does the heat pump use in winter?** | Energietracker | consumption by the weather, efficiency |
| **What do PV and battery bring?** | energy dashboard in Home Assistant | feed-in and self-consumption over three years, with costs |
| **When can I cancel, is switching worth it?** | to do on the start page, contracts in Energietracker | last day to cancel, reminder, letter |
| **Can my AI answer that?** (`--ki`) | Open WebUI | the AI looks the figures up in Energietracker instead of guessing |

How Energietracker answers each of these is in its
[use cases](https://github.com/Bingerminger/energietracker/blob/main/docs/en/anleitungen/anwendungsfaelle.md).

## Requirements

| | |
|---|---|
| **System** | Linux on x86_64 or arm64 (also Raspberry Pi OS 64 bit) or macOS with Apple chip (Docker Desktop or OrbStack) |
| **Docker** | with Compose v2 (`docker compose`); nothing else on the computer |
| **Memory for Docker** | at least 2 GB (the house uses about 0.6 GB, 0.8 GB while setting up); with `--ki` about 1.3 GB more |
| **Disk** | about 5 GB for the images (download about 0.8 GB); with `--ki` about 1.4 GB more download |
| **Network** | images from the registries, data and integration from GitHub, weather from Open-Meteo |

## Commands

| Command | What it does |
|---|---|
| `./demohaus up` | build, set up like a user would, check, show the logins; a second `up` sets up nothing twice |
| `./demohaus check` | do app, sensors, evcc and statistics agree? |
| `./demohaus status` | running services and addresses |
| `./demohaus zugang` | addresses, users and passwords again |
| `./demohaus down` | stop; the data stays, `up` starts again |
| `./demohaus down --alles` | remove everything: containers, data, networks, logins |

| Option for `up` | |
|---|---|
| `--sprache de` or `--sprache en` | language of the house and of the messages; without it the language of your system (`LANG`: German for `de*`, English otherwise). A house keeps its language. |
| `--ki` | Open WebUI on the Ollama of your computer, with the tool "energietracker" |
| `--lan` | reachable from your home network (see [Security](#security)) |

## Logins

**`up` prints every address with its login,** `./demohaus zugang` shows them again. The passwords are random for each
new house and stay only in `.env` next to the script (permissions 600).

| Service | Address | Login |
|---|---|---|
| Home Assistant | <http://127.0.0.1:18123> | user `demo`, random password |
| Energietracker | <http://127.0.0.1:18080> | none, only from this computer (with `--lan`: random password) |
| evcc | <http://127.0.0.1:17070> | random admin password |
| Open WebUI (`--ki`) | <http://127.0.0.1:13000> | none, only from this computer |

Other ports: `DEMOHAUS_PORT_HA`, `DEMOHAUS_PORT_ET`, `DEMOHAUS_PORT_EVCC`, `DEMOHAUS_PORT_KI`, for example
`DEMOHAUS_PORT_HA=18124 ./demohaus up`.

## Security

- **Only on 127.0.0.1:** nothing is reachable from other devices.
- **`--lan` with a warning:** the ports open to your home network only after every login is set (otherwise someone
  in the network could take over the onboarding of Home Assistant), and Energietracker gets a password. Not together
  with `--ki`.
- **Home Assistant and evcc without a way out:** they sit in an internal Docker network; a small gate forwards their
  ports to your computer. No telemetry (analytics of Home Assistant off), Open WebUI in offline mode. `check` proves
  that both reach Energietracker but not the internet.
- **Little goes out:** the images, the data of the household and the integration from GitHub (each with a checksum),
  the weather from Open-Meteo for the rounded place of the house.
- **Hardened containers:** no new privileges, Energietracker with reduced capabilities and a read-only file system,
  nothing restarts by itself after a restart of Docker.
- **No data of yours:** the house never connects to your Home Assistant, your evcc or other devices.

## What is checked

**`up` ends with a check, `./demohaus check` repeats it** (a few seconds). Green only if all of it holds:

| Part | Checked |
|---|---|
| **Energietracker** | the version of the release, the meters of the household, evcc address and weather sync set |
| **Home Assistant** | integration loaded, its sensors equal Energietracker, no integration that needs the internet, analytics off, start page from the template in the language of the house with every placeholder replaced, Energietracker in the sidebar, energy dashboard without findings |
| **evcc** | the charging sessions of the household, the live view; with `--film` the sunshine |
| **The figures** | the comparison of the three versions of the household (table above), run by `tools/demohaus.mjs` of Energietracker, the same source as the data |
| **Network** | Home Assistant and evcc reach Energietracker but not github.com |

## Versions

**The demo house carries the number of the Energietracker release** it was built for. [`versions.env`](versions.env)
pins every part: Energietracker, Home Assistant, the integration (release ZIP with checksum), its dashboard templates
(commit with checksum), evcc, Open WebUI, the setup container, each image by tag and digest, and the data of the
household (commit of Energietracker with checksums in [`einrichter/daten.sha256`](einrichter/daten.sha256)). With
every release of Energietracker the versions move up, and the CI builds the whole house on Linux (x86_64 and arm64).

## Tearing down

- **`./demohaus down`** stops the house; the data stays.
- **`./demohaus down --alles`** removes containers, volumes, networks, the setup image and `.env`. The downloaded
  images stay, because other projects may share them; the command prints how to remove them too.

**The house shows the day it was built.** A later `up` keeps its data; for today run `./demohaus down --alles` and
then `./demohaus up`.

## Limits

- **No app for Home Assistant OS:** that app needs Home Assistant OS, the demo house runs Home Assistant as a
  container. Energietracker runs next to it and appears in the sidebar as a web page. The app itself:
  [energietracker-ha](https://github.com/Bingerminger/energietracker-ha).
- **Invented data:** household, contracts, readings and charging sessions are made up. The house sits at a fixed
  place (Leipzig) for the weather, which is real.
- **Home Assistant offline:** functions that need the internet (weather in Home Assistant, Marketplace, cloud) do not
  work in the demo house.
- **AI only with your own Ollama** on this computer (port 11434): the demo house downloads no model, Open WebUI runs
  without a login and therefore only on 127.0.0.1.
- **Not for your own data:** for your home install Energietracker for good (see [More](#more)).

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| "error getting credentials" while loading the images | the login helper of Docker Desktop cannot read the keychain. Open Docker Desktop (or `docker login`), then `./demohaus up` again. |
| "Port 18123 is already in use" | another program uses the port. Choose another one: `DEMOHAUS_PORT_HA=18124 ./demohaus up` (likewise `_ET`, `_EVCC`, `_KI`). |
| "Docker is not running" | start Docker; on Linux add your user to the group `docker`. |
| "Docker has only … MB of memory" | Docker Desktop: Settings → Resources, at least 2 GB. |
| `up` stopped half way | `./demohaus up` again continues where it stopped; `./demohaus down --alles` starts from scratch. |
| "The data end on the day before …" | the house shows the day it was built: `./demohaus down --alles`, then `./demohaus up`. |
| the house is in the wrong language | a house keeps its language: `./demohaus down --alles`, then `./demohaus up --sprache en`. |
| Open WebUI shows no models | Ollama is not running on this computer or has no model. |

## For pictures and films

`./demohaus up --film` (or `DEMOHAUS_FILM=1 ./demohaus up`): **evcc shows a clear noon** whatever the time on your
computer. The PV delivers about 6 kW and the car charges with sunshine. Without the switch the sun in evcc follows
the clock (no charging at night); an `up` without `--film` switches back.

## Development

- **Tests:** `node --test test/*.test.mjs` and `shellcheck demohaus werkzeug/*.sh`; the
  [workflow](.github/workflows/demohaus.yml) runs them and builds the house in German (x86_64) and English (arm64).
- **Local sources instead of GitHub:** `DEMOHAUS_QUELLE=<checkout of energietracker>` for the data,
  `DEMOHAUS_QUELLE_INTEGRATION=<checkout of energietracker-integration>` for the dashboard templates.
- **All messages** of the script and the setup container are in [`einrichter/texte/`](einrichter/texte/), German and
  English.
- **New release:** `node werkzeug/digests.mjs` (digests from the registries), `werkzeug/daten-pruefsummen.sh`
  (checksums of the data).

## More

| | |
|---|---|
| **Energietracker** | [repository](https://github.com/Bingerminger/energietracker), [project page](https://bingerminger.github.io/energietracker/), [demo in the browser](https://bingerminger.github.io/energietracker/demo/) |
| **Install for good** | [installation](https://github.com/Bingerminger/energietracker/blob/main/docs/en/betrieb/installation.md), [Docker](https://github.com/Bingerminger/energietracker/blob/main/docs/en/betrieb/docker.md), [app for Home Assistant OS](https://github.com/Bingerminger/energietracker-ha) |
| **Handbook** | [compendium](https://github.com/Bingerminger/energietracker/blob/main/docs/en/README.md), [all features](https://github.com/Bingerminger/energietracker/blob/main/docs/en/einstieg/funktionen.md) |
| **Together with** | [Home Assistant](https://github.com/Bingerminger/energietracker/blob/main/docs/en/anleitungen/home-assistant.md), [integration](https://github.com/Bingerminger/energietracker-integration), [evcc](https://github.com/Bingerminger/energietracker/blob/main/docs/en/anleitungen/evcc.md), [AI assistant](https://github.com/Bingerminger/energietracker/blob/main/docs/en/anleitungen/ki-assistent.md) |
| **Questions and ideas** | [Discussions](https://github.com/Bingerminger/energietracker/discussions); bugs of the demo house in the [issues](https://github.com/Bingerminger/energietracker-demo/issues) here |

**A star on GitHub helps others find Energietracker:** for
[Energietracker](https://github.com/Bingerminger/energietracker) itself and for the
[integration](https://github.com/Bingerminger/energietracker-integration).

## Licence

[GNU AGPL v3.0 or later](LICENSE), like Energietracker. The evcc configuration follows the demo configuration of evcc
(MIT); Home Assistant, evcc, Open WebUI and Node run as their own images. Details in [CREDITS.md](CREDITS.md).
