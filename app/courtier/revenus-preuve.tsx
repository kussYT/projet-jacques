"use client";

import Link from "next/link";
import { euroCentimes, libelleMois } from "@/lib/lecture-dossier";
import { rolesPersonne, type RolePersonne } from "@/lib/personnes";

export type LigneSalaireClicable = {
  role: RolePersonne;
  nom: string;
  periode: string;
  netLabel: string;
  netCentimes: number | null;
  fichierId: string | null;
  page: number | null;
  citation: string | null;
  motif: string | null;
};

export default function RevenusPreuve({
  dossierId,
  lignes,
  preuveActive,
}: {
  dossierId: string;
  lignes: LigneSalaireClicable[];
  preuveActive: string | null;
}) {
  const parPersonne = (Object.keys(rolesPersonne) as RolePersonne[])
    .filter((role) => role !== "commun")
    .map((role) => ({
      role,
      nom: lignes.find((l) => l.role === role)?.nom,
      lignes: lignes.filter((l) => l.role === role),
    }))
    .filter((groupe) => groupe.lignes.length > 0);

  return (
    <div className="revenus-preuve">
      {parPersonne.map(({ role, nom, lignes: groupe }) => (
        <div key={role} className="revenus-personne">
          <h3>
            <Link
              href={lienPreuve(dossierId, groupe.find((l) => l.fichierId)?.fichierId, groupe.find((l) => l.page)?.page)}
              className="preuve-lien-nom"
              data-active={preuveActive?.startsWith(`${role}:`) ? "true" : undefined}
            >
              {nom ?? rolesPersonne[role]}
            </Link>
            <span className="muted"> · {rolesPersonne[role]}</span>
          </h3>
          <ul className="pieces salaires-clic">
            {groupe.map((ligne) => {
              const cle = `${role}:${ligne.periode}`;
              const actif = preuveActive === cle;
              const contenu = (
                <>
                  <strong>{libelleMois(ligne.periode)} · {ligne.netLabel}</strong>
                  <small>
                    {ligne.netCentimes == null ? "Montant à vérifier" : euroCentimes(ligne.netCentimes)}
                    {ligne.motif ? ` · ${ligne.motif}` : ""}
                    {ligne.page ? ` · p.${ligne.page}` : ""}
                  </small>
                </>
              );
              return (
                <li key={cle} data-active={actif ? "true" : undefined}>
                  {ligne.fichierId && ligne.page ? (
                    <Link
                      href={`/courtier?dossier=${encodeURIComponent(dossierId)}&preuve=${encodeURIComponent(ligne.fichierId)}&page=${ligne.page}${ligne.citation ? `&citation=${encodeURIComponent(ligne.citation)}` : ""}&focus=${encodeURIComponent(cle)}`}
                      scroll={false}
                    >
                      <span>{contenu}</span>
                    </Link>
                  ) : (
                    <span>{contenu}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function lienPreuve(dossierId: string, fichierId?: string | null, page?: number | null) {
  if (!fichierId || !page) return `/courtier?dossier=${encodeURIComponent(dossierId)}`;
  return `/courtier?dossier=${encodeURIComponent(dossierId)}&preuve=${encodeURIComponent(fichierId)}&page=${page}`;
}
