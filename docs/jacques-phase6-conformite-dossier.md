# Jacques — Phase 6 · Dossier conformité (Lots 06–07, JACQ-54…65)

**Statut** : drafts techniques + checklists — **décisions juridiques / métier ouvertes**.  
**Date** : 2026-12-08 (Europe/Paris)  
**Périmètre** : démo **fictive** uniquement. Ne pas présenter ce document comme validation DPO, avocat ou siège.  
**Point d’arrêt** : pas de pilote réel sans autorisations, hébergement, modèle d’accès, capacité de suppression.

---

## 1. JACQ-54 — Partage bancaire contrôlé (§42)

**Proposition technique (non implémentée en prod)** : lien de partage avec destinataire nommé, liste de fichiers choisis, expiration, révocation, journal de consultation, permission d’envoi courtier.

| État | Sens |
|------|------|
| `manuel` | Courtier prépare le lot |
| `transmission` | Envoi déclaré |
| `reception` | Banque / destinataire a consulté (preuve) |
| `versement` | Fonds versés — **hors démo** ; événement métier distinct |

**Décision ouverte** : go/no-go produit + conformité avant tout lien réel. Fixture de cycle de vie prévue dans le code de mesure (états purs), **sans** envoi réseau.

---

## 2. JACQ-55 — Partage IA / règles (§43)

**Architecture documentée (état actuel démo)** :

| Couche | Choix | Notes |
|--------|-------|-------|
| OCR | Local (PDF.js / Tesseract) | Structures lisibles d’abord |
| Règles | Déterministes versionnées | Revenu, crédits, checklist |
| IA | **Ollama local uniquement** (`127.0.0.1`) | Aide à la revue ; pas vérité métier |
| IA externe | **Non** | Aucun envoi de pièce hors machine |
| Indisponibilité | Recours manuel courtier | Abstention / correction humaine |
| Journaux | Pas de contenu pièce brut | Métadonnées / horodatage |

**Décision ouverte Marius** : confirmer modèle/version démo, budget latence, et maintien « zéro IA cloud » pour pilote.

---

## 3. JACQ-56 — MCP applicatif (§44)

**Évaluation** : **no-go pour cette phase**. Besoin NL non démontré ; risque isolation / prompt hostile / fuite journaux.  
Critères si réouverture ultérieure : outils bornés au dossier autorisé, lecture par défaut, action sensible validée, tests révocation + pièce hostile + absence PII dans logs.

---

## 4. JACQ-57 — DSP2, anti-fraude, critères banques (§45)

| Extension | Proposition | Décision |
|-----------|-------------|----------|
| DSP2 / agrégation | Prestataire habilité uniquement ; hors pilote initial | **Ouvert** — no-go démo |
| Anti-fraude | Distinguer anomalie documentaire ≠ preuve de fraude | **Ouvert** |
| Critères banques | Sources officielles versionnées ; pas d’invention | **Ouvert** |

---

## 5. JACQ-58 — Registre des traitements (§46) — draft

> Draft art. 30 — **non validé** DPO / 3JS. Bases légales = hypothèses à trancher.

