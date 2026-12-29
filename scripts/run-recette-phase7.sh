#!/usr/bin/env bash
# Recette Phase 7 — VM isolée, fixtures fictives uniquement (JACQ-66…).
# Usage : bash scripts/run-recette-phase7.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

export DATABASE_URL="${DATABASE_URL:-postgresql://jacques:jacques_local@127.0.0.1:55432/projet_jacques}"
export RECETTE_BASE_URL="${RECETTE_BASE_URL:-http://127.0.0.1:3000}"
# Démo ouverte en local : ne pas renseigner les variables d’accès démo dans ce script.

if [[ "$DATABASE_URL" =~ amazonaws|supabase|neon|railway|render|vercel|digitalocean|azure|cloud ]]; then
  echo "Refuse : DATABASE_URL non locale." >&2
  exit 1
fi

echo "==> PostgreSQL local"
bash scripts/start-db.sh

echo "==> Garde-fous points d’arrêt (unitaires)"
node --test --experimental-strip-types lib/recette-points-arret.test.mjs lib/droits.test.mjs

echo "==> Build Next (smoke compile)"
npm run build

echo "==> Démarrage serveur démo locale (amorce schéma via /api/health)"
npm run start -- --hostname 127.0.0.1 --port 3000 >/tmp/jacques-recette-phase7-next.log 2>&1 &
pid=$!
cleanup() {
  kill "$pid" 2>/dev/null || true
}
trap cleanup EXIT

for i in $(seq 1 90); do
  if curl -sf "$RECETTE_BASE_URL/api/health" | grep -q ok; then
    break
  fi
  sleep 1
  if [[ "$i" -eq 90 ]]; then
    echo "Health timeout — log :" >&2
    tail -n 80 /tmp/jacques-recette-phase7-next.log >&2 || true
    exit 1
  fi
done

echo "==> Seeds fictifs (preuve-clic → dossier C → cabinets ; dossiers doit exister)"
preuve=$(node scripts/seed-preuve-clic.mjs)
RECETTE_FICHIER=$(awk '/^janvier_co_fichier_id /{print $2}' <<< "$preuve")
export RECETTE_FICHIER
RECETTE_AB=$(awk '/^dossier_id /{print $2}' <<< "$preuve")
export RECETTE_AB
credit=$(node scripts/seed-dossier-c.mjs)
RECETTE_C=$(awk '/^dossier_id /{print $2}' <<< "$credit")
export RECETTE_C
node scripts/seed-cabinets-agences.mjs
# Aligne cabinet_id sur destinataire pour la matrice Phase 5 (si colonne présente).
node --input-type=module -e "
import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query(\`UPDATE dossiers SET cabinet_id = cabinet_destinataire
  WHERE cabinet_id IS NULL AND cabinet_destinataire IS NOT NULL\`);
await pool.end();
"

echo "==> Playwright mobile (Chrome système)"
npx playwright test --config=playwright.config.ts

echo "==> Recette Phase 7 OK (fictif, VM isolée)"
