# Fixtures Phase 6 — Cifacil / conformité (fictives)

Données **100 % inventées** pour mesurer un export de transfert et une purge.
Aucune identité, NIF ou pièce réelle. **Aucune** connexion Cifacil.

| Fichier | Usage |
|---------|--------|
| `dossier-transfert-fictif.json` | Dossier Camille Martin (fictif) — export `jacques-transfert-v1` |
| `registre-draft.json` | Registre traitements draft (exportable) |
| `prestataires.json` | Inventaire sous-traitants démo (Ollama local inclus) |

Recette : `node --test --experimental-strip-types lib/export-transfert.test.mjs lib/purge-dossier.test.mjs lib/registre-traitements.test.mjs lib/partage-bancaire.test.mjs`
