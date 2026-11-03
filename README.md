# Blokke

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Podman](https://img.shields.io/badge/Podman-892CA0?logo=podman&logoColor=white)](https://podman.io/)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![GitHub](https://img.shields.io/badge/GitHub-UncleJS%2Fgame__blokke-181717?logo=github)](https://github.com/UncleJS/game_blokke)

Browser block-stacking game with keyboard and Xbox controller support, plus SQLite-backed high scores.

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

## Run with Podman

```bash
podman build -t blokke .
mkdir -p data
podman run --rm -p 8080:8080 -v ./data:/data:Z blokke
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080).

High scores persist in `./data/scores.db`.

## License

This project is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). See [LICENSE](LICENSE).
