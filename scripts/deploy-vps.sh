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
# Copies root-owned des configs privilégiées (jamais lues depuis le tree chowné jacques).
PRIV_STAGING="/var/lib/${APP_NAME}/privileged"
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

# stderr only — stdout réservé au chemin renvoyé par release_dir (dir="$(release_dir)").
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
  # Staging privilégié : root:root, non writable par jacques.
  mkdir -p "${PRIV_STAGING}"
  chown root:root "${PRIV_STAGING}"
  chmod 755 "${PRIV_STAGING}"
  chown -R "${SYSTEM_USER}:${SYSTEM_USER}" "${APP_ROOT}"
}

write_env_if_missing() {
  if [[ -f "${ENV_FILE}" ]]; then
    log ".env existant conservé (${ENV_FILE})"
    return
  fi
  umask 077
  local db_pass
  db_pass="$(openssl rand -hex 24)"
  # DEMO_ACCES_* omis = démo ouverte (Basic auth désactivé). Pour réactiver :
  # ajouter DEMO_ACCES_IDENTIFIANT / DEMO_ACCES_SECRET (secret 20–128 ASCII).
  cat >"${ENV_FILE}" <<EOF
NODE_ENV=production
DATABASE_URL=postgresql://${PG_USER}:${db_pass}@127.0.0.1:5432/${PG_DB}
OLLAMA_MODELE_DOCUMENTS=${OLLAMA_MODEL}
EOF
  chown "${SYSTEM_USER}:${SYSTEM_USER}" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"
  log ".env créé (valeurs non affichées ; Basic auth off)"
}

# Commente DEMO_ACCES_* dans un .env existant sans afficher les valeurs (démo ouverte).
disable_demo_basic_auth_env() {
  if [[ ! -f "${ENV_FILE}" ]]; then
    return
  fi
  if ! grep -qE '^[[:space:]]*DEMO_ACCES_(IDENTIFIANT|SECRET)=' "${ENV_FILE}"; then
    log "DEMO_ACCES_* déjà absents ou commentés"
    return
  fi
  local tmp
  tmp="$(mktemp /tmp/jacques-env-XXXXXX)"
  # shellcheck disable=SC2064
  trap 'rm -f "'"${tmp}"'"' RETURN
  sed -E 's/^([[:space:]]*DEMO_ACCES_(IDENTIFIANT|SECRET)=)/# \1/' "${ENV_FILE}" >"${tmp}"
  chown "${SYSTEM_USER}:${SYSTEM_USER}" "${tmp}"
  chmod 600 "${tmp}"
  mv "${tmp}" "${ENV_FILE}"
  trap - RETURN
  log "DEMO_ACCES_* commentés dans .env (Basic auth off ; valeurs non affichées)"
}

# Écrit SQL en root, puis chown postgres:postgres + 0600, puis psql -f (pas de mdp en argv).
ensure_postgres() {
  command -v psql >/dev/null || die "psql introuvable"
  local sql_tmp
  sql_tmp="$(mktemp /tmp/jacques-pg-XXXXXX.sql)"
  # shellcheck disable=SC2064
  trap 'rm -f "'"${sql_tmp}"'"' RETURN

  # 1) write as root (fichier encore root-owned)
  python3 - "${ENV_FILE}" "${sql_tmp}" "${PG_USER}" <<'PY'
import re, pathlib, sys
env_path, sql_path, role = sys.argv[1], sys.argv[2], sys.argv[3]
text = pathlib.Path(env_path).read_text()
m = re.search(rf"DATABASE_URL=postgresql://{re.escape(role)}:([0-9a-f]+)@", text)
if not m:
    sys.exit(f"DATABASE_URL {role} (hex) introuvable dans .env")
password = m.group(1)
# Mot de passe hex → pas d’échappement SQL nécessaire ; rôle figé côté script.
sql = f"""DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{role}') THEN
    CREATE ROLE {role} LOGIN PASSWORD '{password}';
  ELSE
    ALTER ROLE {role} WITH PASSWORD '{password}';
  END IF;
END
$$;
"""
pathlib.Path(sql_path).write_text(sql)
PY

  # 2) céder la lecture à postgres (root:root 0600 serait illisible pour postgres)
  chown postgres:postgres "${sql_tmp}"
  chmod 600 "${sql_tmp}"

  sudo -u postgres psql -v ON_ERROR_STOP=1 -f "${sql_tmp}" >/dev/null
  rm -f "${sql_tmp}"
  trap - RETURN

  if ! sudo -u postgres psql -Atc "SELECT 1 FROM pg_database WHERE datname = '${PG_DB}'" | grep -qx 1; then
    sudo -u postgres createdb -O "${PG_USER}" "${PG_DB}"
    log "base ${PG_DB} créée"
  else
    log "base ${PG_DB} déjà présente"
  fi
}

