# Recette dossiers A / B / C — Phase 7 (JACQ-66…)

Checklist **fictive** pour la recette mobile bout-en-bout.  
Scénario machine : [`scenarios.json`](./scenarios.json).  
Procédure humaine : [`docs/jacques-phase7-scenarios-abc.md`](../../docs/jacques-phase7-scenarios-abc.md).

Contrôles transverses : bon rattachement · absence de relance OCR auto · recalcul après validation humaine · **zéro pièce réelle**.

Les PDF complets A/B/C s’appuient sur les exports versionnés :

| Dossier | Sources |
|---------|---------|
| **A** | `serie-reference-2025`, `bulletins-lot2a` (13ᵉ, ambigu) |
| **B** | `preuve-clic` (Camille / Jordan), `demo-documentaire/flou.jpg` |
| **C** | `dossier-c/` (prêts Alpha/Beta, relevé, tableau) |

Seeds : `scripts/seed-preuve-clic.mjs`, `scripts/seed-dossier-c.mjs`, `scripts/seed-cabinets-agences.mjs`.

Automatisation : `bash scripts/run-recette-phase7.sh` · Playwright `e2e/recette-phase7.spec.ts`.

Anciens dossiers clients Jacques : **hors corpus** (point d’arrêt #7).
