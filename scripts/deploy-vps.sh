#!/usr/bin/env bash
# Déploiement démo Jacques sur le VPS OVH (à lancer sur la machine cible ou via ssh … bash -s).
# Instance dédiée uniquement : /var/www/jacques-demo + DB jacques_demo. Pas de rm sites/prod.
set -euo pipefail

APP_NAME="jacques-demo"
APP_ROOT="/var/www/${APP_NAME}"
SHARED="${APP_ROOT}/shared"
RELEASES="${APP_ROOT}/releases"
CURRENT="${APP_ROOT}/current"
ENV_FILE="${SHARED}/.env"
REPO_URL="${JACQUES_REPO_URL:-https://github.com/kussYT/projet-jacques.git}"
REF="${JACQUES_REF:-main}"
NODE_BIN="${JACQUES_NODE_BIN:-/opt/node-v24.22.2/bin}"
PORT="${JACQUES_PORT:-3028}"
HOST="${JACQUES_HOST:-jacques.versatech-dev.fr}"
OLLAMA_MODEL="${JACQUES_OLLAMA_MODEL:-qwen2.5:0.5b}"
PG_DB="jacques_demo"
PG_USER="jacques_demo"
SYSTEM_USER="jacques"
UNIT_SRC_REL="deploy/jacques-demo.service"
CADDY_SNIPPET_REL="deploy/Caddyfile.jacques.snippet"
CADDYFILE="/etc/caddy/Caddyfile"

log() { printf '[jacques-deploy] %s\n' "$*" >&2; }
die() { printf '[jacques-deploy] ERROR: %s\n' "$*" >&2; exit 1; }

need_root() {
  if [[ "$(id -u)" -ne 0 ]]; then
    die "relancer en root (sudo) sur le VPS"
  fi
}

ensure_user() {
  if ! id -u "${SYSTEM_USER}" >/dev/null 2>&1; then
    useradd --system --home "${APP_ROOT}" --shell /usr/sbin/nologin "${SYSTEM_USER}"
    log "user système ${SYSTEM_USER} créé"
  fi
  mkdir -p "${RELEASES}" "${SHARED}"
  chown -R "${SYSTEM_USER}:${SYSTEM_USER}" "${APP_ROOT}"
}

write_env_if_missing() {
  if [[ -f "${ENV_FILE}" ]]; then
    log ".env existant conservé (${ENV_FILE})"
    return
  fi
  umask 077
  local db_pass demo_id demo_secret
  db_pass="$(openssl rand -hex 24)"
  demo_id="jacques-demo"
  demo_secret="$(openssl rand -hex 24)"
  cat >"${ENV_FILE}" <<EOF
NODE_ENV=production
DATABASE_URL=postgresql://${PG_USER}:${db_pass}@127.0.0.1:5432/${PG_DB}
DEMO_ACCES_IDENTIFIANT=${demo_id}
DEMO_ACCES_SECRET=${demo_secret}
OLLAMA_MODELE_DOCUMENTS=${OLLAMA_MODEL}
EOF
  chown "${SYSTEM_USER}:${SYSTEM_USER}" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"
  log ".env créé (valeurs non affichées)"
}

# Extrait le mot de passe DATABASE_URL sans l’imprimer (hex généré localement).
pg_password_from_env() {
  python3 - <<'PY'
import re, pathlib, sys
path = pathlib.Path("/var/www/jacques-demo/shared/.env")
text = path.read_text()
m = re.search(r"DATABASE_URL=postgresql://jacques_demo:([0-9a-f]+)@", text)
if not m:
    sys.exit("DATABASE_URL jacques_demo (hex) introuvable dans .env")
sys.stdout.write(m.group(1))
PY
}

ensure_postgres() {
  command -v psql >/dev/null || die "psql introuvable"
  local db_pass
  db_pass="$(pg_password_from_env)"
  sudo -u postgres psql -v ON_ERROR_STOP=1 \
    -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${PG_USER}') THEN CREATE ROLE ${PG_USER} LOGIN PASSWORD '${db_pass}'; ELSE ALTER ROLE ${PG_USER} WITH PASSWORD '${db_pass}'; END IF; END \$\$;"
  if ! sudo -u postgres psql -Atc "SELECT 1 FROM pg_database WHERE datname = '${PG_DB}'" | grep -qx 1; then
    sudo -u postgres createdb -O "${PG_USER}" "${PG_DB}"
    log "base ${PG_DB} créée"
  else
    log "base ${PG_DB} déjà présente"
  fi
}

