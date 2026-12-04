import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 2000,
});

export async function GET(request: Request) {
  const refus = verifierAccesDemo(request.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);
  if (!process.env.DATABASE_URL) {
    return Response.json({ database: "unconfigured" }, { status: 503 });
  }

  try {
    await pool.query("SELECT 1");
    return Response.json({ database: "ok" });
  } catch {
    return Response.json({ database: "unavailable" }, { status: 503 });
  }
}
