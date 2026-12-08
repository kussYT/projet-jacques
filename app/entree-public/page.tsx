import { exigerAccesDemo } from "@/lib/acces-demo";
import { proposerAttributionGeo } from "@/lib/attribution";
import { cabinetsDemo } from "@/lib/personnes";
import { creerDemandeSpontanee } from "./actions";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function EntreePublic({
  searchParams,
}: {
  searchParams: Promise<{ cp?: string; cree?: string }>;
}) {
  await exigerAccesDemo();
  const { cp, cree } = await searchParams;
  const proposition = cp ? proposerAttributionGeo(cp) : null;

  return (
    <section className="page-title" aria-labelledby="entree-titre">
      <h1 id="entree-titre">Entrée grand public (démo)</h1>
      <p className="muted">
        Demande spontanée fictive — règle géo par code postal, puis attribution cabinet.
        Conformité pilote réel hors scope (JACQ-46).
      </p>
      {cree && (
        <p role="status">
          Dossier créé : <Link href={`/courtier?dossier=${encodeURIComponent(cree)}`}>{cree}</Link>
          {" — "}vérifier l’historique d’attribution côté responsable.
        </p>
      )}
      <form action={creerDemandeSpontanee} className="formulaire" style={{ maxWidth: "28rem" }}>
        <label>Nom fictif<input name="nom" defaultValue="Demande spontanée fictive" required maxLength={100} /></label>
        <label>Code postal (règle géo)
          <input name="codePostal" defaultValue={cp ?? "59000"} pattern="\d{5}" required />
        </label>
        <label>Cabinet (prérempli par la règle, modifiable)
          <select name="cabinetId" defaultValue={proposition?.cabinetId ?? "cabinet-fictif-nord"}>
            {Object.entries(cabinetsDemo).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        {proposition && <p className="muted">{proposition.detail}</p>}
        <button type="submit">Créer la demande fictive</button>
      </form>
      <p className="muted"><Link href="/cabinet">Réattribution côté responsable</Link></p>
    </section>
  );
}
