import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { dossiersVisiblesPour } from "@/lib/cabinets";
import { lireJournal } from "@/lib/journal";
import { database } from "@/lib/db";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AgencePage({
  searchParams,
}: {
  searchParams: Promise<{ dossier?: string }>;
}) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  const { dossier: dossierId } = await searchParams;

  if (acteur.role !== "agence" || !acteur.agenceId) {
    return (
      <section className="page-title">
        <h1>Espace agence</h1>
        <p className="muted">Sélectionnez un acteur agence (Orpi A / Orpi B fictifs).</p>
        <p><Link href="/demo-acteur">Choisir un acteur</Link></p>
      </section>
    );
  }

  const rows = await dossiersVisiblesPour(acteur);
  const selection = rows.find((r) => r.id === dossierId) ?? null;
  const journal = selection ? await lireJournal(selection.id, "agence") : [];

  // Tentative URL pièce : on affiche le lien pour la recette (doit aboutir à 403).
  let pieceId: string | null = null;
  if (selection) {
    const db = await database();
    const { rows: pieces } = await db.query(
      `SELECT id FROM fichiers_analyses WHERE dossier_id::text = $1 LIMIT 1`,
      [selection.id],
    );
    pieceId = pieces[0]?.id ?? null;
  }

  return (
    <>
      <div className="page-title">
        <h1>Espace agence</h1>
        <p className="muted">
          {acteur.label} · isolation dossiers · <strong>aucun accès pièces</strong>
          {" · "}
          <Link href="/demo-acteur">changer d’acteur</Link>
        </p>
      </div>

      <div className="courtier">
        <section className="inbox">
          <h2>Dossiers de l’agence <span className="compte">{rows.length}</span></h2>
          {rows.length === 0 && <p>Aucun dossier pour cette agence.</p>}
          <ul className="dossiers">
            {rows.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/agence?dossier=${encodeURIComponent(row.id)}`}
                  aria-current={row.id === selection?.id ? "page" : undefined}
                >
                  <strong>{row.nom}</strong>
                  <span>{row.statut}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {selection && (
          <section className="details">
            <h2>{selection.nom}</h2>
            <p>Statut autorisé : <strong>{selection.statut}</strong></p>
            <p className="muted">Origine visible côté cabinet uniquement en détail courtier.</p>

            <h3>Journal filtré</h3>
            {journal.length === 0 && <p className="muted">Aucune entrée.</p>}
            <ul>
              {journal.map((e) => (
                <li key={e.id}>
                  {new Date(e.date).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}
                  {" — "}{e.type}{e.detail ? ` · ${e.detail}` : ""}
                </li>
              ))}
            </ul>

            <h3>Contrôle point d’arrêt — pièces</h3>
            <p className="muted">
              Une agence ne doit jamais obtenir le contenu d’une pièce.
              Cliquez le lien ci-dessous : réponse attendue <strong>403</strong>.
            </p>
            {pieceId ? (
              <p>
                <a href={`/document-analyse/${pieceId}`}>Tenter /document-analyse/… (doit refuser)</a>
                {" · "}
                <a href={`/piece/${selection.id}`}>Tenter /piece/… (doit refuser)</a>
              </p>
            ) : (
              <p className="muted">Pas de pièce seedée sur ce dossier — ouvrir Léa Petit (Orpi A) pour le test 403.</p>
            )}
          </section>
        )}
      </div>
    </>
  );
}
