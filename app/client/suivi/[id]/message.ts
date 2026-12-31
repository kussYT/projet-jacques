"use server";
import {exigerAccesDemo} from "@/lib/acces-demo";
import {exigerSuivi} from "@/lib/suivi-client";
import {lireActeurDemo} from "@/lib/acteur-demo";
import {database} from "@/lib/db";
import {revalidatePath} from "next/cache";

export async function publier(id:string,form:FormData){
  await exigerAccesDemo();
  await exigerSuivi(id);
  const texte=String(form.get("texte")??"").trim();
  if((await lireActeurDemo()).role!=="client"||!texte||texte.length>1000) throw new Error("Message refusé");
  await (await database()).query("INSERT INTO dossier_evenements(dossier_id,type,detail) VALUES($1,'message_client',$2)",[id,texte]);
  revalidatePath("/client/suivi/"+id);
  revalidatePath("/courtier");
}
