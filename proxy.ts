import { NextResponse, type NextRequest } from "next/server";
import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";

export function proxy(requete: NextRequest) {
  const refus = verifierAccesDemo(requete.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);

  const reponse = NextResponse.next();
  reponse.headers.set("Cache-Control", "private, no-store");
  reponse.headers.set("X-Robots-Tag", "noindex, nofollow");
  return reponse;
}
