#!/usr/bin/env bash
# SPDX-License-Identifier: CC-BY-NC-SA-4.0
# Copyright (C) 2026 UncleJS
# scripts/stop.sh: stop the Blokke pod.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage() {
  cat <<USAGE
Usage: [JOB=<slug>] [PORT_OFFSET=<n>] scripts/stop.sh

Stop ${APP_SERVICE} and ${POD_SERVICE}. Data in ${DATA_VOLUME} is kept.

  -h, --help  show this help
USAGE
}
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) error "Unknown argument: $1"; usage >&2; exit 2 ;;
esac

check_config
describe_instance
systemctl --user stop "${APP_SERVICE}" "${POD_SERVICE}" 2>/dev/null || true
success "Stopped ${INSTANCE}."
