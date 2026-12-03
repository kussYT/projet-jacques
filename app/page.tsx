import Link from "next/link";

export default function Home() {
  return (
    <>
      <div className="accueil">
        <h1>Pré-étude de crédit immobilier</h1>
        <p>Simule un projet immobilier et suis son dossier, du dépôt des pièces à la validation par le courtier.</p>
      </div>
      <div className="grid">
        <section>
          <h2>Espace client</h2>
          <p>Estime ton projet et envoie un dossier fictif.</p>
          <Link className="button" href="/client">Créer un dossier <span aria-hidden="true">↗</span></Link>
        </section>
        <section>
          <h2>Espace courtier</h2>
          <p>Retrouve les dossiers et vérifie les chiffres.</p>
          <Link className="button secondary" href="/courtier">Voir les dossiers <span aria-hidden="true">↗</span></Link>
        </section>
      </div>
    </>
  );
}
