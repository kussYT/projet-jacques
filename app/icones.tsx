const traits = {
  euros:"M2 12a6 2 0 1 0 12 0 6 2 0 1 0-12 0v7a6 2 0 0 0 12 0v-7M2 16q6 4 12 0M10 5a6 2 0 1 0 12 0 6 2 0 1 0-12 0v4M22 5v10q0 2-6 2M16 11q6 0 6-2M16 14q6 0 6-2",
  carte:"M2 5h20v14H2zM2 10h20M15 15h4",
  alerte:"M12 8v5m0 3v.3M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0",
  cloche:"M5 10a7 7 0 1 1 14 0v4l2 4H3l2-4zM10 21h4",
  photo:"M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0",
  depot:"M12 16V3L6 9m6-6 6 6M3 14v7h18v-7",
  message:"M4 17a10 8 0 1 1 4 2l-6 2z",
  couches:"M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  accueil:"M3 11 12 3l9 8v10h-6v-7H9v7H3z",
  tableau:"M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z",
  dossier:"M2 5h8l2 3h10v12H2zM2 11h20",
  clients:"M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a7 5 0 0 1 14 0v2M17 4q6 3 0 7m2 4q3 1 3 5",
  client:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  courtier:"M3 7h18v13H3zM8 7V4h8v3M3 11l9 3 9-3M12 12v4",
  pieces:"M5 2h10l4 4v16H5zM14 2v5h5M9 12h6M9 16h4",
  calcul:"M5 2h14v20H5zM8 7h8M8 12h2m4 0h2M8 17h2m4 0h2",
  agenda:"M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 14h2m4 0h2M8 17h2",
  suivi:"M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2",
  reglages:"M3 7h4m5 0h9M3 17h10m5 0h3M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  envoi:"M2 10 22 2l-8 20-3-9zM11 13 22 2",
  ok:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12l3 3 5-6",
  loupe:"M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6",
  etoile:"M10 4l2.5 7L19 13l-6.5 2L10 22l-2.5-7L1 13l6.5-2zM19 2v6m-3-3h6",
};
export type Symbole = keyof typeof traits;
export default function Icone({nom}:{nom:Symbole}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={traits[nom]}/></svg>;
}
