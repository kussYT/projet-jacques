# Déploiement VPS — démo Jacques

Cible : OVH `51.210.244.3`, hostname **`jacques.versatech-dev.fr`**, port local **`3028`**.

Références projet : capacité VPS, cleanup disque, `jacques-vps-demo-status.md` (store agents).

## Prérequis hors repo

1. DNS Cloudflare `jacques.versatech-dev.fr` → `51.210.244.3`
2. SSH `ubuntu@51.210.244.3` (clé / agent WSL) — **pas** depuis un cloud agent sans secret SSH
3. Accord Marius pour instance dédiée démo (pas d’actions destructives hors dossier/DB Jacques)

## Artefacts

| Fichier | Rôle |
|---------|------|
| `jacques-demo.service` | systemd → Next sur `127.0.0.1:3028`, Node 24, `EnvironmentFile` |
| `Caddyfile.jacques.snippet` | reverse proxy HTTPS + `noindex` |
| `env.production.example` | modèle `.env` (secrets générés **sur le VPS**) |
| `../scripts/deploy-vps.sh` | script idempotent à exécuter **sur le VPS** (via SSH) |
| `../scripts/deploy-test-vps.sh` + `TEST-DEPLOY.md` | déployer une **branche/tag de PR** + seed fictif (sans merge `main`) |

## Ordre conseillé (self-hosted / WSL)

```bash
# depuis une machine qui a déjà SSH vers le VPS
ssh ubuntu@51.210.244.3 'bash -s' < scripts/deploy-vps.sh
# ou : cloner le repo sur le VPS puis sudo bash scripts/deploy-vps.sh
```

Le script :

- crée user système `jacques`, arbo `/var/www/jacques-demo/{releases,shared,current}`
- crée rôle/base PostgreSQL `jacques_demo` si absents (mot de passe écrit **uniquement** dans `shared/.env` ; SQL écrit en root puis `chown postgres:postgres` + `chmod 600` + `psql -f`, pas en argv)
- `log()` sur **stderr** (stdout = chemin release uniquement, pour `dir="$(release_dir)"`)
- crée `.env` sans `DEMO_ACCES_*` (Basic auth off) ; commente les lignes existantes au redeploy (valeurs jamais stdout)
- clone en root, copie unit + snippet Caddy vers `/var/lib/jacques-demo/privileged/` (root:root), **puis** `chown` le release à `jacques` pour `npm ci` / build
- installe systemd / Caddy **uniquement** depuis ce staging root-owned (jamais depuis le tree writable par `jacques`)
- réinstalle Ollama si besoin et pull `qwen2.5:0.5b` (contrainte RAM ~3,7 Go)
- ajoute le bloc Caddy si absent, `caddy validate` + reload

## Vérifs post-deploy

- `curl -sS http://127.0.0.1:3028/api/health` → `{"database":"ok"}` (sans header Authorization)
- HTTPS public : `https://jacques.versatech-dev.fr/` ouvert sans Basic auth ; pour réactiver, renseigner `DEMO_ACCES_*` dans `shared/.env` + restart
- Ollama : `curl -sS http://127.0.0.1:11434/api/tags` contient le modèle configuré
- Flux métier : dossier fictif → bulletin → interpréter → net / rejeu

## Redeploy après fix Interpréter (timeout / Ollama)

Cause Lot 2 smoke : `AbortSignal.timeout(45_000)` abortait un cold start Ollama `qwen2.5:1.5b` (~60 s) → UI `etat: indisponible`.

Changements code (pas de nouvelle variable `.env`) :

- timeout Interpréter **90 s** (`TIMEOUT_INTERPRETATION_MS`), **un signal par page**
- appel Ollama : `options.num_ctx: 2048`, `keep_alive: "5m"`

Sur le VPS (SSH depuis machine autorisée — **pas** depuis un cloud agent) :

```bash
# pull + rebuild + restart service (script existant ou équivalent release)
ssh ubuntu@51.210.244.3 'bash -s' < scripts/deploy-vps.sh
# ou, si release déjà gérée à la main :
#   git fetch && checkout du tag/SHA mergé → npm ci && npm run build → symlink current → systemctl restart jacques-demo
systemctl restart jacques-demo
curl -sS http://127.0.0.1:3028/api/health
# Smoke UI : /courtier → Interpréter sur un bulletin fictif → attendre jusqu’à ~90 s au 1er clic froid
# Attendu : etat lu | a_verifier (pas indisponible silencieux) ; 2e clic souvent ~20–40 s (warm + keep_alive)
```

Pas de changement `OLLAMA_MODELE_DOCUMENTS` requis si déjà `qwen2.5:1.5b`.

## Secrets

Jamais en git, jamais en chat. Fichier : `/var/www/jacques-demo/shared/.env` mode `600`, propriétaire `jacques`.
