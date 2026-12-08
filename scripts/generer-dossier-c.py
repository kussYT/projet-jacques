#!/usr/bin/env python3
"""Génère les PDF fictifs du dossier C — deux prêts proches (JACQ-35…42)."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "gen_lot2a",
    Path(__file__).resolve().parent / "generer-bulletins-lot2a.py",
)
mod = importlib.util.module_from_spec(spec)
assert spec.loader
spec.loader.exec_module(mod)
make_pdf = mod.make_pdf

ROOT = Path(__file__).resolve().parents[1] / "fixtures" / "dossier-c"


def releve() -> list[str]:
    return [
        "RELEVE DE COMPTE — SPECIMEN FICTIF",
        "Titulaire : Camille Martin",
        "Compte : FR76 3000 0000 0000 0000 0001 234",
        "Periode : 01/01/2026 - 31/01/2026",
        "",
        "05/01/2026  ECH PRET P-ALPHA-8841           -852,40",
        "05/01/2026  ECH PRET P-BETA-8842            -868,90",
        "12/01/2026  BPPF Magasin Fictif Centre         -42,15",
        "18/01/2026  COMMISSION D'INTERVENTION          -8,50",
        "20/01/2026  VIR SALAIRE ATELIER FICTIF       2 300,00",
        "28/01/2026  ECH PRET P-ALPHA-8841           -852,40",
        "",
        "Document fictif — démo Jacques Phase 4 dossier C.",
    ]


def tableau(code: str, creancier: str, mensualite: str, capital: str, ref: str) -> list[str]:
    return [
        "TABLEAU D'AMORTISSEMENT — SPECIMEN FICTIF",
        f"Pret : {code}",
        f"Creancier : {creancier}",
        f"Reference offre : {ref}",
        f"Mensualite : {mensualite}",
        f"Capital restant du : {capital}",
        "",
        "Echeance 01/01/2026  capital 210,00  interets 642,40  total " + mensualite,
        "Echeance 01/02/2026  capital 212,00  interets 640,40  total " + mensualite,
        "",
        "Document fictif — ne pas utiliser hors démo Versatech.",
    ]


def compromis() -> list[str]:
    return [
        "COMPROMIS DE VENTE — SPECIMEN FICTIF",
        "Bien : Appartement ancien T3",
        "Adresse : 12 rue des Lilas Fictifs, 59000 Lille",
        "Parcelle : [ILLISIBLE — tampon manuscrit]",
        "Vendeurs : Patrice Durand (fictif)",
        "Acheteurs : Camille Martin, Jordan Leroy",
        "Notaire : Me Sophie Bernard — Étude fictive Nord",
        "Annexes : diagnostics, règlement de copropriété",
        "",
        "Document fictif — démo Jacques Phase 4.",
    ]


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    files = {
        "releve-janvier-2026.pdf": releve(),
        "tableau-pret-alpha.pdf": tableau(
            "P-ALPHA-8841", "Banque Fictive Nord", "852,40", "142 500,00", "OFF-ALPHA-2021",
        ),
        "compromis-fictif.pdf": compromis(),
    }
    meta = []
    for name, lines in files.items():
        pdf = make_pdf(lines)
        path = ROOT / name
        path.write_bytes(pdf)
        (ROOT / (name.replace(".pdf", ".txt"))).write_text("\n".join(lines) + "\n", encoding="utf-8")
        meta.append({"fichier": name, "bytes": len(pdf), "lignes": len(lines)})
        print("wrote", path, len(pdf))

    verite = {
        "dossier": "Camille Martin & Jordan Leroy — Dossier C crédits",
        "emprunteur": "Camille Martin",
        "coemprunteur": "Jordan Leroy",
        "prets": [
            {
                "code": "P-ALPHA-8841",
                "libelle": "Prêt habitat Alpha",
                "creancier": "Banque Fictive Nord",
                "mensualite": "852,40",
                "mensualite_centimes": 85240,
                "capital_restant_centimes": 14250000,
                "reference_offre": "OFF-ALPHA-2021",
                "tableau_fichier": "tableau-pret-alpha.pdf",
                "tableau_recu": True,
            },
            {
                "code": "P-BETA-8842",
                "libelle": "Prêt habitat Beta",
                "creancier": "Banque Fictive Nord",
                "mensualite": "868,90",
                "mensualite_centimes": 86890,
                "capital_restant_centimes": 14820000,
                "reference_offre": "OFF-BETA-2022",
                "tableau_fichier": None,
                "tableau_recu": False,
            },
        ],
        "releve": "releve-janvier-2026.pdf",
        "compromis": "compromis-fictif.pdf",
        "attendus": {
            "echeances_ech_pret": 3,
            "bppf_faux_positif": 1,
            "commissions": 1,
            "parcelle_illisible": True,
            "demande_ouverte_beta": True,
        },
        "fichiers": meta,
    }
    (ROOT / "verite.json").write_text(json.dumps(verite, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (ROOT / "README.md").write_text(
        "# Dossier C — deux prêts proches (Phase 4)\n\n"
        "Jeu **fictif** : relevé avec ECH PRÊT ×2 prêts + BPPF + commission ; "
        "un tableau Alpha reçu ; Beta sans tableau ; compromis parcelle illisible.\n\n"
        "Régénérer : `python3 scripts/generer-dossier-c.py`\n"
        "Seed : `node --env-file=.env.local scripts/seed-dossier-c.mjs`\n",
        encoding="utf-8",
    )
    print("done", ROOT)


if __name__ == "__main__":
    main()
