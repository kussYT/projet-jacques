# Déploiement test VPS (branche / SHA, sans merge `main`)

Pour les tests Marius sur la démo existante : déployer la **branche de PR** (ou un SHA tagué), seed fictif, smoke — **sans** merger dans `main`.

## Prérequis

1. Machine avec SSH `ubuntu@51.210.244.3` (clé / agent WSL self-hosted). **Pas** depuis un cloud agent Cursor (hooks bloquent `.ssh` / clés).
2. Accord Marius pour toucher l’instance démo Jacques uniquement.
3. Aucun secret dans git ni dans le chat.

## Avant (rollback)

Sur le VPS :

```bash
sudo -u postgres pg_dump -Fc jacques_demo \
  > "/var/backups/jacques-demo-$(date -u +%Y%m%d%H%M%S).dump"
# Noter le chemin exact du dump pour restauration.
```

Restauration : `sudo -u postgres pg_restore --clean --if-exists -d jacques_demo <chemin.dump`  
Puis `sudo systemctl restart jacques-demo`.

## Déployer une branche de test

```bash
# depuis le clone local (machine SSH OK)
JACQUES_REF=cursor/jacq-phase3-preuve-clic-33ba bash scripts/deploy-test-vps.sh
```

Le script appelle `scripts/deploy-vps.sh` avec `JACQUES_REF`, puis sous l’user `jacques` (données **fictives** uniquement) :

- sauf `JACQUES_SEED_PREUVE=0` → `node scripts/seed-preuve-clic.mjs`
- sauf `JACQUES_SEED_DOSSIER_C=0` → `node scripts/seed-dossier-c.mjs` (Phase 4 crédits / simulation)
- sauf `JACQUES_SEED_CABINETS=0` → `node scripts/seed-cabinets-agences.mjs` (Phase 5 cabinets / agences)

Pour un SHA nu : pousser un tag léger (`git tag test/<sha-court> <sha> && git push origin test/<sha-court>`) puis `JACQUES_REF=test/<sha-court>`.

Exemple Phase 5 :

```bash
JACQUES_REF=cursor/jacq-phase5-cabinets-agences-5dd7 bash scripts/deploy-test-vps.sh
```

## Smoke

- `http://127.0.0.1:3028/api/health` → `{"database":"ok"}` (sans Authorization)
- HTTPS public démo ouverte (URL inchangée)
- `/courtier` → dossier preuve au clic → janvier co-emprunteur → panneau PDF
- Corriger un montant → revenu retenu / foyer recalculés + alerte si écart fort
- **Confirmer la proposition** sur un autre mois → décision conservée + moyenne H-base
- Phase 4 : dossier **… — Dossier C crédits** → échéance `ECH PRÊT` → preuve relevé ; écarter BPPF ; demande Beta ouverte ; simulations V1/V2 (taux = hypothèse)
- Phase 5 : `/demo-acteur` → **Agence Orpi A** → dossier Léa → liens pièce → **403** ; **Courtier Sud** ne voit pas dossiers Nord ; **Responsable Nord** → agrégats sans pièces

## Ne pas faire

- Merger `main` uniquement pour tester (utiliser ce flux branche → VPS)
- Déployer hors instance Jacques / coller secrets
- Remettre l’URL à Jacques sans accord Marius
