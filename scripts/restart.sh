#!/usr/bin/env bash
# SPDX-License-Identifier: CC-BY-NC-SA-4.0
# Copyright (C) 2026 UncleJS
# scripts/restart.sh: stop, then start the Blokke pod.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

case "${1:-}" in
  -h|--help)
    echo "Usage: [JOB=<slug>] [PORT_OFFSET=<n>] scripts/restart.sh"
    echo ""
    echo "Run scripts/stop.sh, then scripts/start.sh."
    echo ""
    echo "  -h, --help  show this help"
    exit 0 ;;
  "") ;;
  *) error "Unknown argument: $1"; exit 2 ;;
esac

check_config
require_job_offset
"${REPO_ROOT}/scripts/stop.sh"
"${REPO_ROOT}/scripts/start.sh"
