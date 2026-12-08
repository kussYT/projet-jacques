# Recette dossiers A / B / C (roadmap p.21) — JACQ-16

Checklist **fictive** pour constituer le corpus de démonstration.  
Les PDF complets A/B/C ne sont **pas** tous générés ici : on versionne d’abord les exports Phase 1 (`serie-reference-2025`, `demo-documentaire`, `bulletins-lot2a`) et on pointe les trous.

Contrôles transverses (tous dossiers) : bon rattachement · absence de relance OCR auto · recalcul après validation humaine · **zéro pièce réelle**.

---

## Dossier A — salarié + décembre

| Élément | Statut | Source / action |
|---------|--------|-----------------|
| Un salarié fictif | Partiel | Titulaire **Alex Moreau** (série / démo) ou **Alex Martin** (lot2a) |
| Décembre + trois derniers bulletins | À assembler | `serie-reference-2025` p.10–12 +/ou lot2a |
| Chevauchement décembre | À créer | 2 pages décembre concurrentes (piste : `exercice` déc. + `completer` déc.) |
| Une prime / 13ᵉ mois | Dispo | `fixtures/bulletins-lot2a/bulletin-fictif-13e-mois.pdf` (Martin) — **réécrire Moreau** ou documenter titulaire distinct |
| Un net ambigu | Dispo | `fixtures/bulletins-lot2a/bulletin-fictif-ambigu.pdf` |
| **Contrôle** : bon rattachement bulletin ; valeur retenue claire | — | Pas d’invention sur ambigu |

**Mise au point** : coller pièces existantes dans un dossier UI.  
**Validation** : checklist ci-dessus + montants `verite.json` des fixtures utilisées (pas de nouveaux montants inventés).

---

## Dossier B — co-emprunteurs

| Élément | Statut | Source / action |
|---------|--------|-----------------|
| Co-emprunteurs | À créer | Deux identités fictives (pas encore de PDF dédié) |
| Fonctionnaire sans date | À créer | Situation « fonctionnaire » sans début CDI |
| Avis commun | Partiel | Réutiliser structure `avis-fictif-nouveau.pdf` (adapter libellés) |
| Différence de prénom | Partiel | Même logique que `CAMILLE MARTIN` vs Moreau dans `exercice-2025.pdf` |
| Photo floue | Dispo | `fixtures/demo-documentaire/flou.jpg` |
| **Contrôle** : pas de relance OCR ; abstention / correction humaine | — | |

---

## Dossier C — deux prêts proches

| Élément | Statut | Source / action |
|---------|--------|-----------------|
| Deux prêts proches | **Dispo** | `fixtures/dossier-c/` — P-ALPHA-8841 (852,40 €) / P-BETA-8842 (868,90 €) |
| Échéances répétées | **Dispo** | `releve-janvier-2026.pdf` (ECH PRÊT ×3 + BPPF + commission) |
| Un tableau reçu | **Dispo** | `tableau-pret-alpha.pdf` ; Beta → demande ouverte |
| **Contrôle** : bon rattachement prêt ; pas de fusion silencieuse | — | Seed `scripts/seed-dossier-c.mjs` · UI courtier section crédits |

---

## Séparation scripts

| Phase | Où |
|-------|-----|
| Mise au point (générer / régénérer PDF texte) | `scripts/generer-bulletins-lot2a.py` (lot2a) ; futurs générateurs A/B/C **à part** |
| Validation déterministe série 12/12 | `scripts/valider-serie-reference.mjs` |
| Validation UI / OCR cas mixtes | Checklist manuelle `demo-documentaire/README.md` + `verite.json` |

Anciens dossiers clients Jacques : **hors corpus** (point d’arrêt roadmap).
