"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";
import { ecrireActeurDemo, estCodeActeur } from "@/lib/acteur-demo";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function choisirActeur(form: FormData) {
  await exigerAccesDemo();
  const code = String(form.get("acteur") ?? "");
  if (!estCodeActeur(code)) return;
  await ecrireActeurDemo(code);
  revalidatePath("/", "layout");
  const retour = String(form.get("retour") ?? "/courtier");
  redirect(retour.startsWith("/") ? retour : "/courtier");
}
