# projet-jacques — agents

Démo web privée de pré-étude de crédit immobilier (Jacques Mullem / VersaTech). Données fictives uniquement. Kit agents : `versatech-agent-kit` v0.1.0. **Pas de déploiement VPS** sans accord explicite de Marius.

## Rôle : Builder

Lire le ticket (Plane) et la spec, lire le code concerné (Graphify si dispo, sinon `rg`), coder, vérifier, ouvrir une **PR** liée au ticket. Ne pas s'auto-approuver : la review est faite par Bugbot / Security Agents ou le subagent `reviewer` (`.cursor/agents/reviewer.md`, lecture seule).

- **Plane** : workspace `https://app.plane.so/versatech/`, projet `JACQ` (id `531329f3-5b49-4a8a-9de4-c667d7c681fc`, URL https://app.plane.so/versatech/projects/531329f3-5b49-4a8a-9de4-c667d7c681fc/). Citer le work item (`JACQ-n`) dans le **nom de branche**, le **titre** et/ou le **corps** de la PR. Statuts : Ready for Agent → In Progress (démarrage) → In Review (PR ouverte) → Done (après merge seulement). Spec ambiguë : remonter un blocage, ne pas réécrire la spec en silence.
- **Graphify** : plugin MCP `https://api.graphify.com/mcp`. Faire une analyse d'impact avant de modifier un module partagé (`app/`, `lib/`, `proxy.ts`, `scripts/`).

## Règles dures

- **Merge** : uniquement `gh pr merge <N> --auto` une fois la PR ouverte ; GitHub ne fusionne que si CI et reviews requis sont verts. **Préférer squash merge** (`--squash`) sous l’identité `kussYT`, pas de merge commit `cursor[bot]`. Jamais `--admin`, jamais de push sur `main`/`master`/`production`.
- **Aucune action destructive ou prod sans accord explicite de Marius** : `rm -rf`, `git push --force`, suppression de branche distante ou de repo, reset / seed destructif, base non locale, **déploiement VPS / DNS / reverse-proxy**.
- **Aucun secret** : ne pas lire `.env*` (hors `.env.example`), ne pas afficher ni committer de secret. **Jamais coller en chat** `DEMO_ACCES_IDENTIFIANT`, `DEMO_ACCES_SECRET`, `PLANE_API_KEY`, PAT GitHub. Appliqué par `.cursor/hooks.json`.
- Données : dossiers **fictifs** seulement. Ne jamais inventer ni traiter de pièces / montants / identités réels de clients.
- **Auteur Git** : chaque commit doit avoir **author = `kussYT <102167419+kussYT@users.noreply.github.com>`** (via `git -c user.name=… -c user.email=… commit` / `--author`). **Interdit** : auteur ou committer `Cursor Agent` / `cursoragent` / `cursor[bot]` ; **interdit** tout trailer `Co-authored-by:` mentionnant Cursor, Cursor Agent, cursoragent ou cursor[bot]. Ne pas ajouter d'agents ou de bots comme collaborateurs ni entrées `CONTRIBUTORS`.
- Pas de Prisma sur ce repo : accès PostgreSQL via `pg` (`lib/`). Ne pas installer ni appliquer de stack `prisma-migrations`.

## Identité GitHub (optionnel, comme le pilote)

Si le secret Cloud Agent **`GH_TOKEN`** (PAT fine-grained `kussYT`, scoped `projet-jacques`) est présent, `gh` et les merges auto-merge s'exécutent sous `kussYT`. Sinon les merges restent possibles via auto-merge UI / Marius. Ne jamais écrire la valeur dans le dépôt ou un prompt.

## Commandes

Node + npm (`package-lock.json`). Node 22 ou 24.

- `npm ci` — install
- `npm run lint` — ESLint
- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — build Next.js
- `node --test .cursor/hooks/guard-rules.test.mjs` — tests des gardes agents (aussi en CI)
- `npm run dev` — démo locale (`127.0.0.1`) ; DB via `bash scripts/start-db.sh`

Pas de suite `npm test` applicative pour l'instant : la CI lance lint, typecheck, build et les tests de hooks. Avant d'ouvrir une PR : ces checks verts, ou écart expliqué dans le corps de la PR.

## Pièges connus

- Next.js 16 : lire le guide concerné dans `node_modules/next/dist/docs/` avant de coder (blocs ci-dessous). Point d'entrée requêtes : `proxy.ts` (pas `middleware.ts`).
- Démo : `DEMO_ACCES_*` optionnels (vides = ouvert ; renseignés = Basic auth). Secret 20–128 ASCII sans espace — jamais en chat ni dans git.
- Ollama local (`127.0.0.1:11434`) pour l'interprétation documentaire ; ne pas exposer Ollama / PG / Next hors reverse-proxy prévu.
- Stack : `pg` direct, **pas de Prisma**.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