# Clone root-owned, copie unit/Caddy vers staging root, puis cède le tree à jacques.
release_dir() {
  local stamp dir sha
  stamp="$(date -u +%Y%m%d%H%M%S)"
  dir="${RELEASES}/${stamp}"
  mkdir -p "${dir}"
  # Clone en root pour pouvoir copier les artefacts privilégiés avant chown.
  chown root:root "${dir}"
  git clone --depth 1 --branch "${REF}" "${REPO_URL}" "${dir}"
  sha="$(git -C "${dir}" rev-parse --short HEAD)"

  [[ -f "${dir}/${UNIT_SRC_REL}" ]] || die "manque ${UNIT_SRC_REL} dans la release"
  [[ -f "${dir}/${CADDY_SNIPPET_REL}" ]] || die "manque ${CADDY_SNIPPET_REL} dans la release"

  install -o root -g root -m 644 "${dir}/${UNIT_SRC_REL}" "${PRIV_STAGING}/jacques-demo.service"
  install -o root -g root -m 644 "${dir}/${CADDY_SNIPPET_REL}" "${PRIV_STAGING}/Caddyfile.jacques.snippet"
  # Verrouiller le staging (pas de write pour autrui).
  chmod 755 "${PRIV_STAGING}"
  chmod 644 "${PRIV_STAGING}/jacques-demo.service" "${PRIV_STAGING}/Caddyfile.jacques.snippet"
  chown -R root:root "${PRIV_STAGING}"

  chown -R "${SYSTEM_USER}:${SYSTEM_USER}" "${dir}"
  log "release ${stamp} @ ${sha} (configs privilégiées → ${PRIV_STAGING})"
  printf '%s\n' "${dir}"
}

assert_root_owned_file() {
  local path="$1"
  [[ -f "${path}" ]] || die "fichier privilégié absent: ${path}"
  local owner
  owner="$(stat -c '%U:%G' "${path}")"
  [[ "${owner}" == "root:root" ]] || die "attendu root:root pour ${path}, trouvé ${owner}"
  # Refuse writable-by-group/other.
  local mode
  mode="$(stat -c '%a' "${path}")"
  [[ "${mode}" == "644" || "${mode}" == "640" || "${mode}" == "600" ]] \
    || die "mode inattendu ${mode} pour ${path}"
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
  local unit="${PRIV_STAGING}/jacques-demo.service"
  assert_root_owned_file "${unit}"
  install -o root -g root -m 644 "${unit}" "/etc/systemd/system/${APP_NAME}.service"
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
  local snippet_file="${PRIV_STAGING}/Caddyfile.jacques.snippet"
  assert_root_owned_file "${snippet_file}"
  if grep -qF "${HOST}" "${CADDYFILE}" 2>/dev/null; then
    log "Caddy: ${HOST} déjà présent — pas de modification"
    return
  fi
  local bak="/etc/caddy/Caddyfile.bak-jacques-$(date -u +%Y%m%d%H%M%S)"
  cp -a "${CADDYFILE}" "${bak}"
  log "backup Caddy → ${bak}"
  # Append depuis fichier root-owned (pas depuis le tree jacques).
  printf '\n' >>"${CADDYFILE}"
  cat "${snippet_file}" >>"${CADDYFILE}"
  printf '\n' >>"${CADDYFILE}"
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
  log "health local HTTP ${code} (attendu 200 sans Authorization)"
  if [[ "${code}" == "200" ]]; then
    log "Next répond sur 127.0.0.1:${PORT} sans Basic auth"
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
  disable_demo_basic_auth_env
  ensure_postgres
  local dir
  dir="$(release_dir)"
  build_release "${dir}"
  activate_release "${dir}"
  # Installs depuis ${PRIV_STAGING} uniquement (root-owned), jamais depuis ${dir}.
  install_unit
  ensure_ollama
  install_caddy_snippet
  health_check
  log "terminé. Cible https://${HOST}/ (Basic auth off) — lien Jacques seulement après accord Marius."
  log "Si HTTPS public KO : vérifier DNS Cloudflare ${HOST} → IP VPS."
}

main "$@"
