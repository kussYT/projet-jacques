#!/usr/bin/env python3
"""Génère 3 bulletins PDF fictifs à texte extractible (Helvetica / WinAnsi)."""
from __future__ import annotations

import json
from pathlib import Path

# Map Unicode → WinAnsi byte (latin-1 overlaps for these FR chars)
WINANSI_BYTE = {
    "€": 0x80,
    "à": 0xE0,
    "â": 0xE2,
    "ä": 0xE4,
    "ç": 0xE7,
    "è": 0xE8,
    "é": 0xE9,
    "ê": 0xEA,
    "ë": 0xEB,
    "î": 0xEE,
    "ï": 0xEF,
    "ô": 0xF4,
    "ù": 0xF9,
    "û": 0xFB,
    "ü": 0xFC,
    "œ": None,  # expand
    "’": 0x27,
    "–": 0x2D,
    "—": 0x2D,
}


def pdf_string(text: str) -> bytes:
    raw = bytearray()
    for ch in text:
        if ch == "œ":
            raw.extend(b"oe")
            continue
        if ch in ("\\", "(", ")"):
            raw.extend(b"\\" + ch.encode("ascii"))
            continue
        if ch in WINANSI_BYTE and WINANSI_BYTE[ch] is not None:
            raw.append(WINANSI_BYTE[ch])
            continue
        o = ord(ch)
        if o < 128:
            raw.append(o)
        else:
            raw.append(0x3F)
    return b"(" + bytes(raw) + b")"


def make_pdf(lines: list[str]) -> bytes:
    y = 780
    ops = [b"BT /F1 11 Tf 50 %d Td 14 TL" % y]
    first = True
    for line in lines:
        s = pdf_string(line)
        if first:
            ops.append(s + b" Tj")
            first = False
        else:
            ops.append(b"T* " + s + b" Tj")
    ops.append(b"ET")
    content = b"\n".join(ops)

    objs: list[bytes] = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        (
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>"
        ),
        b"<< /Length %d >>\nstream\n%s\nendstream" % (len(content), content),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ]

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for i, obj in enumerate(objs, start=1):
        offsets.append(len(out))
        out.extend(b"%d 0 obj\n" % i)
        out.extend(obj)
        out.extend(b"\nendobj\n")
    xref = len(out)
    out.extend(b"xref\n0 %d\n" % (len(objs) + 1))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(b"%010d 00000 n \n" % off)
    out.extend(
        b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n"
        % (len(objs) + 1, xref)
    )
    return bytes(out)


CASES = [
    {
        "id": "simple",
        "fichier": "bulletin-fictif-simple.pdf",
        "titulaire": "Alex Martin",
        "verite_net_avant_impot": "2 450,67",
        "verite_centimes": 245067,
        "attendu": "exact",
        "notes": "Bulletin clean — un seul net avant impôt explicite.",
        "lines": [
            "BULLETIN DE PAIE — SPECIMEN FICTIF",
            "Employeur : ACME SAS FICTIVE",
            "Salarié : Alex Martin",
            "Période de paie : 01/11/2025",
            "",
            "Salaire brut : 3 200,00",
            "Net à payer avant impôt sur le revenu : 2 450,67",
            "Net payé : 2 312,40",
            "",
            "Document fictif — ne pas utiliser hors démo Versatech.",
        ],
    },
    {
        "id": "13e-mois",
        "fichier": "bulletin-fictif-13e-mois.pdf",
        "titulaire": "Alex Martin",
        "verite_net_avant_impot": "3 101,50",
        "verite_centimes": 310150,
        "attendu": "exact",
        "notes": "Décembre avec 13e mois — vérité = net avant impôt, pas la prime seule.",
        "lines": [
            "BULLETIN DE PAIE — SPECIMEN FICTIF",
            "Employeur : ACME SAS FICTIVE",
            "Salarié : Alex Martin",
            "Période de paie : 01/12/2025",
            "",
            "Salaire brut : 3 200,00",
            "13e mois : 1 550,00",
            "Net avant impôt : 3 101,50",
            "Net versé : 3 000,00",
            "",
            "Document fictif — ne pas utiliser hors démo Versatech.",
        ],
    },
    {
        "id": "ambigu",
        "fichier": "bulletin-fictif-ambigu.pdf",
        "titulaire": "Alex Martin",
        "verite_net_avant_impot": None,
        "verite_centimes": None,
        "attendu": "a_verifier",
        "notes": "Deux nets avant impôt concurrents — revue manuelle, zéro invention.",
        "lines": [
            "BULLETIN DE PAIE — SPECIMEN FICTIF",
            "Employeur : ACME SAS FICTIVE",
            "Salarié : Alex Martin",
            "Période de paie : 01/10/2025",
            "",
            "Salaire brut : 3 200,00",
            "Net avant impôt : 2 430,00",
            "Net avant impôt : 3 085,00",
            "Net payé : 2 200,00",
            "",
            "Document fictif — ne pas utiliser hors démo Versatech.",
        ],
    },
]


def main() -> None:
    root = Path(__file__).resolve().parents[1] / "fixtures" / "bulletins-lot2a"
    root.mkdir(parents=True, exist_ok=True)
    meta = []
    for case in CASES:
        pdf = make_pdf(case["lines"])
        path = root / case["fichier"]
        path.write_bytes(pdf)
        (root / (case["id"] + ".txt")).write_text("\n".join(case["lines"]) + "\n", encoding="utf-8")
        meta.append(
            {
                "id": case["id"],
                "fichier": case["fichier"],
                "titulaire": case["titulaire"],
                "verite_net_avant_impot": case["verite_net_avant_impot"],
                "verite_centimes": case["verite_centimes"],
                "attendu": case["attendu"],
                "notes": case["notes"],
                "bytes": len(pdf),
            }
        )
        print("wrote", path, len(pdf))
    (root / "verite.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (root / "README.md").write_text(
        "# Bulletins fictifs — Lot 2a\n\n"
        "Trois PDF à **texte extractible** (pas scan) pour smoke Interpréter / OCR.\n\n"
        "| Fichier | Vérité net avant impôt | Attendu |\n"
        "|---------|------------------------|---------|\n"
        "| `bulletin-fictif-simple.pdf` | 2 450,67 | exact |\n"
        "| `bulletin-fictif-13e-mois.pdf` | 3 101,50 | exact |\n"
        "| `bulletin-fictif-ambigu.pdf` | (deux valeurs) | à vérifier |\n\n"
        "Titulaire lot : **Alex Martin**, année **2025**.\n"
        "Ne pas confondre avec le dossier démo Dupont (E2E navigateur VA-51).\n"
        "Régénérer : `python3 scripts/generer-bulletins-lot2a.py`\n",
        encoding="utf-8",
    )
    print("done", root)


if __name__ == "__main__":
    main()
