import Link from "next/link";

export default function Home() {
  return (
    <section className="accueil" aria-labelledby="accueil-titre">
      <p className="brand-hero">Projet Jacques</p>
      <h1 id="accueil-titre">Pré-étude de crédit immobilier</h1>
      <p>Simule un projet, dépose des pièces fictives et suis la validation courtier — une démo privée, claire et légère.</p>
      <div className="cta-group">
        <Link className="button" href="/client">Créer un dossier <span aria-hidden="true">↗</span></Link>
        <Link className="button secondary" href="/courtier">Espace courtier <span aria-hidden="true">↗</span></Link>
        <Link className="button secondary" href="/demo-acteur">Acteur démo cabinets <span aria-hidden="true">↗</span></Link>
      </div>
    </section>
  );
}
