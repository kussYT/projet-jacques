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
- génère `DEMO_ACCES_*` si absents (jamais stdout)
- clone en root, copie unit + snippet Caddy vers `/var/lib/jacques-demo/privileged/` (root:root), **puis** `chown` le release à `jacques` pour `npm ci` / build
- installe systemd / Caddy **uniquement** depuis ce staging root-owned (jamais depuis le tree writable par `jacques`)
- réinstalle Ollama si besoin et pull `qwen2.5:0.5b` (contrainte RAM ~3,7 Go)
- ajoute le bloc Caddy si absent, `caddy validate` + reload

## Vérifs post-deploy

- `curl -sS http://127.0.0.1:3028/api/health` → `{"database":"ok"}` (avec auth Basic une fois proxy/public)
- HTTPS public : pages + POST + pièces exigent `DEMO_ACCES_*`
- Ollama : `curl -sS http://127.0.0.1:11434/api/tags` contient le modèle configuré
- Flux métier : dossier fictif → bulletin → interpréter → net / rejeu

## Secrets

Jamais en git, jamais en chat. Fichier : `/var/www/jacques-demo/shared/.env` mode `600`, propriétaire `jacques`.
