# Démo documentaire — cas mixtes (fictifs) — JACQ-16

Lot **Alex Moreau** / **2025** pour rejouer doublon, nom différent, complément, scan, photo, illisible.

## Fichiers

| Fichier | Cas |
|---------|-----|
| `identite-analyse.png` | Identité OCR |
| `exercice-2025.pdf` | Mars manquant · **doublon avril** · déc. **CAMILLE MARTIN** |
| `completer.pdf` | Complément mars + décembre Moreau |
| `octobre.jpg` | Photo → OCR |
| `novembre-scan.pdf` | PDF scanné → OCR |
| `flou.jpg` | Illisible (OCR sans nets) |
| `avis-fictif-nouveau.pdf` | Fiscal RFR 28 860,00 € |
| `verite.json` | Montants / états observés JACQ-15 (pas d’invention) |

## Charger (mise au point UI)

1. Démo locale (`start-db.sh` + `npm run dev`)
2. Client : dossier fictif Alex Moreau, lot 2025
3. Déposer **tous** les fichiers ci-dessus dans l’analyse documentaire (identité + bulletins + fiscal)
4. Courtier : vérifier couverture ≈ **10 mois lus sur 12**, avril **Doublon**, décembre **À vérifier**

## Validation attendue (checklist)

Voir `verite.json` → `couverture_attendue_apres_complement`.  
OCR dépend de Tesseract local : légère variance possible sur photos ; les PDF texte (`exercice`, `completer`, avis) sont déterministes.

Séparé de la série propre `fixtures/serie-reference-2025/` (12/12 nets versés).
