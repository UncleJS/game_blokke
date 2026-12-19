#!/usr/bin/env bash
# SPDX-License-Identifier: CC-BY-NC-SA-4.0
# Copyright (C) 2026 UncleJS
# scripts/uninstall.sh: remove what Blokke created to build and run.
#
# Default: stop the services, reset-failed, remove the container, the pod
# (with its infra container), the built image and any untagged layers, and the
# pulled base image unless something else still uses it. The data volume and
# the installed Quadlet units are KEPT unless:
#   --purge            also remove the data volume (all high scores)
#   --remove-quadlets  also remove the installed units, then daemon-reload
# Ends with a leftover check and exits 1 if anything of this instance remains.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage() {
  cat <<USAGE
Usage: [JOB=<slug>] [PORT_OFFSET=<n>] scripts/uninstall.sh [--purge] [--remove-quadlets]

Remove instance '${INSTANCE}' without prompting. With JOB set, only that
job's objects are touched; the main instance is left alone.

  --purge            also delete the volume ${DATA_VOLUME} (ALL high scores)
  --remove-quadlets  also delete the installed units from ${QUADLET_DEST}/
  -h, --help         show this help

'--purge --remove-quadlets' leaves no trace of the instance on the host.
USAGE
}

PURGE=0; REMOVE_QUADLETS=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --purge) PURGE=1 ;;
    --remove-quadlets) REMOVE_QUADLETS=1 ;;
    -h|--help) usage; exit 0 ;;
    *) error "Unknown argument: $1"; usage >&2; exit 2 ;;
  esac
  shift
done

check_config
describe_instance
(( PURGE )) && warn "--purge: the volume ${DATA_VOLUME} will be deleted."

# ---- 1. stop services, clear failed state ------------------------------------
info "Stopping services ..."
systemctl --user stop "${ALL_SERVICES[@]}" 2>/dev/null || true
systemctl --user reset-failed "${ALL_SERVICES[@]}" 2>/dev/null || true

