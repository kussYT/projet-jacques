import {redirect} from "next/navigation";
import {createHash} from "node:crypto";
import {database} from "@/lib/db";
import {exigerAccesDemo} from "@/lib/acces-demo";

export default async function Client({searchParams}:{searchParams:Promise<{invitation?:string|string[];cabinet?:string|string[]}>}) {
  const {invitation,cabinet}=await searchParams;
  if(invitation!==undefined){
    await exigerAccesDemo();
    const valide=typeof invitation==="string" && typeof cabinet==="string" &&
      (await (await database()).query(
        "SELECT 1 FROM invitations_projet WHERE empreinte=$1 AND cabinet=$2 AND expiration>now() AND utilisee IS NULL",
        [createHash("sha256").update(invitation).digest("hex"),cabinet])).rowCount;
    if(!valide) redirect("/client/invitation-inactive");
  }
  return <div className="page-title parcours">
    <p className="repere">Espace client</p>
    <h1>Mon projet immobilier</h1>
    <ol className="etapes">
      <li><a href="#projet"><b>1</b>Mon projet</a></li>
      <li><a href="#pieces"><b>2</b>Justificatifs</a></li>
      <li><a href="#envoi"><b>3</b>Transmission</a></li>
    </ol>
  </div>;
}
