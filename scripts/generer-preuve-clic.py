#!/usr/bin/env python3
"""Génère les bulletins fictifs Phase 3 — preuve au clic (Camille + Jordan)."""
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


def bulletin(titulaire: str, mois: str, jour: str, net_imposable: str, cumul: str, net_verse: str) -> list[str]:
    return [
        "BULLETIN DE PAIE — SPECIMEN FICTIF",
        "Employeur : ATELIER FICTIF SAS",
        f"Salarié : {titulaire}",
        f"Période de paie : {jour}/{mois}",
        "",
        "Salaire brut : 3 400,00",
        f"Net imposable : {net_imposable}",
        f"Cumul annuel net imposable : {cumul}",
        f"Net à payer avant impôt sur le revenu : {net_imposable}",
        f"Net versé : {net_verse}",
        "",
        "Document fictif — ne pas utiliser hors démo Versatech.",
    ]


def avis(titulaires: str, annee: str, revenus_globaux: str) -> list[str]:
    return [
        "AVIS D'IMPOT SUR LES REVENUS — SPECIMEN FICTIF",
        f"Titulaire : {titulaires}",
        f"Annee des revenus : {annee}",
        "",
        f"Revenus globaux : {revenus_globaux}",
        "Revenu fiscal de reference : 48 120,00",
        "",
        "Document fictif — démo Jacques Phase 3.",
    ]


CASES = [
    {
        "fichier": "camille-2025-11.pdf",
        "role": "emprunteur",
        "titulaire": "Camille Martin",
        "mois": "2025-11",
        "lines": bulletin("Camille Martin", "11/2025", "01", "2 410,00", "26 510,00", "2 280,00"),
    },
    {
        "fichier": "camille-2025-12.pdf",
        "role": "emprunteur",
        "titulaire": "Camille Martin",
        "mois": "2025-12",
        "lines": bulletin("Camille Martin", "12/2025", "01", "2 420,00", "28 930,00", "2 290,00"),
    },
    {
        "fichier": "camille-2026-01.pdf",
        "role": "emprunteur",
        "titulaire": "Camille Martin",
        "mois": "2026-01",
        "lines": bulletin("Camille Martin", "01/2026", "01", "2 430,00", "2 430,00", "2 300,00"),
    },
    {
        "fichier": "jordan-2025-11.pdf",
        "role": "coemprunteur",
        "titulaire": "Jordan Leroy",
        "mois": "2025-11",
        "lines": bulletin("Jordan Leroy", "11/2025", "01", "2 180,00", "23 980,00", "2 050,00"),
    },
    {
        "fichier": "jordan-2025-12.pdf",
        "role": "coemprunteur",
        "titulaire": "Jordan Leroy",
        "mois": "2025-12",
        "lines": bulletin("Jordan Leroy", "12/2025", "01", "2 190,00", "26 170,00", "2 060,00"),
    },
    {
        "fichier": "jordan-2026-01.pdf",
        "role": "coemprunteur",
        "titulaire": "Jordan Leroy",
        "mois": "2026-01",
        "page_attendue": 1,
        "net_imposable_centimes": 220000,
        "lines": bulletin("Jordan Leroy", "01/2026", "01", "2 200,00", "2 200,00", "2 070,00"),
    },
    {
        "fichier": "avis-commun-2024.pdf",
        "role": "commun",
        "titulaire": "Camille Martin et Jordan Leroy",
        "mois": None,
        "lines": avis("Camille Martin et Jordan Leroy", "2024", "52 400,00"),
    },
]


def main() -> None:
    root = Path(__file__).resolve().parents[1] / "fixtures" / "preuve-clic"
    root.mkdir(parents=True, exist_ok=True)
    meta = []
    for case in CASES:
        pdf = make_pdf(case["lines"])
        path = root / case["fichier"]
        path.write_bytes(pdf)
        meta.append({
            "fichier": case["fichier"],
            "role": case["role"],
            "titulaire": case["titulaire"],
            "mois": case.get("mois"),
            "bytes": len(pdf),
            "page_attendue": case.get("page_attendue"),
            "net_imposable_centimes": case.get("net_imposable_centimes"),
        })
        print("wrote", path, len(pdf))
    (root / "verite.json").write_text(json.dumps({
        "scenario": "JACQ-30 preuve au clic — salaire janvier co-emprunteur",
        "emprunteur": "Camille Martin",
        "coemprunteur": "Jordan Leroy",
        "janvier_co": {
            "fichier": "jordan-2026-01.pdf",
            "page": 1,
            "net_imposable_centimes": 220000,
            "libelle": "janvier 2026 · Jordan Leroy",
        },
        "fichiers": meta,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (root / "README.md").write_text(
        "# Preuve au clic — fixtures fictives (JACQ-20…31)\n\n"
        "Couple fictif **Camille Martin** (emprunteur) + **Jordan Leroy** (co-emprunteur).\n\n"
        "Critère Marius : clic sur le salaire de **janvier** du co-emprunteur → "
        "`jordan-2026-01.pdf` page 1, net imposable **2 200,00 €**.\n\n"
        "Régénérer : `python3 scripts/generer-preuve-clic.py`\n"
        "Charger en local : `node scripts/seed-preuve-clic.mjs`\n",
        encoding="utf-8",
    )
    print("done", root)


if __name__ == "__main__":
    main()
