export function estDeclaration2042(texte: string) {
  const titre = texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase()
    .replace(/\s+/g, " ");
  return /\b2042\b/.test(titre) && (/\bDECLARATION DES REVENUS 20\d\d\b/.test(titre) || /\b10330\s*\*\s*\d{2}\b/.test(titre))
    && !/\bAVIS D['’ ]IMPOT/.test(titre.slice(0, 250));
}

export class DeclarationAuLieuAvis extends Error {}