# ---- 2. containers and pod ---------------------------------------------------
label_containers() { podman ps -a --external --filter "label=${INSTANCE_LABEL}" --format '{{.Names}}'; }
mapfile -t ids < <(label_containers)
podman container exists "${APP_CONTAINER}" && ids+=("${APP_CONTAINER}")
if (( ${#ids[@]} )); then
  info "Removing containers ..."
  podman rm -f -t 10 "${ids[@]}" >/dev/null 2>&1 || true
fi
mapfile -t pods < <(podman pod ps --filter "label=${INSTANCE_LABEL}" --format '{{.Name}}')
podman pod exists "${POD_NAME}" && pods+=("${POD_NAME}")
if (( ${#pods[@]} )); then
  info "Removing pod (incl. infra container) ..."
  podman pod rm -f -t 10 "${pods[@]}" >/dev/null 2>&1 || true
fi

# ---- 3. built image and its layers -------------------------------------------
if podman image exists "${APP_IMAGE}"; then
  podman rmi -f "${APP_IMAGE}" >/dev/null && info "Removed image ${APP_IMAGE}"
fi
mapfile -t layers < <(podman images -a --filter "label=${INSTANCE_LABEL}" --format '{{.ID}}' | sort -u)
if (( ${#layers[@]} )); then podman rmi -f "${layers[@]}" >/dev/null 2>&1 || true; fi
podman image prune -f --filter "label=${INSTANCE_LABEL}" >/dev/null 2>&1 || true

# ---- 4. pulled base image, unless something else still uses it ---------------
# Kept when another Blokke instance's image still exists (it is built on it),
# when a container runs it, or when other images are built on it.
BASE_KEPT=0
if [[ -n "${BASE_IMAGE}" ]] && podman image exists "${BASE_IMAGE}"; then
  others="$(podman images --filter "label=${APP_LABEL}" --format '{{.Repository}}:{{.Tag}}' | paste -sd, -)"
  users="$(podman ps -a --external --filter "ancestor=${BASE_IMAGE}" --format '{{.Names}}' | paste -sd, -)"
  if [[ -n "${others}" ]]; then
    BASE_KEPT=1; warn "Kept base image ${BASE_IMAGE}: other Blokke instance image(s) ${others} use it"
  elif [[ -n "${users}" ]]; then
    BASE_KEPT=1; warn "Kept base image ${BASE_IMAGE}: still used by ${users}"
  elif podman rmi "${BASE_IMAGE}" >/dev/null 2>&1; then
    info "Removed base image ${BASE_IMAGE}"
  else
    BASE_KEPT=1; warn "Kept base image ${BASE_IMAGE}: other images are built on it"
  fi
fi

# ---- 5. networks and secrets (none are created today) -------------------------
for n in "${NETWORKS[@]}"; do podman network exists "${n}" && podman network rm -f "${n}" >/dev/null; done
for s in "${SECRETS[@]}"; do podman secret exists "${s}" && podman secret rm "${s}" >/dev/null; done

# ---- 6. volume (--purge) -------------------------------------------------------
label_volumes() { podman volume ls --filter "label=${INSTANCE_LABEL}" --format '{{.Name}}'; }
if (( PURGE )); then
  mapfile -t vols < <( { label_volumes; podman volume exists "${DATA_VOLUME}" && echo "${DATA_VOLUME}"; } | sort -u)
  if (( ${#vols[@]} )); then
    # Failures are reported by the leftover check below.
    podman volume rm -f "${vols[@]}" >/dev/null 2>&1 || true
    info "Removed volume(s): ${vols[*]}"
  fi
else
  if podman volume exists "${DATA_VOLUME}"; then
    info "Kept volume ${DATA_VOLUME} (use --purge to delete it)."
  fi
fi

# ---- 7. Quadlet units (--remove-quadlets) ---------------------------------------
if (( REMOVE_QUADLETS )); then
  rm -f -- "${INSTALLED_UNITS[@]:?}"
  systemctl --user daemon-reload
  systemctl --user reset-failed "${ALL_SERVICES[@]}" 2>/dev/null || true
  info "Removed Quadlet units and reloaded systemd."
else
  info "Kept Quadlet units in ${QUADLET_DEST}/ (use --remove-quadlets to delete them)."
fi

# ---- 8. leftover check -------------------------------------------------------
LEFT=()
add_left() { [[ -n "$2" ]] && LEFT+=("$1: $2"); return 0; }
join() { paste -sd' ' -; }
present() { if "$@" >/dev/null 2>&1; then echo "${@: -1}"; fi; return 0; }

add_left containers "$( { label_containers; present podman container exists "${APP_CONTAINER}"; } | sort -u | join)"
add_left pods "$( { podman pod ps --filter "label=${INSTANCE_LABEL}" --format '{{.Name}}'; present podman pod exists "${POD_NAME}"; } | sort -u | join)"
add_left images "$( { podman images -a --filter "label=${INSTANCE_LABEL}" --format '{{.ID}}'; present podman image exists "${APP_IMAGE}"; } | sort -u | join)"
if (( ! BASE_KEPT )) && [[ -n "${BASE_IMAGE}" ]]; then
  add_left "base image" "$(present podman image exists "${BASE_IMAGE}")"
fi
add_left networks "$(for n in "${NETWORKS[@]}"; do present podman network exists "${n}"; done | join)"
add_left secrets "$(for s in "${SECRETS[@]}"; do present podman secret exists "${s}"; done | join)"
if (( PURGE )); then
  add_left volumes "$( { label_volumes; present podman volume exists "${DATA_VOLUME}"; } | sort -u | join)"
fi
if (( REMOVE_QUADLETS )); then
  add_left units "$(for u in "${INSTALLED_UNITS[@]}"; do present test -e "${u}"; done | join)"
  add_left "systemd units" "$(for s in "${ALL_SERVICES[@]}"; do
    state="$(systemctl --user show -p LoadState --value "${s}" 2>/dev/null || true)"
    if [[ -n "${state}" && "${state}" != "not-found" ]]; then echo "${s}(${state})"; fi
  done | join)"
fi

echo ""
if (( ${#LEFT[@]} )); then
  error "Leftovers of ${INSTANCE} remain:"
  for l in "${LEFT[@]}"; do error "  ${l}"; done
  exit 1
fi
success "Uninstalled ${INSTANCE}; no leftovers found."