release_dir() {
  local stamp dir sha
  stamp="$(date -u +%Y%m%d%H%M%S)"
  dir="${RELEASES}/${stamp}"
  mkdir -p "${dir}"
  git clone --depth 1 --branch "${REF}" "${REPO_URL}" "${dir}"
  sha="$(git -C "${dir}" rev-parse --short HEAD)"
  chown -R "${SYSTEM_USER}:${SYSTEM_USER}" "${dir}"
  log "release ${stamp} @ ${sha}"
  printf '%s\n' "${dir}"
}

build_release() {
  local dir="$1"
  [[ -x "${NODE_BIN}/node" ]] || die "Node introuvable: ${NODE_BIN}/node"
  export PATH="${NODE_BIN}:${PATH}"
  # Next peut inliner process.env.* au build : charger .env sans l’afficher.
  sudo -u "${SYSTEM_USER}" -H env \
    PATH="${PATH}" \
    HOME="${APP_ROOT}" \
    npm_config_cache="${SHARED}/.npm" \
    ENV_FILE="${ENV_FILE}" \
    bash -lc 'set -euo pipefail; cd "'"${dir}"'"; set -a; # shellcheck disable=SC1090
      source "${ENV_FILE}"; set +a; npm ci; npm run build; npm prune --omit=dev'
}

activate_release() {
  local dir="$1"
  ln -sfn "${dir}" "${CURRENT}.tmp"
  mv -Tf "${CURRENT}.tmp" "${CURRENT}"
  chown -h "${SYSTEM_USER}:${SYSTEM_USER}" "${CURRENT}"
}

install_unit() {
  local dir="$1"
  install -m 644 "${dir}/${UNIT_SRC_REL}" "/etc/systemd/system/${APP_NAME}.service"
  systemctl daemon-reload
  systemctl enable "${APP_NAME}.service"
  systemctl restart "${APP_NAME}.service"
  systemctl --no-pager --full status "${APP_NAME}.service" | head -20 || true
}

ensure_ollama() {
  if ! command -v ollama >/dev/null 2>&1; then
    log "installation Ollama…"
    curl -fsSL https://ollama.com/install.sh | sh
  fi
  systemctl enable ollama 2>/dev/null || true
  systemctl restart ollama 2>/dev/null || systemctl start ollama
  local i
  for i in $(seq 1 45); do
    if curl -fsS "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
  curl -fsS "http://127.0.0.1:11434/api/tags" >/dev/null || die "Ollama API indisponible"
  log "pull modèle ${OLLAMA_MODEL}…"
  ollama pull "${OLLAMA_MODEL}"
}

install_caddy_snippet() {
  local dir="$1"
  local snippet
  snippet="$(cat "${dir}/${CADDY_SNIPPET_REL}")"
  if grep -qF "${HOST}" "${CADDYFILE}" 2>/dev/null; then
    log "Caddy: ${HOST} déjà présent — pas de modification"
    return
  fi
  local bak="/etc/caddy/Caddyfile.bak-jacques-$(date -u +%Y%m%d%H%M%S)"
  cp -a "${CADDYFILE}" "${bak}"
  log "backup Caddy → ${bak}"
  printf '\n%s\n' "${snippet}" >>"${CADDYFILE}"
  if caddy validate --config "${CADDYFILE}"; then
    systemctl reload caddy
    log "Caddy rechargé avec ${HOST}"
  else
    mv -f "${bak}" "${CADDYFILE}"
    die "caddy validate a échoué — Caddyfile restauré"
  fi
}

health_check() {
  local code
  sleep 2
  code="$(curl -sS -o /tmp/jacques-health.body -w '%{http_code}' "http://127.0.0.1:${PORT}/api/health" || true)"
  log "health local HTTP ${code}"
  if [[ "${code}" == "401" || "${code}" == "200" ]]; then
    log "Next répond sur 127.0.0.1:${PORT}"
  else
    log "ATTENTION: health inattendu (${code}) — journalctl -u ${APP_NAME}"
  fi
  if curl -fsS "http://127.0.0.1:11434/api/tags" >/dev/null; then
    log "Ollama tags OK"
  fi
}

main() {
  need_root
  ensure_user
  write_env_if_missing
  ensure_postgres
  local dir
  dir="$(release_dir)"
  build_release "${dir}"
  activate_release "${dir}"
  install_unit "${dir}"
  ensure_ollama
  install_caddy_snippet "${dir}"
  health_check
  log "terminé. Cible https://${HOST}/ — lien Jacques seulement après accord Marius."
  log "Si HTTPS public KO : vérifier DNS Cloudflare ${HOST} → IP VPS."
}

main "$@"
