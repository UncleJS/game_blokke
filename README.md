# Blokke

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Podman](https://img.shields.io/badge/Podman-892CA0?logo=podman&logoColor=white)](https://podman.io/)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![GitHub](https://img.shields.io/badge/GitHub-UncleJS%2Fgame__blokke-181717?logo=github)](https://github.com/UncleJS/game_blokke)

Browser block-stacking game with keyboard and Xbox controller support, plus SQLite-backed high scores.

## Table of Contents

- [Controls](#controls)
- [Run with Podman](#run-with-podman)
  - [Port](#port)
  - [Parallel instances](#parallel-instances)
- [Scripts](#scripts)
- [License](#license)

## Controls

| Action | Keyboard | Xbox controller |
|--------|----------|-----------------|
| Move left / right | Left / Right arrows | LB / RB |
| Rotate CCW / CW | `A` / `D` | LT / RT |
| Hard drop | Down arrow | A button |
| Pause | `P` | Start |
| Play again (game over) | `Enter` / `R` | X button / Start |
| Quit / title | `Esc` → Return, Exit, or Cancel | — |

`A` and `D` still type normally while the name field is focused. Enter a player name (1–12 letters, numbers, or spaces) before starting. Scores are stored in SQLite.

[↑ Back to TOC](#table-of-contents)

## Run with Podman

Blokke runs as a rootless Podman pod managed by Quadlet. The units live in `quadlet/`:

| Unit | What it is |
|------|------------|
| `blokke.pod` | Pod `blokke`; publishes the app on `127.0.0.1:10230` |
| `blokke.container` | Container `blokke-app` (FastAPI/uvicorn on container port 8080), image `localhost/blokke:latest` built from the `Containerfile` |
| `blokke-data.volume` | Named volume `blokke-data` mounted at `/data`; high scores live in `/data/scores.db` |

```bash
scripts/install.sh   # build the image, install the units, daemon-reload
scripts/start.sh     # start the pod and print the URL
```

Open [http://127.0.0.1:10230](http://127.0.0.1:10230). High scores persist in the `blokke-data` volume across restarts and rebuilds.

```mermaid
flowchart LR
  Browser -->|127.0.0.1:10230| Pod
  subgraph Pod[pod blokke]
    App[blokke-app<br/>uvicorn :8080]
  end
  App --> Vol[(volume blokke-data<br/>/data/scores.db)]
```

[↑ Back to TOC](#table-of-contents)

### Port

The registered port range is **10230-10239** (`PORT_RANGE` in `scripts/common.sh`). The main instance uses the base port **10230**, bound to `127.0.0.1` only. The container port is always 8080.

[↑ Back to TOC](#table-of-contents)

### Parallel instances

Every script takes `JOB=<slug>` and `PORT_OFFSET=<n>`. `JOB` suffixes every name (pod, container, image, volume, units) with `-<slug>`; `PORT_OFFSET` is added to the published port. Job instances do not start at login.

```bash
JOB=demo PORT_OFFSET=1000 scripts/install.sh
JOB=demo PORT_OFFSET=1000 scripts/start.sh                 # http://127.0.0.1:11230
JOB=demo PORT_OFFSET=1000 scripts/uninstall.sh --purge --remove-quadlets
```

[↑ Back to TOC](#table-of-contents)

## Scripts

All scripts are in `scripts/`, work from any directory, only call `podman` and `systemctl --user`, and support `-h`/`--help`. Shared names and ports are in `scripts/common.sh`.

| Script | Does |
|--------|------|
| `install.sh` | Check rootless Podman and the systemd user session, build the image, copy `quadlet/*` to `~/.config/containers/systemd/`, run `daemon-reload` |
| `build.sh` | Build or rebuild the `localhost/blokke` image from the `Containerfile` |
| `start.sh` | `systemctl --user start` the app, wait until it answers, print the URL |
| `stop.sh` | `systemctl --user stop` the app and the pod |
| `restart.sh` | Run `stop.sh`, then `start.sh` |
| `uninstall.sh` | Stop the services and remove the container, pod, built image and the pulled base image (unless something else uses it); keeps the volume and the units |

`uninstall.sh` flags (they can be combined):

- `--purge`: also delete the `blokke-data` volume (all high scores).
- `--remove-quadlets`: also delete the installed units and run `daemon-reload`.

`scripts/uninstall.sh --purge --remove-quadlets` leaves nothing of Blokke behind. It ends with a leftover check and exits non-zero if anything remains.

[↑ Back to TOC](#table-of-contents)

## License

This project is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). See [LICENSE](LICENSE).

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
