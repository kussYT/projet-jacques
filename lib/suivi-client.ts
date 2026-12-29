import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { createHash } from "node:crypto";
import { database } from "./db";

export function empreinteSuivi(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export async function exigerSuivi(id: string) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const secret = (await cookies()).get("suivi_" + id)?.value;
  if (!secret) notFound();
  const db = await database();
  const result = await db.query(
    "SELECT 1 FROM dossiers WHERE id::text = $1 AND suivi_hash = $2",
    [id, empreinteSuivi(secret)],
  );
  if (!result.rowCount) notFound();
}
