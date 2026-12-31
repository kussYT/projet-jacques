# IA V2 · fiabilité des montants et contexte du courtier

Sur [63261cb](https://github.com/kussYT/projet-jacques/actions/runs/52998092314), la CI a exécuté le benchmark dans le job de recette. 44 cas conformes dont 21 abstentions attendues, aucun faux positif ni manque observé. Ce résultat décrit ce corpus, sans modèle génératif. Les 46 scénarios Chrome utilisent la base PostgreSQL fictive du job.

## Rejouer depuis la racine avec Node 22 et npm ci

- Tests ciblés avec `node --experimental-strip-types --test lib/preuve-montant.test.mjs lib/double-lecture.test.mjs`.
- Mode déterministe avec `node --experimental-strip-types scripts/benchmark-ia-v2.mjs`.
- Sur un poste de test isolé disposant déjà du modèle local, passer son nom en premier argument, par exemple `node --experimental-strip-types scripts/benchmark-ia-v2.mjs qwen2.5:1.5b`. Aucun téléchargement automatique du modèle. Relever le modèle exact, sa version, le matériel et l’état froid ou chaud. Les temps par cas incluent lecture et inférence. Comparer brut, valeur après contrôle, état, faux positifs et manques. Un modèle absent ou un schéma invalide fait échouer la mesure.
- Suite navigateur avec `bash scripts/run-recette-phase7.sh` uniquement sur base locale jetable. Les deux formats mobiles sont émulés, avec contrôle supplémentaire en contexte bureau.

## Ce que couvre la mesure

La vérité terrain de fixtures/ia-v2/verite.json sépare 30 textes de paie, 5 fichiers fictifs, 4 lignes bancaires et 5 questions de suivi. Le modèle optionnel intervient sur les 35 cas documentaires uniquement. Les questions du corpus testent la priorité du dialogue. Le parcours navigateur teste la réponse après sélection de Beta, la clarification entre deux prêts et la page consultée. Aucun historique envoyé au modèle.

Les PDF natifs de Camille et Jordan donnent 2 420 € et 2 200 € page 1. Le cumul de Camille de 28 930 € est testé comme mauvaise proposition. La photo, le PDF scanné et l’image floue n’établissent pas le net imposable mensuel. Une abstention sur ce champ ne valide pas les autres montants. L’OCR du benchmark utilise Tesseract français local sans les variantes de prétraitement de l’application.

Les propositions monétaires de paie et de fiscalité exigent un libellé reconnu, une période et un montant sur la même page. Les tableaux complexes ou libellés non pris en charge peuvent donc nécessiter une revue. Un écart est signalé sans remplacer la valeur du script ou une correction humaine. Les loyers, charges et prix d’acquisition restent en lecture déterministe seule. Aucune décision de crédit. Pas de mesure Ollama réelle dans ce job.
