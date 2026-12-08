import Link from "next/link";
import { euroCentimesPret, type DemandePiecePret, type EcheanceDossier, type PretEncours } from "@/lib/prets";
import { libelleQualiteEcheance, type QualiteEcheance } from "@/lib/lecture-credits";
import { libellesCompromis, type ChampCompromis } from "@/lib/compromis";
import { LIBELLE_TAUX, alerteFinanciereCritique, type VersionSimulation } from "@/lib/simulation";
import { SOUS_LOTS_FINANCEMENT, messageIsolationDemo } from "@/lib/financement-lots";
import { euros } from "@/lib/estimation";
import { gererCredits } from "./credits-actions";

type Commission = {
  id: string;
  date: string | null;
  montant_centimes: number | null;
  libelle: string;
  variante: string;
  page: number;
  fichier_id: string | null;
  decision_courtier: string | null;
};

type CompromisLigne = {
  champ: ChampCompromis;
  valeur: string | null;
  page: number | null;
  citation: string | null;
  illisible: boolean;
  fichierId: string | null;
};

export default function CreditsEncours({
  dossierId,
  prets,
  echeances,
  demandes,
  commissions,
  compromis,
  simulations,
  focus,
}: {
  dossierId: string;
  prets: PretEncours[];
  echeances: EcheanceDossier[];
  demandes: DemandePiecePret[];
  commissions: Commission[];
  compromis: CompromisLigne[];
  simulations: VersionSimulation[];
  focus: string | null;
}) {
  if (!prets.length && !echeances.length && !simulations.length) return null;
  const action = gererCredits.bind(null, dossierId);
  const derniere = simulations.at(-1) ?? null;
  const alerte = derniere
    ? alerteFinanciereCritique(derniere.resultat, derniere.hypotheses.revenuMensuel)
    : null;

  return (
    <section className="credits-encours">
      <h2>Crédits en cours · dossier C</h2>
      <p className="muted">
        Deux prêts fictifs proches, échéances sur relevé, rattachement manuel si ambigu.
        Clic sur une échéance → preuve à droite. Pas de fusion silencieuse.
      </p>

      <h3>Encours</h3>
      <ul className="pieces">
        {prets.map((pret) => (
          <li key={pret.id}>
            <span>
              <strong>{pret.code} · {pret.libelle}</strong>
              <small>
                {pret.creancier} · mensualité {euroCentimesPret(pret.mensualiteCentimes)}
                {pret.referenceOffre ? ` · offre ${pret.referenceOffre}` : ""}
                {pret.tableauRecu
                  ? " · tableau reçu"
                  : " · tableau manquant"}
              </small>
            </span>
            {pret.tableauRecu && pret.fichierTableauId && (
              <Link
                href={`/courtier?dossier=${encodeURIComponent(dossierId)}&preuve=${encodeURIComponent(pret.fichierTableauId)}&page=1&focus=tableau:${pret.code}`}
                scroll={false}
              >
                Ouvrir le tableau
              </Link>
            )}
          </li>
        ))}
      </ul>

      <h3>Échéances repérées sur relevé</h3>
      <ul className="pieces salaires-clic">
        {echeances.map((ech) => {
          const pret = prets.find((p) => p.id === ech.pretId);
          const cle = `echeance:${ech.id}`;
          const actif = focus === "echeance" || focus === cle;
          return (
            <li key={ech.id} data-active={actif ? "true" : undefined}>
              {ech.fichierId ? (
                <Link
                  href={`/courtier?dossier=${encodeURIComponent(dossierId)}&preuve=${encodeURIComponent(ech.fichierId)}&page=${ech.page}&citation=${encodeURIComponent(ech.libelle)}&focus=${encodeURIComponent(cle)}`}
                  scroll={false}
                >
                  <span>
                    <strong>
                      {libelleQualiteEcheance[ech.qualite as QualiteEcheance] ?? ech.qualite}
                      {" · "}
                      {ech.montantCentimes == null ? "—" : euroCentimesPret(ech.montantCentimes)}
                    </strong>
                    <small>
                      {ech.date ?? "date ?"} · p.{ech.page} · {ech.statut}
                      {pret ? ` · rattaché ${pret.code}` : " · non rattaché"}
                      {ech.fauxPositifPossible ? " · faux positif possible" : ""}
                    </small>
                  </span>
                </Link>
              ) : (
                <span>{ech.libelle}</span>
              )}
              {ech.alerteAmbiguite && (
                <p className="alerte-revenu" role="alert">{ech.alerteAmbiguite}</p>
              )}
              {ech.statut !== "ecartee" && ech.statut !== "retenue" && (
                <form action={action} className="actions-credits">
                  <input type="hidden" name="echeanceId" value={ech.id} />
                  <label>
                    Rattacher au prêt
                    <select name="pretId" defaultValue={ech.pretId ?? ""} required>
                      <option value="" disabled>Choisir…</option>
                      {prets.map((p) => (
                        <option key={p.id} value={p.id}>{p.code} · {euroCentimesPret(p.mensualiteCentimes)}</option>
                      ))}
                    </select>
                  </label>
                  <button name="action" value="retenir-echeance">Retenir le rattachement</button>
                </form>
              )}
              {ech.statut !== "ecartee" && (
                <form action={action} className="actions-credits">
                  <input type="hidden" name="echeanceId" value={ech.id} />
                  <button className="secondary" name="action" value="ecarter-echeance">
                    Écarter {ech.fauxPositifPossible ? "(faux positif)" : ""}
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      <h3>Demandes de pièces par prêt</h3>
      {demandes.length === 0 && <p className="muted">Aucune demande ouverte.</p>}
      <ul className="reception">
        {demandes.map((d) => {
          const pret = prets.find((p) => p.id === d.pretId);
          return (
            <li key={d.id}>
              <strong>{pret?.code ?? d.pretId} · {d.typePiece}</strong>
              <span>{d.statut}{d.detail ? ` — ${d.detail}` : ""}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted">Réception liée à un seul prêt : la demande de l’autre prêt reste ouverte (pas de fermeture croisée).</p>

      <h3>Commissions d’intervention</h3>
      {commissions.length === 0 && <p className="muted">Aucune ligne signalée.</p>}
      <ul className="pieces">
        {commissions.map((c) => (
          <li key={c.id}>
            {c.fichier_id ? (
              <Link
                href={`/courtier?dossier=${encodeURIComponent(dossierId)}&preuve=${encodeURIComponent(c.fichier_id)}&page=${c.page}&focus=commission:${c.id}`}
                scroll={false}
              >
                <span>
                  <strong>{c.libelle}</strong>
                  <small>
                    {c.date ?? "—"} · {c.montant_centimes == null ? "—" : euroCentimesPret(c.montant_centimes)}
                    {" · "}{c.variante} · p.{c.page}
                  </small>
                </span>
              </Link>
            ) : <span>{c.libelle}</span>}
            {c.decision_courtier
              ? <p className="muted">Décision courtier · {c.decision_courtier}</p>
              : (
                <form action={action} className="actions-credits">
                  <input type="hidden" name="commissionId" value={c.id} />
                  <label>
                    Décision dossier (revue humaine, sans seuil inventé)
                    <input name="decision" maxLength={500} required placeholder="Ex. noter / ignorer pour cette démo" />
                  </label>
                  <button name="action" value="decision-commission">Enregistrer la décision</button>
                </form>
              )}
          </li>
        ))}
      </ul>

      <h3>Compromis</h3>
      <ul className="pieces salaires-clic">
        {compromis.map((c) => (
          <li key={c.champ}>
            {c.fichierId && c.page ? (
              <Link
                href={`/courtier?dossier=${encodeURIComponent(dossierId)}&preuve=${encodeURIComponent(c.fichierId)}&page=${c.page}&citation=${encodeURIComponent(c.citation ?? c.champ)}&focus=compromis:${c.champ}`}
                scroll={false}
              >
                <span>
                  <strong>{libellesCompromis[c.champ]}</strong>
                  <small>
                    {c.illisible ? "Illisible — signalé" : c.valeur ?? "—"}
                    {c.page ? ` · p.${c.page}` : ""}
                  </small>
                </span>
              </Link>
            ) : (
              <span>
                <strong>{libellesCompromis[c.champ]}</strong>
                <small>{c.illisible ? "Illisible" : c.valeur ?? "—"}</small>
              </span>
            )}
          </li>
        ))}
      </ul>

      <h3>Simulations indicatives versionnées</h3>
      <p className="muted">{LIBELLE_TAUX}. Comparer les versions (frais / taux hypothèse).</p>
      {alerte && <div className="alerte-revenu" role="alert"><strong>Alerte financière</strong><p>{alerte}</p></div>}
      <ul className="pieces">
        {simulations.map((s) => (
          <li key={s.id}>
            <span>
              <strong>{s.label}</strong>
              <small>
                Mensualité {euros.format(s.resultat.mensualite)}
                {" · "}endettement {s.resultat.endettement.toFixed(1)} %
                {" · "}reste {euros.format(s.resultat.reste)}
                {" · "}frais acq. {euros.format(s.hypotheses.fraisAcquisition)}
                {" · "}garantie {euros.format(s.hypotheses.fraisGarantie)}
              </small>
            </span>
          </li>
        ))}
      </ul>
      <form action={action} className="actions-credits">
        <label>{LIBELLE_TAUX}
          <input name="tauxHypothese" type="number" min={0} max={30} step={0.01} defaultValue={3.45} required />
        </label>
        <label>Durée (années)
          <input name="dureeAnnees" type="number" min={1} max={30} defaultValue={25} required />
        </label>
        <label>Frais d’acquisition (€)
          <input name="fraisAcquisition" type="number" min={0} max={100000000} step={1} defaultValue={18000} required />
        </label>
        <label>Frais de garantie (€)
          <input name="fraisGarantie" type="number" min={0} max={100000000} step={1} defaultValue={3500} required />
        </label>
        <button name="action" value="nouvelle-simulation">Enregistrer une nouvelle version</button>
      </form>

      <div className="financement-isoles">
        <h3>Évolutions de financement isolées</h3>
        <p className="muted">{messageIsolationDemo()}</p>
        <ul>
          {SOUS_LOTS_FINANCEMENT.map((lot) => (
            <li key={lot.id}><strong>{lot.titre}</strong> — {lot.statut.replaceAll("_", " ")} · {lot.exigence}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
