import Formulaire from "./formulaire";

export default function Client() {
  return (
    <>
      <div className="page-title">
        <h1>Mon projet immobilier</h1>
        <p className="intro">Renseigne ton projet pour obtenir une estimation et transmettre ton dossier fictif au courtier.</p>
      </div>
      <Formulaire />
    </>
  );
}
