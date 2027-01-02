# Épure · reprise de la recette du 31 décembre

Branche feat/jacq-97-parcours-courtier, PR 26. Référence Jarvis 459015b, RAPPORT-COMPLET.md et BUGS.md. Démo fictive uniquement.

## Preuves intermédiaires

- [Premier passage](https://github.com/kussYT/projet-jacques/actions/runs/52955089709) sur bd0f26c. Reprise et largeur 1366 réussies, 34/36 en navigateur. Le rafraîchissement seul ne conservait pas Messages.
- [Deuxième recette navigateur](https://github.com/kussYT/projet-jacques/actions/runs/52955743291) sur 509c21a. Lint, types, build, 140 métier et 68 garde-fous réussis. 38/40 Chrome, dont les 34 tests historiques. Deux échecs du nouveau sélecteur de progression qui ciblait aussi la capacité mensuelle. Le journal montre bien 1 sur 12. Ciblage limité ensuite à la section pièces.
- Résultat du dernier commit dans les vérifications de la PR. Rejouer sur base locale isolée avec bash scripts/run-recette-phase7.sh, Chrome et PostgreSQL installés. Ne jamais utiliser un stockage partagé ou des dossiers réels.

## Parcours et limites

- CLIENT-01/02/03. Type de bien dans le brouillon, fichiers en mémoire uniquement, avertissement natif avant déchargement si le navigateur le permet. Messages conserve son onglet et recharge le journal.
- CLIENT-04. Doublons par contenu, contrôle serveur avant insertion. Comptage des dépôts distinct du contrôle. Signalement heuristique de certaines rubriques sur la première page PDF texte au dépôt. L’analyse approfondie reste séparée pour les titulaires et périodes. Aucun contrôle exhaustif d’authenticité. Les pièces signalées demandent confirmation humaine pour valider la pré-étude.
- IA-01 à 04. Assistant fondé sur les données structurées du dossier et les opérations lues. Sources, crédits enregistrés et détections distincts. Absence de données explicitée. Pas de décision de financement. Pas de mesure Ollama.
- COUR-01/02. Créer une invitation côté courtier puis ouvrir le lien dans une session client séparée. Choix de démo de 24 h à usage unique et destinataire verrouillé. Vérifier la réception, commencer l’examen, contrôler les pièces, valider, attendre le rafraîchissement dans la session visible (15 s). Les images synthétiques du test de synchronisation prouvent le transport et les statuts, pas la pertinence métier. Aucun envoi ni synchronisation externe d’agenda.
- VIS-01/02/03. Accueil dans la largeur du contenu, bascule intégrée à la navigation, menu compact. Refaire une passe visuelle de la preuve et du clavier mobile dans Safari réel. Les tests Chrome émulent les formats iPhone et Pixel.

La démo ouverte n’est pas un environnement pour des données réelles. Aucun déploiement, aucune fusion, aucun contact client.
