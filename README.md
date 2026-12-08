# projet-jacques
Démo sur dossiers fictifs de pré-étude de crédit. Le client renseigne son projet et dépose ses pièces. Le courtier vérifie les valeurs extraites, les corrige et valide la pré-étude.

## Démarrage local dans Ubuntu (WSL)

Utiliser Node.js 22 ou 24 et les binaires serveur PostgreSQL déjà installés dans Ubuntu.

```bash
npm ci
cp -n .env.example .env.local
bash scripts/start-db.sh
npm run dev
```

Ouvrir http://127.0.0.1:3000 depuis Windows. La route /api/health doit renvoyer {"database":"ok"}.
Les identifiants fournis servent uniquement au développement local avec des données fictives.

## Spécimens fictifs (Phase 1)

- `fixtures/serie-reference-2025/` — 12 nets versés Alex Moreau 2025 + `verite.json`
- `fixtures/demo-documentaire/` — cas mixtes (doublon, scan, photo, illisible…)
- `fixtures/bulletins-lot2a/` — 3 bulletins Interpréter (Alex Martin)
- `fixtures/recette-abc/` — checklist + `scenarios.json` dossiers A/B/C (Phase 7)

Validation déterministe série 12/12 : `node scripts/valider-serie-reference.mjs`.

### Recette Phase 7 (Lot 08, VM isolée)

Scénarios, chrono, Kiilt, économie, essai payant : `docs/jacques-phase7-*.md`.  
Automatisation (fixtures fictives, Playwright mobile Chrome) :

```bash
export DATABASE_URL='postgresql://jacques:jacques_local@127.0.0.1:55432/projet_jacques'
npm run recette:phase7
```

Unitaires points d’arrêt seuls : `npm run test:recette-unit`.  
**Pas** de pilote réel, **pas** de déploiement VPS dans cette commande.

## Interprétation documentaire IA locale

Pour la démo sur pièces fictives, démarrer Ollama sur la même machine que
l’application (`127.0.0.1:11434`). Installer un modèle local compatible avec
les sorties structurées, puis définir `OLLAMA_MODELE_DOCUMENTS` dans
`.env.local` avec le nom exact du modèle installé et redémarrer l’application.
Utiliser une instance Ollama en mode local uniquement.

Dans le dossier courtier, sous **Analyse des justificatifs**, lancer
**Interpréter la pièce avec l’IA** sur un fichier déjà déposé. Les extraits
littéraux sont conservés avec leur numéro de page. La lecture PDF/OCR et
les contrôles du lot restent accessibles si le modèle est indisponible.

## Vérifier et rejouer le net avant impôt

Sur une page de bulletin, confirmer la proposition, saisir le montant et la ligne
source, ou marquer le montant comme illisible. Le rapport conserve les décisions
successives et la proposition IA de chaque décision. Les propositions historiques
peuvent avoir un modèle inconnu si l’analyse est antérieure à cet enregistrement.

Dans l’historique, **Rejouer le test** relit la pièce et compare la nouvelle
proposition au montant vérifié. Chaque rejeu utilise le modèle local actuellement
configuré. Les résultats servent à évaluer l’extraction.

En complément, comparer le modèle sur les textes fictifs annotés avec Node.js 24 :

```bash
node --env-file=.env.local scripts/evaluer-net.mjs developpement
node --env-file=.env.local scripts/evaluer-net.mjs validation
```

Le lot de validation reste à part pendant les ajustements. Ces tests vérifient
l’interprétation du texte produit par la lecture documentaire.

Pour mesurer le modèle seul, utiliser le mode `modele` (par défaut). Le mode
`complet` mesure la chaîne utilisée dans le rapport. Elle relève le net avant
impôt sur les lignes explicites et laisse les libellés ambigus en revue manuelle.
Les temps affichés incluent l’appel à Ollama et, le cas échéant, le chargement du
modèle sur le premier cas.

```bash
node --env-file=.env.local scripts/evaluer-net.mjs developpement modele
node --env-file=.env.local scripts/evaluer-net.mjs validation complet
```

## Démo privée sur VPS

Artefacts prêts à appliquer : dossier [`deploy/`](./deploy/) (systemd, snippet
Caddy, modèle d’env) et script [`scripts/deploy-vps.sh`](./scripts/deploy-vps.sh)
(idempotent, instance `/var/www/jacques-demo` + DB `jacques_demo`). Détails et
ordre : [`deploy/README.md`](./deploy/README.md). Hostname prévu :
`jacques.versatech-dev.fr` → port local `3028`.

Basic auth est **optionnel**. Si `DEMO_ACCES_IDENTIFIANT` et `DEMO_ACCES_SECRET`
sont tous deux vides ou absents, l’URL HTTPS ouvre la démo sans identifiants.
Pour réactiver la protection : renseigner les deux variables (secret 20–128
caractères ASCII imprimables sans espace ; ex. `openssl rand -hex 24`) puis
redémarrer le service. Une seule variable renseignée ou un format invalide
bloque l’accès (503 configuration).

Lancer l’application sur une adresse locale, par exemple
`npm run start -- --hostname 127.0.0.1 --port 3035`. Faire pointer le reverse
proxy HTTPS du sous-domaine vers ce port. Utiliser une base PostgreSQL
dédiée à la démo et maintenir PostgreSQL, Ollama et le port Next.js hors
d’Internet. Utiliser uniquement l’URL HTTPS.

Avant remise, ouvrir une navigation privée et vérifier que `/` répond sans
header Authorization, puis le déroulé sur une base de démo fraîche avec des
données fictives :

1. Créer un dossier en tant que client avec une identité inventée.
2. Ajouter un bulletin fictif de décembre avec un treizième mois, puis ouvrir
   le dossier courtier et lancer l’interprétation du document.
3. Vérifier le net avant impôt et la citation de la page source, enregistrer une
   correction et rejouer le test depuis l’historique.
4. Essayer un bulletin fictif illisible ou avec deux valeurs concurrentes et
   vérifier le passage en revue manuelle.

Le périmètre prévu pour ce déploiement est une base de test contenant
uniquement des données fictives.
