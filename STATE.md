# Recette fictive Jacques · JACQ-97 / JACQ-74

Base a6e1df2. Démo ouverte, rôles simulés. Le suivi créé dans ce navigateur dépend d’un cookie de session par dossier. Les anciens liens seuls ne suffisent plus. Prévoir une reprise contrôlée avant usage multi-appareils.

## Rejouer sur PostgreSQL jetable

Utiliser exclusivement une base locale dédiée et les spécimens du dépôt. Lancer le script scripts/run-recette-phase7.sh avec DATABASE_URL locale et Chrome, puis les tests Node de lib et des gardes. Recette locale effectuée avec Chromium, Next en mode production et PostgreSQL isolé.

- A · CDI, trois mois civils + décembre dédoublonné. Sans taux, vérifier le budget mensuel. Déposer un bulletin et lancer l’analyse sans le sélectionner à nouveau. Tester séparément les PDF simple, 13e mois et montant ambigu.
- B · Deux déclarants, fonction publique, avis séparés puis communs, deux comptes personnels pour le premier, un pour le second et un joint. Vérifier le suivi, le flou sans demande automatique et la preuve de janvier du co-emprunteur. Corriger, recharger, vérifier le statut partiel.
- C · Contrôler les deux prêts et la demande ouverte pour le seul échéancier manquant. Aucun envoi externe.

## Limites

Le taux d’effort reste indicatif. Faire arbitrer le cumul annuel, les primes, les périodes partielles et les justificatifs sans date. Les propositions OCR demandent une revue humaine. Safari physique, Ollama et instance distante non vérifiés. La sélection libre d’acteur rend cette démo exclusivement fictive. Vérifier le contenu de l’environnement avant toute présentation publique.

Résultats locaux : build, lint, typecheck et diff --check réussis. 184 tests Node et 22 exécutions Playwright réussis. Formats mobiles émulés, fenêtre courtier élargie à 1440 × 960. Le contrôle de lecture refuse l’agence et le second cabinet, puis exige une réponse positive du cabinet prévu.

## Suite de la PR 25 · phases 8 à 17

Sur un dossier fictif neuf, déposer fixtures/dossier-c/releve-janvier-2026.pdf dans le premier relevé, puis lancer l’analyse dans le suivi. Choisir le courtier du cabinet destinataire et ouvrir le dossier. Demander « Quels crédits apparaissent ? ». Contrôler chaque proposition sur la page source. Tester le brouillon, le rappel et le mode impression.

- 8–10. Les opérations sont des indices. La récurrence exige référence explicite, rôle et montant identiques, sur plusieurs mois. Une réanalyse est nécessaire pour les anciennes pages sans opérations. Le rapprochement salarial exige un compte individuel, un titulaire concordant et un mois identique. Un écart appelle une relecture. Le contrôle des adresses et la qualification sur plusieurs banques restent ouverts.
- 11–14. Synthèse, recherche parmi trois rubriques, impression navigateur, brouillons et rappel local. Sans Ollama, recherche par mots clés. L’IA optionnelle classe uniquement la question. Pas de connexion à Cifacil ou à une messagerie externe.
- 15–16. Journal restreint et séparation des agences en mode simulé. Le manifeste prépare le lancement mobile web. Authentification professionnelle, conformité, Safari physique et boutiques restent à traiter.
- 17. Exemple interne : node scripts/economie-demo.mjs 10 100 20 3 200. Arguments mensuels : cabinets, dossiers ouverts, finalisés, coût unitaire et frais fixes. Les montants sont des hypothèses. Aucune facturation.

Tests locaux sur base jetable : 188 tests Node, compilation, lint et typage réussis. Ollama indisponible. Aucune qualification sur données réelles.

## Contrôle des spécimens Internet

La déclaration 2042 à la place de l’avis doit rester en lecture manuelle, sans extraction fiscale. La miniature bancaire doit déclencher un signalement de lisibilité. Le test supplémentaire vérifie les empreintes des fichiers, le parcours client → courtier et la génération d’un PDF. Voir TASKS.md pour les sources et les critères restants. 189 tests Node réussis. Aucun document de client utilisé. Aucune mise en production.

## Phases 8 à 10 · synthèse et contrôles

Les corrections modifient la base de calcul de la synthèse. Le scénario B contrôle le total exact après rechargement (4 631 € et 4 632 €) et la mention de vérification partielle. Les rapprochements proposés n’écrivent rien en base. Les tests de lib/controle-montants.test.mjs utilisent les fonctions applicatives avec texte fictif, sans mesurer la qualité OCR. Le corpus de formats reste à élargir. Aucun dossier réel ni changement VPS.

## Phase 11 · assistant courtier

Ollama 0.40.26 sur CPU, qwen2.5:0.5b, boucle locale uniquement. Le modèle classe les questions et les réponses sont assemblées à partir des données du dossier. Sans modèle, les mots-clés restent utilisables. Le test B avec RECETTE_IA=1 vérifie le classement IA des salaires, la correction humaine, la preuve, les pièces manquantes et l’abstention sur une demande de décision. Deux passages Chromium avec modèle, huit parcours ciblés sans modèle, 203 tests Node réussis.

Contre-lecture de texte fictif en 4,325 s sur un seul bulletin. Le modèle a confondu montants et unités et proposé « Salaire » comme titulaire. Désormais, une valeur IA seule reste une suggestion, sans compléter la page. Les anciennes analyses ne sont pas retraitées. Ne pas activer ce modèle pour une extraction autonome. Aucun transfert de justificatif à un service distant. Pas de déploiement.
