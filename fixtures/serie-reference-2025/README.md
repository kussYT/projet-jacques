# Série de référence 2025 (fictive) — JACQ-16

Spécimen **Alex Moreau** / année **2025** : 12 bulletins texte extractible + identité OCR.

## Fichiers

| Fichier | Rôle |
|---------|------|
| `douze-mois.pdf` | 12 pages, une par mois |
| `identite-analyse.png` | Pièce d’identité fictive (OCR) |
| `verite.json` | Vérité **`netVerse`** (centimes) + pages — table JACQ-15, **aucune invention** |

Libellé PDF : `NET A PAYER` → champ app `netVerse`.  
`netAvantImpot` est **absent** de ce PDF (`null` dans `verite.json`).

## Charger dans la démo locale

1. `bash scripts/start-db.sh` puis `npm run dev`
2. Espace **Client** : créer un dossier fictif « Alex Moreau », année lot 2025
3. **Analyse des justificatifs** : déposer `identite-analyse.png` + `douze-mois.pdf`
4. Espace **Courtier** : attendre **12 mois lus sur 12**, identité concordante

## Valider sans UI (mise au point ≠ validation)

```bash
# Validation seule — compare PDF ↔ verite.json (pas d’écriture DB)
node scripts/valider-serie-reference.mjs
```

Ne pas confondre avec `fixtures/bulletins-lot2a/` (Alex Martin, 3 cas Interpréter).
