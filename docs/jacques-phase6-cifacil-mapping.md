# Jacques — Phase 6 · Mapping champs réseau → Cifacil (JACQ-51)

**Statut** : brouillon d’observation — **non validé** par Jacques / siège.  
**Date** : 2026-12-08 (Europe/Paris)  
**Sources** : film / dossier 7 déc. §07 · §39 · notes Phase 2 JACQ-19 · H-cif  
**Contrainte** : **aucune** intégration API Cifacil ; données **fictives** uniquement ; pas de secret / URL démo.

Légende Obs. : **V** = vu film/dossier · **?** = à confirmer avec Jacques · **Siège** = hors démo.

## Tableau de mapping (dossier fictif type A)

| Zone | Champ Jacques (source) | Champ Cifacil observé / déduit | Oblig. ? | Qui saisit | Gap ressaisie | Obs. |
|------|------------------------|--------------------------------|----------|------------|---------------|------|
| Identité | Civilité / nom / prénom | Fiche personne — identité | ? | Courtier | Copie manuelle | V |
| Identité | Date naissance / nationalité | Onglets identité | ? | Courtier | Manuelle | ? |
| Identité | Adresse / CP | Préférences / contact | ? | Courtier | Manuelle | V |
| Identité | Consentements / cases | Cases autorisation UI | ? | Courtier | **Ne pas** recopier auto | V |
| Famille | Situation / co-emprunteur | Fiche(s) personnes liées | ? | Courtier | Deux fiches | ? |
| Fiscalité | Avis — revenus globaux (H) | Zone fiscale (libellé ?) | ? | Courtier | Montant + année + déclarant | V/H |
| Emploi | Employeur / SIRET / contrat | Emploi / revenus | ? | Courtier | + date embauche | ? |
| Revenus | Net imposable mensuel validé | Revenu retenu | ? | Courtier | Après revue humaine | V |
| Revenus | Cumul annuel bulletin | Contrôle | ? | Courtier | Cumul partiel à signaler | V |
| Prêt | Encours / mensualité / capital | Plan de financement | ? | Courtier | Deux prêts proches = alerte | V |
| Banque | IBAN / domiciliation | Banque (si saisi) | ? | Courtier | Hors export minimal | ? |
| Frais / apport | Apport, frais notaire (simul.) | Plan financement | ? | Courtier | Hypothèses marquées | ? |
| Pièces | Liste classée (type, personne, mois) | Annexe mandat / pièces | V | Client→courtier | Noms fichiers ≠ slots | V |
| Pièces | Bulletin déc. N−1 + 3 derniers | Exigence salarié | V | Client | Dédup décembre | V |
| Statut | État dossier / dates | Avancement demande | V | Courtier | Statut manuel horodaté | V |
| Mandat | Édition / signature | Mandat (DOCX / texte) | Siège | Courtier / siège | **Siège** avant tout écriture | V |
| Courrier | Modèle + export | Sortie **DOCX** | V | Courtier | DOCX ≠ API | V |

## Gaps de ressaisie mesurables (hypothèse H-cif)

1. Identité + co-emprunteur → ressaisie fiche(s) Cifacil.  
2. Revenus validés → saisie manuelle des montants retenus.  
3. Pièces → dépôt / classement manuel ; l’export Jacques fournit **noms + catégories + pages**.  
4. Plan de financement / simulation → reprise indicative, jamais offre.  
5. Mandat / consentements → **hors** export automatique jusqu’à réponse siège.

## Hypothèse export minimal (JACQ-53)

Format réutilisable JSON (`jacques-transfert-v1`) : synthèse champs vérifiés + inventaire pièces + journal filtré + métadonnées source. **Pas** de binaire pièce dans l’export de mesure (références + chemins fixtures uniquement).

> Jacques / siège : ☐ mapping OK · ☐ champs manquants : _______________ · ☐ libellés Cifacil à corriger : _______________
