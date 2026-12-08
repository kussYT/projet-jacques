# Phase 7 — Économie par canal (JACQ-69)

**Rôle** : Marius produit (arbitrage) · Jacques (volumes observés éventuels).  
**Règle** : **hypothèses écrites**, **pas d’engagements**, **pas de chiffres inventés**.  
Les cellules numériques restent vides jusqu’à mesure réelle.

---

## Canaux à comptabiliser

| Canal / poste | Unité | Hypothèse (texte) | Mesure à faire | Valeur |
|---------------|-------|-------------------|----------------|--------|
| Dossiers ouverts | n | Démo / pilote fictif seulement pour l’instant | Compter sur période définie | |
| Dossiers finalisés (vérifiés) | n | Définition = « dossier vérifié » chrono JACQ-67 | Idem | |
| Revenu facturable | € | Modèle non choisi | Après essai payant éventuel | |
| Support | h | Charge humaine support | Journal support | |
| Lecture / OCR local | h machine | Ollama local uniquement | Logs VM isolée | |
| Messages (mail/SMS) | n | Canaux démo non branchés prod | Compter envois planifiés | |
| Stockage pièces | Go | Fixtures + futurs plafonds | Quota VPS **si** autorisé Marius | |
| Acquisition | € / lead | Hors scope tant que marque non testée | Landing JACQ-70 | |

---

## Modèles tarifaires à tester (qualitatif)

| Modèle | Description | Conditions d’essai | Décision |
|--------|-------------|--------------------|----------|
| Abo + volume inclus | Forfait mensuel + N dossiers | Après go conformité Phase 6 | ☐ ouvert |
| Paiement au succès | Facturation à dossier finalisé | Définir « succès » sans ambiguïté | ☐ ouvert |
| Mixte | Abo bas + succès | Complexité support | ☐ ouvert |

**Arbitrage** : à documenter **après** mesures chrono (JACQ-67) et avant tout prix annoncé. Aucun prix dans ce fichier.

---

## Hypothèses (non validées)

1. H-éco-1 — Le canal principal reste le cabinet courtier (pas l’agence pour les pièces).  
2. H-éco-2 — L’OCR / IA reste **locale** ; coût cloud IA = 0 par design Phase 6.  
3. H-éco-3 — Les coûts fixes (hébergement, support, conformité) doivent être couverts par la contribution **après acquisition** avant extension nationale (stop roadmap Phase 7).  
4. H-éco-4 — Les volumes issus de la famille / réseau proche ne valident pas un modèle national.

---

## Stop

Si contribution après acquisition **non soutenable** (à établir avec mesures réelles) : **pas d’extension** (roadmap Phase 7).
