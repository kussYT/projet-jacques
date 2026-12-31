import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";
import {
  agregatsCabinet,
  agencesDuCabinet,
  boiteCourtier,
  cabinetParId,
  membresDuCabinet,
  rdvDuMembre,
} from "@/lib/cabinets";
import { cabinetsDemo } from "@/lib/personnes";
import { database } from "@/lib/db";
import Link from "next/link";
import { basculerBoite, mettreAJourCabinet, reattribuerDossier, revoquerMembre } from "./actions";

export const dynamic = "force-dynamic";

export default async function CabinetPage() {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();

  if (acteur.revoque) {
    return (
      <section className="page-title">
        <h1>Cabinet</h1>
        <p role="alert">Accès révoqué — invitation inactive.</p>
        <p><Link href="/demo-acteur">Changer d’acteur</Link></p>
      </section>
    );
  }

  if (!acteur.cabinetId || (acteur.role !== "responsable" && acteur.role !== "courtier")) {
    return (
      <section className="page-title">
        <h1>Cabinet</h1>
        <p className="muted">Réservé au responsable ou courtier d’un cabinet. Actuel : {acteur.label}.</p>
        <p><Link href="/demo-acteur">Choisir un acteur cabinet</Link></p>
      </section>
    );
  }

  const cabinet = await cabinetParId(acteur.cabinetId);
  const membres = await membresDuCabinet(acteur.cabinetId);
  const agences = await agencesDuCabinet(acteur.cabinetId);
  const agregats = acteur.role === "responsable" ? await agregatsCabinet(acteur.cabinetId) : null;
  const boite = acteur.membreId ? await boiteCourtier(acteur.membreId) : null;
  const rdvs = acteur.membreId ? await rdvDuMembre(acteur.membreId) : [];
  const db = await database();
  const { rows: dossiersCabinet } = await db.query(
    `SELECT id, nom, statut, cabinet_id, agence_id FROM dossiers
     WHERE cabinet_id = $1 OR cabinet_destinataire = $1 ORDER BY created_at DESC LIMIT 20`,
    [acteur.cabinetId],
  );

  return (
    <>
      <div className="page-title">
        <h1>Espace cabinet</h1><p>Paramètres de démonstration. Aucune connexion externe à la messagerie ou au calendrier.</p>
        <p className="muted">{acteur.label} · <Link href="/demo-acteur">changer d’acteur</Link></p>
      </div>

      {cabinet && (
        <section>
          <h2>Fiche cabinet</h2>
          <p><strong>{cabinet.nom}</strong></p>
          <p className="muted">SIRET {cabinet.siret ?? "—"} · ORIAS {cabinet.orias ?? "—"}</p>
          <p className="muted">Siège : {cabinet.siege ?? "—"}</p>
          <p className="muted">Justification : {cabinet.justification ?? "—"}</p>
          <p className="muted">
            Vérifié : {cabinet.verifieLe ? new Date(cabinet.verifieLe).toLocaleString("fr-FR", { timeZone: "Europe/Paris" }) : "non"}
            {" · "}Revue : {cabinet.revuePeriodiqueLe ? new Date(cabinet.revuePeriodiqueLe).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "—"}
          </p>
          {acteur.role === "responsable" && (
            <form action={mettreAJourCabinet} className="formulaire" style={{ maxWidth: "32rem" }}>
              <label>Siège<input name="siege" defaultValue={cabinet.siege ?? ""} /></label>
              <label>SIRET<input name="siret" defaultValue={cabinet.siret ?? ""} /></label>
              <label>ORIAS<input name="orias" defaultValue={cabinet.orias ?? ""} /></label>
              <label>Justification<textarea name="justification" defaultValue={cabinet.justification ?? ""} rows={2} /></label>
              <button type="submit">Enregistrer</button>
            </form>
          )}
        </section>
      )}

      <section>
        <h2>Membres & invitations</h2>
        <ul>
          {membres.map((m) => (
            <li key={m.id}>
              <strong>{m.nom}</strong> · {m.role} · {m.invitationStatut}
              {!m.actif && m.revoqueLe ? ` · révoqué` : ""}
              {acteur.role === "responsable" && m.actif && m.role !== "responsable" && (
                <form action={revoquerMembre} style={{ display: "inline", marginLeft: ".5rem" }}>
                  <input type="hidden" name="membreId" value={m.id} />
                  <button type="submit">Révoquer</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Agences liées</h2>
        <ul>
          {agences.map((a) => (
            <li key={a.id}><strong>{a.nom}</strong> · invitation {a.invitationStatut}</li>
          ))}
        </ul>
        <p className="muted">Les agences actives voient uniquement statuts de leurs dossiers — jamais les pièces.</p>
      </section>

      <section id="agenda">
        <h2>Boîte courtier & calendrier</h2>
        {boite ? (
          <p>
            Boîte : {boite.connectee ? "connectée" : "déconnectée / révoquée"}
            {boite.revoqueeLe ? ` depuis ${new Date(boite.revoqueeLe).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}` : ""}
          </p>
        ) : (
          <p className="muted">Aucune boîte pour cet acteur.</p>
        )}
        {acteur.membreId && (
          <form action={basculerBoite}>
            <input type="hidden" name="connectee" value={boite?.connectee ? "0" : "1"} />
            <button type="submit">{boite?.connectee ? "Révoquer / déconnecter la boîte" : "Connecter la boîte (optionnel)"}</button>
          </form>
        )}
        <h3>RDV</h3>
        {rdvs.length === 0 && <p className="muted">Aucun RDV.</p>}
        <ul>
          {rdvs.map((r) => (
            <li key={r.id}>
              {new Date(r.debut).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} — {r.titre}
              {" · "}
              <Link href={`/courtier?dossier=${r.dossierId}`}>dossier</Link>
            </li>
          ))}
        </ul>
      </section>

      {acteur.role === "responsable" && agregats && (
        <section>
          <h2>Pilotage — agrégats</h2>
          <p className="muted">Export sans données pièces.</p>
          <h3>Volumes par statut</h3>
          <ul>{agregats.volumesParStatut.map((v) => <li key={v.statut}>{v.statut} : {v.n}</li>)}</ul>
          <h3>Contacts par agence</h3>
          <ul>{agregats.contactsParAgence.map((a) => <li key={a.agence}>{a.agence} : {a.n}</li>)}</ul>
          <h3>Relances</h3>
          <ul>{agregats.relancesParStatut.map((r) => <li key={r.statut}>{r.statut} : {r.n}</li>)}</ul>
          <p>
            <a
              className="button secondary"
              href={`/cabinet/export-agregats`}
            >
              Télécharger JSON agrégats
            </a>
          </p>
          <p className="muted">Formation : voir <code>fixtures/cabinets-agences/prise-en-main.md</code>.</p>
        </section>
      )}

      {acteur.role === "responsable" && (
        <section>
          <h2>Réattribution</h2>
          <ul>
            {dossiersCabinet.map((d) => (
              <li key={d.id} style={{ marginBottom: ".75rem" }}>
                <strong>{d.nom}</strong> · {d.statut}
                {d.agence_id ? ` · origine ${d.agence_id}` : ""}
                <form action={reattribuerDossier} style={{ display: "flex", flexWrap: "wrap", gap: ".35rem", marginTop: ".25rem" }}>
                  <input type="hidden" name="dossierId" value={d.id} />
                  <select name="vers" defaultValue="cabinet-fictif-sud">
                    {Object.entries(cabinetsDemo).map(([id, label]) => (
                      <option key={id} value={id} disabled={id === acteur.cabinetId}>{label}</option>
                    ))}
                  </select>
                  <input name="motif" placeholder="Motif" defaultValue="Réattribution démo" />
                  <button type="submit">Réattribuer</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
