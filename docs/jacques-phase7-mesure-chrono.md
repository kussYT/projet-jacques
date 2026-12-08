# Phase 7 — Mesure chrono vs travail actuel (JACQ-67)

**Rôle** : Jacques (remplit) · Marius (observe / consolide).  
**Règle** : **aucun chiffre inventé** dans ce document — seules la méthode et la grille.  
**Corpus** : dossiers **fictifs** A / B / C uniquement. Ne pas chronométrer sur dossiers clients réels.

---

## Objectif

Mesurer le temps jusqu’à un dossier **vérifié** (preuves rétrovables, corrections humaines, statut clair), vs le parcours actuel hors outil (appels, relances, ressaisies).

Proposition de seuil à **tester** (pas validée) : −30 % du temps médian **sans hausse** des erreurs finales.  
Ne **pas** assimiler le 12/12 série de référence à une fiabilité production.

---

## Méthode

1. Choisir 3 dossiers fictifs alignés A / B / C (mêmes pièces que la recette).
2. Pour chaque dossier, deux passes séparées dans le temps :
   - **Baseline** : méthode actuelle de Jacques (hors démo), sur les **mêmes** pièces fictives imprimées / PDF locaux.
   - **Avec outil** : parcours client → dépôt → revue courtier sur `127.0.0.1` (jamais VPS pour chrono métier).
3. Chronométrer les segments listés ci-dessous (montre / feuille). Arrêt = « dossier vérifié » défini en bas.
4. Noter erreurs finales (mauvais titulaire, mauvais prêt, montant faux retenu, relance injustifiée).
5. Calculer médiane baseline vs médiane outil **après** les 3 dossiers. Ne pas extrapoler.

### Définition « dossier vérifié »

- Titulaires / prêts rattachés correctement  
- Au moins une preuve ouverte au clic pour un montant retenu  
- Corrections humaines enregistrées si besoin  
- Statut courtier cohérent (pas « validé » si pièce critique manquante)  
- Zéro point d’arrêt p.21 rouge

---

## Segments à chronométrer

| Code | Segment | Baseline (min) | Avec outil (min) | Notes |
|------|---------|----------------:|-----------------:|-------|
| S1 | Ouverture / invitation / prise en main | | | |
| S2 | Collecte / dépôt pièces | | | |
| S3 | Lecture / extraction (hors IA cloud) | | | |
| S4 | Appels / messages client | | | |
| S5 | Relances | | | |
| S6 | Ressaisies / corrections | | | |
| S7 | Preuve / rattachement | | | |
| S8 | Simulation / synthèse | | | |
| **T** | **Total jusqu’à vérifié** | | | Somme ou chrono unique |

Compteurs annexes (entiers, pas de montants métier) :

| Compteur | Baseline | Avec outil |
|----------|---------:|-----------:|
| Appels | | |
| Relances envoyées | | |
| Relances bloquées OCR | | |
| Ressaisies manuelles | | |
| Erreurs finales détectées | | |

---

## Grille par dossier (à remplir)

### Dossier A

| Champ | Valeur |
|-------|--------|
| Date / fuseau | |
| Opérateur | Jacques |
| T baseline (min) | |
| T outil (min) | |
| Erreurs finales | |
| Commentaire | |

### Dossier B

| Champ | Valeur |
|-------|--------|
| Date / fuseau | |
| Opérateur | Jacques |
| T baseline (min) | |
| T outil (min) | |
| Erreurs finales | |
| Commentaire | |

### Dossier C

| Champ | Valeur |
|-------|--------|
| Date / fuseau | |
| Opérateur | Jacques |
| T baseline (min) | |
| T outil (min) | |
| Erreurs finales | |
| Commentaire | |

### Synthèse (après mesures réelles)

| Indicateur | Résultat |
|------------|----------|
| Médiane baseline | _à calculer_ |
| Médiane outil | _à calculer_ |
| Δ % | _à calculer_ |
| Erreurs finales Δ | _à calculer_ |
| Seuil −30 % atteint ? | ☐ oui ☐ non ☐ non mesuré |

---

## Instrumentation technique (préparation)

- Journal dossier (`dossier_journal`) : timestamps d’événements déjà présents — utile pour segments outil **après** export manuel.  
- Playwright Phase 7 : temps de parcours UI automatisé = **proxy technique**, **pas** substitut au chrono Jacques.  
- Ne jamais logger de PII réelle ; fixtures fictives seulement.

---

## Stop

Si un point d’arrêt p.21 est rouge pendant la mesure : **interrompre**, noter le point, ne pas publier de Δ %.
