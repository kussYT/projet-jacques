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
