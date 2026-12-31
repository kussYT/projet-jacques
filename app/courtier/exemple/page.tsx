import Link from "next/link";
import {redirect} from "next/navigation";
import {exigerAccesDemo} from "@/lib/acces-demo";
import {lireActeurDemo} from "@/lib/acteur-demo";
import PreuvePanneau from "../preuve-panneau";

export default async function Exemple() {
  await exigerAccesDemo();
  const acteur=await lireActeurDemo();
  if(acteur.revoque||!["courtier","responsable","collaborateur"].includes(acteur.role)) redirect("/demo-acteur");
  return <>
    <div className="entete-paies">
      <Link href="/courtier" aria-label="Retour aux dossiers"><span aria-hidden="true">‹</span>Thomas Martin <span>/</span> Décembre 2025</Link>
      <h1>Contrôle des revenus</h1>
    </div>
    <div className="courtier courtier-preuve-ouverte">
      <PreuvePanneau dossierId="" exemple preuve={{
        bulletin:true,employeur:"Atelier Exemple",contrat:"CDI",entree:"04/01/2019",cumul:2982000,nature:"imposable",
        documents:[{id:"specimen",nom:"Bulletin · Décembre 2025",pages:[1]}],
        fichierId:"specimen",page:1,totalPages:1,mediaType:"image/svg+xml",libelle:"Spécimen · Décembre 2025",
        titulaire:"Thomas Martin",mois:"2025-12",citation:"Net imposable",proposition:"2485.00",
        versionInterpretation:"",decisionHumaine:null
      }}/>
    </div>
  </>;
}
