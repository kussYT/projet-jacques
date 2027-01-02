import {lireActeurDemo} from "@/lib/acteur-demo";
import {redirect} from "next/navigation";
import Link from "next/link";

export default async function Home() {
  const acteur=await lireActeurDemo();
  if(acteur.role!=="client") redirect(acteur.role==="agence"?"/agence":"/courtier");
  return (
    <section className="accueil" aria-labelledby="accueil-titre">
      <svg className="maison" aria-hidden="true" viewBox="0 0 360 300" fill="none" stroke="#086757" strokeWidth="3" strokeLinejoin="round"><circle cx="181" cy="155" r="141" fill="#dbf6ed" stroke="none"/><path d="M30 209l137-79 160 76-138 78z" fill="#b5e3d8"/><path d="M70 128l75-93 76 90v125l-151-56z" fill="white"/><path d="M221 250l86-51v-98l-86 24z" fill="#70c6b3"/><path d="M145 35l92-20 82 90-98 31z" fill="#143453"/><path d="M119 212v-76l43 15v77z" fill="#0b8069"/><path d="M244 155l41-15v32l-41 19z" fill="white"/></svg><p className="brand-hero">Mon projet immobilier</p>
      <h1 id="accueil-titre">Préparer ma demande en trois étapes</h1>
      <p>Renseigne ton projet, ajoute tes justificatifs fictifs et transmets le dossier au courtier.</p>
      <div className="cta-group">
        <Link className="button" href="/client">Créer un dossier <span aria-hidden="true">↗</span></Link>
      </div>
    </section>
  );
}
