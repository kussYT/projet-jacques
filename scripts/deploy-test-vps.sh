#!/usr/bin/env bash
# Déploie une branche/tag de test sur la démo VPS Jacques (sans merger main).
# À lancer depuis une machine qui a déjà SSH vers le VPS (WSL / self-hosted).
# Aucun secret dans ce script. Usage :
#   JACQUES_REF=cursor/jacq-phase3-preuve-clic-33ba bash scripts/deploy-test-vps.sh
#   JACQUES_REF=7eb2502 bash scripts/deploy-test-vps.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REF="${JACQUES_REF:-}"
HOST="${JACQUES_SSH_HOST:-ubuntu@51.210.244.3}"
SEED="${JACQUES_SEED_PREUVE:-1}"

if [[ -z "${REF}" ]]; then
  echo "JACQUES_REF requis (branche ou SHA à déployer)." >&2
  exit 1
fi

echo "[deploy-test] cible ${HOST} · REF=${REF} · seed_preuve=${SEED}" >&2
echo "[deploy-test] dump DB + rollback : à faire AVANT sur le VPS (voir deploy/TEST-DEPLOY.md)" >&2

# Passe la ref au script deploy existant (clone --branch accepte branche ou tag).
# Pour un SHA nu, créer une branche temporaire côté opérateur ou pousser un tag.
export JACQUES_REF="${REF}"
ssh -o BatchMode=yes "${HOST}" "sudo JACQUES_REF='${REF}' bash -s" <"${ROOT}/scripts/deploy-vps.sh"

if [[ "${SEED}" == "1" ]]; then
  echo "[deploy-test] seed preuve-au-clic (fictif)…" >&2
  ssh -o BatchMode=yes "${HOST}" 'sudo -u jacques -H bash -s' <<'REMOTE'
set -euo pipefail
cd /var/www/jacques-demo/current
set -a
# shellcheck disable=SC1091
source /var/www/jacques-demo/shared/.env
set +a
node scripts/seed-preuve-clic.mjs
REMOTE
fi

echo "[deploy-test] smoke local VPS…" >&2
ssh -o BatchMode=yes "${HOST}" 'bash -s' <<'SMOKE'
set -euo pipefail
curl -sS -o /tmp/jacques-health.json -w 'health:%{http_code}\n' http://127.0.0.1:3028/api/health
curl -sS -o /dev/null -w 'courtier:%{http_code}\n' http://127.0.0.1:3028/courtier
systemctl is-active jacques-demo
SMOKE

echo "[deploy-test] terminé. Parcours UI : /courtier → janvier co-emprunteur → corriger → vérifier retenu." >&2
