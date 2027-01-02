# Jacques · travaux restants

Une case est terminée quand son critère est démontré. Les phases peuvent se chevaucher. La démo publique reste réservée aux pièces fictives.

## Avant toute utilisation de dossiers clients

- [ ] Faire vérifier par le responsable de traitement l’inventaire et les éventuels accès historiques aux anciennes pièces signalées. Préserver les journaux, documenter son évaluation et les suites. Aucun accès aux justificatifs pour la recette.
- [ ] Séparer environnement public fictif et environnement privé. Tester connexion, MFA, expiration, retrait d’accès, invitation du co-emprunteur et changement d’appareil. Prouver le refus des pièces et des actions hors dossier, agence et cabinet, même par URL directe. Les rôles simulés ne suffisent pas.
- [ ] Faire valider finalités, base légale, information, droits, durée par catégorie, prestataires IA, transferts et besoin d’AIPD avec le référent conformité. Tester purge, restauration, chiffrement et procédure d’incident. Faire auditer avant pilote.

## Démo et qualification fonctionnelle

- [ ] 1–7 · Compléter les parcours A/B/C avec dépôt intégral depuis zéro, sans données préchargées. Vérifier les dates civiles au changement d’année, avis commun déposé une fois, compte joint, contrat si ancienneté insuffisante et affectation du tableau au bon crédit.
- [ ] 8 · Constituer des spécimens non personnels annotés, plusieurs mises en page par famille. Paie, fiscalité, relevés, identité recto verso, domicile, contrat, compromis, prêts. Tester PDF texte et scanné, photos tournées, floues et partielles. Mesurer erreurs, abstentions et temps par champ, page et personne.
- [ ] 9 · Faire trancher la ligne fiscale, décembre et primes, les douze mois révolus, les fonctionnaires sans date et la distinction net versé / imposable. Recalcul après correction et rechargement. Interdire tout double comptage du revenu du foyer.
- [ ] 10 · Vérifier débits et crédits inversés, opérations sur plusieurs lignes, coûts d’intervention et libellés bancaires variés. Tester deux échéances proches, un tableau unique, suppression des faux positifs et complément ciblé. Aucune conclusion de fraude.
- [ ] 11 · Comparer OCR seul et double lecture Ollama locale sur le même corpus. Contrôler délais, indisponibilité, montants inventés, sources cliquables et refus de répondre sans preuve. Aucun avis automatique d’octroi.
- [ ] 12 · Vérifier synthèse et PDF multipage au bureau. Calcul sans taux par défaut, hypothèses explicites si taux saisi. PTZ et frais à qualifier séparément.
- [ ] 13 · Valider brouillons, historique, annulation et arrêt des relances après réception. Tester messagerie, SMS et calendrier en environnement de test sans envoi réel.
- [ ] 14 · Confirmer avec le siège les possibilités Cifacil / Ymanci, mandat et export. Tester le transfert autorisé sur bac à sable ou conserver un export manuel contrôlé.
- [ ] 15 · Tester attribution par lien agence, dossier spontané sans destinataire et conflits. L’agence ne voit que les étapes autorisées de ses dossiers. Journaliser les changements et vérifier les droits des collaborateurs.
- [ ] 16 · Recette Safari iPhone et Android physiques, appareil photo, reprise réseau, ergonomie et accessibilité. Décider ensuite si publication native nécessaire.
- [ ] 17 · Chronométrer le gain courtier et mesurer le coût par dossier ouvert puis finalisé, support compris. Comparer abonnement et tarif au dossier, faire valider le modèle de rémunération avant facturation.

## Rejouer les deux spécimens publics

Sur une base jetable, avec RECETTE_BASE_URL sur 127.0.0.1, placer les deux fichiers hors dépôt. Définir RECETTE_SPECIMENS sur ce répertoire puis lancer Playwright avec e2e/specimens.spec.ts. Les empreintes sont vérifiées avant dépôt. Sans cette variable ce scénario supplémentaire est absent de la suite.

- [form.pdf · déclaration 2042 vierge](https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2025/pdf_som/2042.pdf)
- [releve.png · miniature pédagogique](https://www.lafinancepourtous.com/wp-content/thumbnails/uploads/2016/01/releve_bancaire_460-tt-width-460-height-630-fill-0-crop-1-bgcolor-ffffff.png)

Ces deux contrôles portent sur les erreurs de pièces. Ils ne mesurent pas la précision de l’extraction de revenus.

## Contrôles supplémentaires réalisés · phases 8 à 10

- [x] Distinguer les libellés de paie « net fiscal mensuel », « net imposable annuel » et « cumul net imposable » dans les exemples annotés. Laisser un montant contradictoire à vérifier.
- [x] Afficher la base de calcul du foyer après correction et rechargement. Tester 2 430 € + 2 201 € puis 2 430 € + 2 202 €. Conserver le signalement de vérification partielle.
- [x] Tester les dates avec points et un montant sur la ligne suivante, les commissions sans « d’ », les montants multiples et le débit de paie explicite.
- [x] Proposer un rapprochement au courtier sans modifier le prêt. Couvrir les références préfixes et contradictoires dans les tests unitaires et le dossier sans prêt enregistré dans le navigateur.
- [ ] Vérifier de bout en bout le rapprochement sur prêts enregistrés depuis un dépôt client neuf, avec confirmation ou rejet persistants. Vérifier les colonnes débit/crédit sans signe. Le parcours C utilise encore des prêts préparés.
