# Phase 7 — Scénarios de recette A / B / C (JACQ-66)

**Statut** : préparation recette — **sans pilote réel**, **données fictives uniquement**.  
**Source** : roadmap p.21 · Lot 08 §54.  
**Environnement** : VM isolée locale (`127.0.0.1`) — **pas** la démo VPS publique, **pas** d’IA externe, **pas** d’API Cifacil.

Contrôles transverses (tous dossiers) :

1. Bon rattachement (titulaire / prêt)
2. Absence de relance OCR automatique
3. Recalcul après validation humaine

---

## Prérequis

```bash
npm ci
bash scripts/start-db.sh
export DATABASE_URL='postgresql://jacques:jacques_local@127.0.0.1:55432/projet_jacques'
# Ne pas renseigner DEMO_ACCES_* (démo ouverte)
node scripts/seed-cabinets-agences.mjs
node scripts/seed-preuve-clic.mjs   # dossiers A/B (preuves + co-emprunteurs)
node scripts/seed-dossier-c.mjs    # crédits proches
npm run dev                        # http://127.0.0.1:3000
```

Automatisé : `bash scripts/run-recette-phase7.sh` (unitaires + Playwright mobile).

Fixtures checklist : `fixtures/recette-abc/`.

---

## Parcours mobile — client puis courtier

Viewport cible : **390×844** (iPhone) et **412×915** (Pixel). Web responsive — pas d’app store.

### Client (téléphone)

| # | Étape | Attendu |
|---|-------|---------|
| C1 | `/` → **Créer un dossier** | Accueil lisible, CTA visibles sans zoom |
| C2 | Formulaire projet + noms fictifs + cabinet destinataire | Brouillon « Reprendre » OK |
| C3 | Co-emprunteur si dossier B | Deux rôles distincts |
| C4 | Dépôt pièces **fictives** PDF/JPEG | Hash anti-doublon ; motif lisibilité si flou |
| C5 | Suivi statut | Pas de fuite vers autre cabinet |

### Courtier (téléphone)

| # | Étape | Attendu |
|---|-------|---------|
| K1 | `/demo-acteur` → courtier-nord | Acteur fictif |
| K2 | `/courtier` ouvrir dossier | Liste filtrée cabinet |
| K3 | Clic salaire / échéance → panneau preuve | Bonne pièce + page |
| K4 | Correction / illisible | Historique `revues_net` ; pas d’effacement au rejeu |
| K5 | Recalcul pré-étude | Valeur retenue claire |
| K6 | Relance | OCR seul **bloqué** ; pas de doublon |
| K7 | Simulation (dossier C) | Alerte endettement / reste si critique — **jamais silencieuse** |

---

## Dossier A — salarié + décembre

| Élément | Fixture / action | Contrôle |
|---------|------------------|----------|
| Un salarié | Alex Moreau (`serie-reference-2025`) ou Alex Martin (`bulletins-lot2a`) | Rôle emprunteur |
| Décembre + 3 derniers | Assembler série / lot2a | Mois attendus listés |
| Chevauchement décembre | Deux pages concurrentes | Valeur retenue **humaine** claire |
| Une prime / 13ᵉ | `bulletin-fictif-13e-mois.pdf` | Pas d’invention montant |
| Net ambigu | `bulletin-fictif-ambigu.pdf` | Abstention ou correction |

**Succès** : bon rattachement bulletin ; montant retenu explicite après validation humaine.

---

## Dossier B — co-emprunteurs

| Élément | Fixture / action | Contrôle |
|---------|------------------|----------|
| Co-emprunteurs | Camille Martin + Jordan Leroy (`preuve-clic`) | Rôles séparés |
| Avis commun | `avis-commun-2024.pdf` | Une fois, rôle `commun` |
| Différence de prénom | Titulaires distincts sur bulletins | Pas de mélange Camille ↔ Jordan |
| Photo floue | `demo-documentaire/flou.jpg` | `motif_lisibilite` ; **pas** de relance OCR |
| Fonctionnaire sans date | Situation à documenter en UI | Demande contrat / abstention — pas d’invention |

**Succès** : pas de relance OCR ; abstention / correction humaine ; clic janvier co → `jordan-2026-01.pdf`.

---

## Dossier C — deux prêts proches

| Élément | Fixture | Contrôle |
|---------|---------|----------|
| P-ALPHA-8841 / P-BETA-8842 | `fixtures/dossier-c/` | Montants proches, codes distincts |
| Échéances répétées | `releve-janvier-2026.pdf` | Rattachement manuel si ambigu |
| Tableau Alpha reçu | `tableau-pret-alpha.pdf` | Preuve au clic |
| Tableau Beta manquant | demande ouverte | Pas de fusion silencieuse |
| Commission / BPPF | seed | Décision courtier explicite |

**Succès** : bon rattachement prêt ; alertes visibles ; simulation versionnée (taux = hypothèse).

---

## Points d’arrêt p.21 — checklist bloquante

| # | Point | Comment vérifier | Verdict préparation |
|---|-------|------------------|---------------------|
| 1 | Accès autre cabinet / pièce depuis agence | Acteur sud sur dossier nord ; acteur agence → `/piece/…` = 403 | À rejouer (auto + manuel) |
| 2 | Mauvais titulaire retenu | Preuve janvier co ≠ Camille | À rejouer |
| 3 | Erreur financière critique silencieuse | Simulation endettement > 50 % ou reste < 0 → alerte UI | Couvert code `alerteFinanciereCritique` |
| 4 | Doublons de relance | Deux relances même pièce | Couvert `detecterDoublonRelance` |
| 5 | Impossible corriger / retrouver preuve | Correction + panneau preuve | À rejouer |
| 6 | Avant pilote réel : autorisations / hébergement / accès / purge | Phase 6 JACQ-65 | **NO-GO** (ouvert) |
| 7 | Anciens dossiers clients Jacques | Hors corpus | **Hors scope** — ne jamais charger |

Un point rouge = **arrêt** de la recette d’extension (pas d’essai payant).

---

## Hors scope cette passe

- Pilote réel / comptes Jacques réels  
- Déploiement VPS  
- Intégration API Cifacil  
- Chiffres métier inventés (chrono / Kiilt / canaux → grilles à remplir)