| ID | Finalité | Catégories données | Destinataires | Base (hyp.) | Conservation (hyp.) | Responsable (à clarifier) |
|----|----------|-------------------|---------------|-------------|---------------------|---------------------------|
| T1 | Pré-étude crédit — dépôt pièces fictives | Identité, revenus, pièces, projet | Courtier cabinet, éditeur (instructions) | Exécution mesures précontractuelles / intérêt légitime ? | Fin étude + purge test | Cabinet ? Éditeur ? |
| T2 | Revue / correction / journal dossier | Extractions, notes factuelles, événements | Courtier, responsable | Idem T1 | Aligné T1 | Cabinet |
| T3 | Simulation indicative | Hypothèses taux, mensualité | Client, courtier | Consentement / mesures précont. ? | Fin simulation / dossier | Cabinet |
| T4 | Attribution / réattribution dossier | CP, cabinet, historique | Responsable, éditeur | Intérêt légitime organisation ? | Historique limité | **Ouvert** (plateforme vs cabinet) |
| T5 | Relances statut (sans montant) | Canal, type pièce manquante | Client | Mesures précont. | Stop à réception | Cabinet |
| T6 | Agrégats cabinet | Volumes, pas de pièces | Responsable | Intérêt légitime | Agrégats anonymisés | Cabinet |
| T7 | Export transfert manuel (mesure) | Synthèse + inventaire pièces | Courtier (reprise Cifacil manuelle) | Instruction cabinet | Export éphémère + purge | Cabinet |
| T8 | IA locale Ollama | Texte page / propositions | Aucun tiers (local) | Instruction / intérêt légitime | Pas de rétention modèle | Éditeur technique |

**Attribution commerciale / réutilisation** : **qualifiée ouverte** — ne pas réutiliser les données démo pour prospection.

---

## 6. JACQ-59 — Prestataires / sous-traitants (§47)

| Prestataire / composant | Rôle | Pays (hyp.) | Données | Entraînement IA | Contrat art. 28 | Clauses manquantes |
|-------------------------|------|-------------|---------|-----------------|-----------------|--------------------|
| Hébergeur VPS démo test | Hébergement app + PG | FR (à confirmer) | Dossiers fictifs démo | Non | **À produire** | Rétention, support, sous-traitants |
| Stockage fichiers pièces | Disque / volume app | Idem VPS | Binaires pièces fictives | Non | Inclus VPS ? | Purge, accès support |
| Ollama **local** | Interprétation documentaire | Machine locale / VPS | Texte extrait | **Non** (inférence locale) | N/A externe | Documenter absence IA cloud |
| Tesseract / PDF.js | OCR local | Local | Images pages | Non | N/A | — |
| E-mail / SMS (relances) | Notification statut | **Ouvert** | Métadonnées sans montant | Non | **À produire** si activé | Pays, rétention |
| GitHub (code public) | Code source | US / UE | **Pas** de données client | — | Hors traitement client | Séparer code / données / vidéo |
| Cifacil / Kereis | Logiciel réseau courtier | **Siège** | Hors intégration | — | **Pas d’API** | Mandat / import |
| Supervision / sauvegarde | Ops | **Ouvert** | Backups DB | Non | **À produire** | Restauration + purge backups |

**Choix explicite** : Ollama local **sans** IA externe — documenté pour le registre et les notices.

---

## 7. JACQ-60 — Information, droits, conservation, purge (§48)

### Notices (brouillon — non validé)

Avant dépôt : identité du responsable (**à nommer**), finalités T1–T3, bases, destinataires, durées, droits, recours CNIL.  
Canal : page d’entrée / formulaire — **pas** de coller d’URL secrets.

### Droits

Accès / rectification / effacement / limitation / opposition / portabilité si applicable — délai cible 1 mois. Co-emprunteurs : traiter séparément.

### Conservation (hypothèses — **à trancher**)

| Déclencheur | Action |
|-------------|--------|
| Abandon dossier | Purge après délai court (ex. 30 j — **ouvert**) |
| Fin mandat / étude | Archivage probatoire restreint puis purge |
| Export transfert | TTL court + journal d’export |

### Capacité de purge (preuve technique)

Sur fixtures fictives : supprimer originaux, extractions, caches, exports liés, et empêcher réapparition après « restauration » de fixture. Voir module code `purge-dossier` + tests.

---

## 8. JACQ-61 — AIPD / qualification IA (§49)

**Note décision (ouverte)** :

- Traitement solvabilité / données financières → examiner listes CNIL art. 35.  
- Démo actuelle : propositions OCR/IA + **revue humaine obligatoire** ; pas de décision exclusivement automatisée à effet juridique (art. 22 — à confirmer).  
- Règlement IA : évaluer fournisseur/déployeur ; annexe III 5 b) si évaluation solvabilité — **qualification ouverte**.  
- **Décision DPO / 3JS requise** : AIPD oui/non + mesures.

