# Blokke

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
