#!/usr/bin/env bash
# SPDX-License-Identifier: CC-BY-NC-SA-4.0
# Copyright (C) 2026 UncleJS
# scripts/start.sh: start the Blokke pod and print its URL.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage() {
  cat <<USAGE
Usage: [JOB=<slug>] [PORT_OFFSET=<n>] scripts/start.sh

Start ${APP_SERVICE} (and its pod and volume), wait for the app to answer,
then print the URL. Run scripts/install.sh first.

  -h, --help  show this help
USAGE
}
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) error "Unknown argument: $1"; usage >&2; exit 2 ;;
esac

check_config
require_job_offset
describe_instance
if [[ ! -e "${QUADLET_DEST}/blokke${SUFFIX}.container" ]]; then
  error "${INSTANCE} is not installed. Run ${JOB:+JOB=${JOB} PORT_OFFSET=${PORT_OFFSET} }scripts/install.sh first."
  exit 1
fi
systemctl --user start "${APP_SERVICE}"
if wait_for_url "${APP_URL}/api/scores" 60; then
  success "Blokke is running at ${APP_URL}"
else
  error "${APP_URL} did not answer within 60 s. See: journalctl --user -u ${APP_SERVICE}"
  exit 1
fi