---

## 9. JACQ-62 — Intermédiation / rémunération (§50)

Mémo pour avocat (**ouvert**) : qualifier actes éditeur / agence / cabinet (indicateur vs préparation vs conseil) ; ORIAS ; exception R. 519-2 CMF ; perception L. 519-6 après versement ; distinguer abonnement logiciel et commission.  
**Aucun** barème inventé ici.

---

## 10. JACQ-63 — Environnements et accès (§51)

| Contrôle | État démo | Pilote réel |
|----------|-----------|-------------|
| HTTPS | Démo test | Requis |
| Stockage privé pièces | Oui (garde serveur) | Requis + audit |
| Secrets hors git / Plane | Règles hooks | Requis |
| Matrice droits Phase 5 | Code `lib/droits` (PR #19) | Requis + MFA pro |
| Révocation collaborateur | Seed Phase 5 | Requis |
| Code public ≠ données / vidéo | Oui | Maintenir |
| MFA professionnels | **Ouvert** | Avant pilote |

Référence matrice : client / courtier / responsable / collaborateur / agence — **agence jamais de pièce** ; **pas d’inter-cabinets**.

---

## 11. JACQ-64 — Exploitation et incident (§52)

| Élément | Draft |
|---------|-------|
| Fichiers autorisés | Types pièce métier ; rejeter exécutables |
| Sauvegarde / restauration | Procédure VPS test — **à exercer** hors ce worker |
| Purge | Capacité testée sur fixtures |
| Surveillance | Health + journaux sans PII pièce |
| Incident « lien pièce exposé » | Révoquer, journaliser, notifier responsable |
| Responsable + suppléant | **À nommer** (Marius / Jacques / 3JS) |

---

## 12. JACQ-65 — Autoriser pilote réel (§53) — **NO-GO**

Checklist go/no-go :

| Condition | État |
|-----------|------|
| Autorisations siège Cifacil / mandat | ☐ Non |
| Hébergement + contrats sous-traitance | ☐ Non audité |
| Modèle d’accès (matrice + MFA) | ☐ Partiel démo / MFA ouvert |
| Capacité de suppression prouvée | ☐ Preuve fixtures seulement |
| Registre + notices validés DPO | ☐ Draft |
| AIPD décision | ☐ Ouvert |
| Population / durée / support / arrêt | ☐ Non défini |

**Verdict Phase 6** : **maintien fictif documenté**. Aucun calendrier de pilote réel.

---

## Décisions à trancher — liste précise

### Marius
1. Confirmer architecture « Ollama local, zéro IA cloud » pour toute extension.  
2. Produire / faire produire contrats VPS, backup, e-mail/SMS si activés.  
3. Nommer responsable + suppléant incident ; exercer restauration.  
4. Valider MFA et séparation environnements avant tout pilote.  
5. **Interdire** merge/deploy prod et API Cifacil sans accord explicite.  
6. Arbitrer TTL conservation / abandon.

### Jacques
1. Transmettre au siège le questionnaire S1–S10 (`jacques-phase6-siege-mandat.md`).  
2. Valider / corriger le mapping champs (`jacques-phase6-cifacil-mapping.md`).  
3. Mesurer ressaisie sur export fictif (scénario test Phase 6).  
4. Co-définir population pilote **seulement** si go conformité.  
5. Confirmer avec 3JS/Ymanci registre, notices, AIPD.

### 3JS / Ymanci / DPO / avocat
1. Valider registre T1–T8 et bases légales.  
2. Décider AIPD.  
3. Qualifier intermédiation / rémunération.  
4. Autoriser ou refuser tout essai Cifacil (même manuel) hors fictif.

*Document de travail — hypothèses ≠ validations.*
