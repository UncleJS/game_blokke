#!/usr/bin/env bash
# scripts/restart.sh: stop, then start the Blokke pod.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

case "${1:-}" in
  -h|--help)
    echo "Usage: [JOB=<slug>] [PORT_OFFSET=<n>] scripts/restart.sh"
    echo ""
    echo "Run scripts/stop.sh, then scripts/start.sh."
    echo ""
    echo "  -h, --help  show this help"
    exit 0 ;;
  "") ;;
  *) echo "Unknown argument: $1" >&2; exit 2 ;;
esac

"${DIR}/stop.sh"
"${DIR}/start.sh"
