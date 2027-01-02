# Recette du dossier fictif
J1 · Sur 6617c88, la recette indépendante Chrome a accepté les quatre PDF du kit, mais le sélecteur était caché et la transmission hors champ. Le serveur conserve les identifiants après vérification SHA-256. Sélecteur direct, réception locale, synchronisation de la session active toutes les 4,5 s. Les PDF étrangers restent refusés.
Les versions privées 459015b, a3ae113 et 6617c88 conservent PreuvePanneau dans app/courtier/page.tsx. Le composant public utilisait des ancres et target=_blank. Le dossier du 7 décembre exige la preuve du salaire de janvier et la main du courtier.

J2 · Onglets par tâche. Le lecteur rend les pages depuis les octets du kit vérifiés avec PDF.js, en mémoire, et exige la présence de la pièce dans la session. Une source ouvre le panneau dans le dossier. La version publique ne réalise aucune extraction.

J3 · Avis humain versionné et tracé. Les motifs sont prédéfinis et les charges fictives. Le montant de janvier ou décembre est choisi sur le bulletin, sans additionner le cumul ni le RFR. Deux bulletins pour le scénario solo simplifié, quatre documents pour le couple. Aucun modèle de décision.

J4 · scripts/dossier-ui.mjs lance des navigateurs séparés par contexte. Les vidéos et tests de mouvement complètent les captures de ce test. Les assertions échouent en cas de défaut.
| Attendu | Vérification | Limite |
|---|---|---|
| Transmission | Sélecteur, mauvais PDF, un puis trois spécimens, invitation et complément | Dialogue OS automatisé |
| Contrôle | Lecteur, zoom, source de janvier, retour, six vues | PDF du catalogue seulement |
| Conclusion | Comparer deux bases, avis puis révision, rechargement, dossier neuf et invitation expirée | Motifs prédéfinis, pas d’envoi externe |
| Hors kit | scripts/run-recette-phase7.sh et benchmark-ia-v2.mjs | Isolé de la démo, pas d’Ollama public |
| Réseau | scripts/recette-publique.mjs, scripts/recette-mobile.mjs | Agence sans pièces, cabinet simulé |

Pour une recette avec PDF synthétiques libres, prévoir une instance distincte sous authentification, un stockage temporaire et une base de test sans import, avec accès courtier et client séparés. Ne jamais exposer ce service derrière le chemin public. Le contrat manquant ciblé, la photo floue et le rapprochement de deux prêts du dossier du 7 décembre ne peuvent être démontrés avec ces quatre PDF.

## Packaging de la démo publique

- Utiliser Node 22 à jour sur la cible, depuis le commit entier avec package-lock.json. Lancer npm ci --include=dev --include=optional sur la cible. Ne jamais copier node_modules de Windows vers Linux ou WSL. Les paquets natifs @napi-rs/canvas dépendent de la plateforme et de la libc.
- Conserver pdfjs-dist/legacy/build, pdfjs-dist/standard_fonts et le paquet natif sélectionné par npm, ainsi que TypeScript, React et les ressources du projet. La résolution des polices part du paquet installé et normalise les séparateurs pour PDF.js.
- Contrôle avant publication sur une machine de recette avec Chrome installé et sans DATABASE_URL : npm ls pdfjs-dist @napi-rs/canvas puis node scripts/verifier-rendu.mjs. Le script démarre sur loopback. Quatre PDF inchangés, deux pages Helvetica construites en mémoire et contrôle graphique du lecteur, sans ajout au catalogue. Le scénario deux pages utilise une interception Playwright locale après lecture réelle de la première pièce.
- Lancer uniquement le service public isolé décrit dans DEMO-PUBLIQUE.md. Le proxy doit conserver les cookies sur /apercu/ et ne jamais mettre ces réponses en cache. Les versions de l’interface et du service doivent correspondre, car X-Avis exige désormais un motif distinct et limité à quatre choix. Un changement de processus réinitialise les sessions fictives.
