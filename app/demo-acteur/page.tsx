import { exigerAccesDemo } from "@/lib/acces-demo";
import { acteursDemo, lireActeurDemo } from "@/lib/acteur-demo";
import { choisirActeur } from "./actions";

export const dynamic = "force-dynamic";

export default async function DemoActeur() {
  await exigerAccesDemo();
  const actuel = await lireActeurDemo();

  return (
    <section className="page-title" aria-labelledby="acteur-titre">
      <h1 id="acteur-titre">Acteur démo (cabinets / agences)</h1>
      <p className="muted">
        Sélecteur fictif pour tester la matrice de droits. Aucun compte réel.
        Actuel : <strong>{actuel.label}</strong>
        {actuel.revoque ? " · accès révoqué" : ""}.
      </p>
      <ul className="dossiers" style={{ listStyle: "none", padding: 0, maxWidth: "36rem" }}>
        {Object.values(acteursDemo).map((a) => (
          <li key={a.code} style={{ marginBottom: ".5rem" }}>
            <form action={choisirActeur}>
              <input type="hidden" name="acteur" value={a.code} />
              <input type="hidden" name="retour" value={
                a.role === "agence" ? "/agence" : a.role === "responsable" ? "/cabinet" : a.role === "client" ? "/client" : "/courtier"
              } />
              <button type="submit" aria-current={a.code === actuel.code ? "true" : undefined}>
                <strong>{a.label}</strong>
                <span>{a.role}{a.revoque ? " · révoqué" : ""}{a.cabinetId ? ` · ${a.cabinetId}` : ""}{a.agenceId ? ` · ${a.agenceId}` : ""}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
