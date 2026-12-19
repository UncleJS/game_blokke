#!/usr/bin/env bash
# SPDX-License-Identifier: CC-BY-NC-SA-4.0
# Copyright (C) 2026 UncleJS
# scripts/install.sh: check prerequisites, build the image, render the repo's
# Quadlet units into ~/.config/containers/systemd/ and reload systemd.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage() {
  cat <<USAGE
Usage: [JOB=<slug>] [PORT_OFFSET=<n>] scripts/install.sh

Install instance '${INSTANCE}': build ${APP_IMAGE}, copy quadlet/* to
${QUADLET_DEST}/ (names suffixed with -<JOB>, port ${PORT_BASE}+PORT_OFFSET),
then daemon-reload. Does not start anything; run scripts/start.sh next.
The main instance (no JOB) starts at login; job instances do not.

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

# ---- prerequisites -----------------------------------------------------------
command -v podman >/dev/null || { error "podman is not installed."; exit 1; }
if [[ "$(podman info --format '{{.Host.Security.Rootless}}')" != "true" ]]; then
  error "podman must run rootless (as your user, without sudo)."; exit 1
fi
PODMAN_MAJOR="$(podman version --format '{{.Client.Version}}' 2>/dev/null | cut -d. -f1 || true)"
if [[ ! "${PODMAN_MAJOR}" =~ ^[0-9]+$ ]] || (( PODMAN_MAJOR < 5 )); then
  error "podman >= 5 is required (Quadlet .pod units); found '${PODMAN_MAJOR:-unknown}'."; exit 1
fi
systemctl --user show-environment >/dev/null 2>&1 || {
  error "No systemd user session (systemctl --user) is available."; exit 1; }
if ss -Hltn "sport = :${HOST_PORT}" 2>/dev/null | grep . >/dev/null \
   && ! systemctl --user is-active --quiet "${POD_SERVICE}"; then
  warn "Port ${HOST_PORT} is already in use; ${INSTANCE} will fail to start until it is free."
fi

# ---- image -------------------------------------------------------------------
"${REPO_ROOT}/scripts/build.sh"

# ---- data volume ownership ---------------------------------------------------
# The image runs as uid ${APP_UID}. A volume created by an older (root) image is
# owned by root; fix it idempotently. Transient, labelled, removed on exit.
if podman volume exists "${DATA_VOLUME}"; then
  if systemctl --user is-active --quiet "${POD_SERVICE}"; then
    info "Stopping ${INSTANCE} so the old container cannot write during the ownership change ..."
    "${REPO_ROOT}/scripts/stop.sh"
    warn "${INSTANCE} was stopped; run scripts/start.sh to start it on the new image."
  fi
  info "Setting ownership of ${DATA_VOLUME} to ${APP_UID} ..."
  podman run --rm --user 0 --pull=never --entrypoint chown \
    --label "${APP_LABEL}" --label "${INSTANCE_LABEL}" \
    -v "${DATA_VOLUME}:/data" "${APP_IMAGE}" -R "${APP_UID}:${APP_UID}" /data
fi

# ---- units -------------------------------------------------------------------
mkdir -p "${QUADLET_DEST}"
render() { # <source unit> -> stdout, with this instance's names and port
  sed -e "s|^PodName=blokke\$|PodName=${POD_NAME}|" \
      -e "s|^Pod=blokke\.pod\$|Pod=blokke${SUFFIX}.pod|" \
      -e "s|^ContainerName=blokke-app\$|ContainerName=${APP_CONTAINER}|" \
      -e "s|^VolumeName=blokke-data\$|VolumeName=${DATA_VOLUME}|" \
      -e "s|^Volume=blokke-data\.volume:|Volume=blokke-data${SUFFIX}.volume:|" \
      -e "s|^Image=localhost/blokke:latest\$|Image=${APP_IMAGE}|" \
      -e "s|^Label=blokke\.instance=blokke\$|Label=${INSTANCE_LABEL}|" \
      -e "s|^PublishPort=127\.0\.0\.1:${PORT_BASE}:${CONTAINER_PORT}\$|PublishPort=127.0.0.1:${HOST_PORT}:${CONTAINER_PORT}|" \
      "$1"
}
for f in "${QUADLET_FILES[@]}"; do
  dest="${QUADLET_DEST}/$(installed_unit_name "${f}")"
  if [[ -n "${JOB}" ]]; then
    # Job instances never start at login: drop the [Install] section.
    render "${QUADLET_SRC}/${f}" | sed '/^\[Install\]$/,$d' > "${dest}"
  else
    render "${QUADLET_SRC}/${f}" > "${dest}"
  fi
  info "Installed ${dest}"
done
systemctl --user daemon-reload
success "Installed ${INSTANCE}. Start it with: ${JOB:+JOB=${JOB} PORT_OFFSET=${PORT_OFFSET} }scripts/start.sh"
