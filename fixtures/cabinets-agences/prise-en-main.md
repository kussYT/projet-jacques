# Prise en main — cabinets & agences (JACQ-50)

Parcours fictif pour responsables cabinet. Aucune donnée réelle.

## Acteurs démo

1. Ouvrir **Acteur démo** et choisir un profil.
2. **Responsable · Cabinet fictif Nord** → espace **Cabinet** (fiche SIRET/ORIAS, membres, agrégats).
3. **Courtier · Nord** → **Courtier** (dossiers Nord uniquement + journal + relances).
4. **Agence Orpi A / B** → **Agence** (statuts seuls ; liens pièces → 403).
5. **Collaborateur révoqué** → tout accès refusé.
6. **Courtier · Sud** → ne voit pas les dossiers Nord (point d’arrêt inter-cabinets).

## Formation courte

- Révoquer un collaborateur sortant depuis la fiche membres.
- Réattribuer un dossier (historique conservé, ancien cabinet sans accès).
- Relancer une pièce manquante ; cocher « OCR seule » pour vérifier le blocage.
- Exporter les agrégats JSON (sans contenu de pièces).

## Données seed

Voir `scripts/seed-cabinets-agences.mjs` — dossiers Léa (Orpi A), Noah (Orpi B), Inès (Sud), demande spontanée réattribuée.
