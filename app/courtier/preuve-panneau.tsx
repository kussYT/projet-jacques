"use client";
import Icone from "../icones";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { revoirNet } from "./revoir-net";

export type PreuveSelection = {
  fichierId: string;
  page: number;
  totalPages: number;
  mediaType: string;
  libelle: string;
  titulaire: string | null;
  mois: string | null;
  citation: string | null;
  proposition: string | null;
  versionInterpretation: string;
  decisionHumaine: {
    montant: string | null;
    citation: string | null;
    decision: string;
  } | null;
};

export default function PreuvePanneau({
  dossierId,
  preuve,
}: {
  dossierId: string;
  preuve: PreuveSelection | null;
}) {
  const router = useRouter();
  const panneau = useRef<HTMLElement>(null);
  useEffect(() => {
    panneau.current?.scrollIntoView({ block: "start" });
  }, [preuve?.fichierId, preuve?.page]);
  const [erreur, setErreur] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  if (!preuve) {
    return (
      <aside className="preuve-panneau preuve-vide" aria-label="Panneau de preuve">
        <h2>Preuve</h2>
        <p className="muted">Cliquez un montant ou un prénom pour ouvrir la pièce source à droite.</p>
      </aside>
    );
  }

  const src = `/document-analyse/${preuve.fichierId}#page=${preuve.page}`;
  const fermer = () => {
    const params = new URLSearchParams({ dossier: dossierId });
    router.push(`/courtier?${params.toString()}`);
  };

  return (
    <aside ref={panneau} className="preuve-panneau" aria-label="Panneau de preuve">
      <div className="lecteur">
      <div className="preuve-entete">
        <div>
          <h2><Icone nom="pieces"/> {preuve.libelle}</h2>
          <p className="muted">
            {preuve.titulaire ?? "Titulaire non lu"}
            {preuve.mois ? ` · ${preuve.mois}` : ""}
            {" · page "}{preuve.page}/{preuve.totalPages}
          </p>
        </div>
        <button type="button" className="secondary" onClick={fermer}>Fermer</button>
      </div>

      <div className="preuve-outils">
        <button type="button" className="secondary" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))} aria-label="Zoom arrière">−</button>
        <span>{Math.round(zoom * 100)} %</span>
        <button type="button" className="secondary" onClick={() => setZoom((z) => Math.min(2.4, z + 0.2))} aria-label="Zoom avant">+</button>
        <a href={src} target="_blank" rel="noreferrer">Nouvel onglet</a>
      </div>

      <div className="preuve-cadre" style={{ ["--preuve-zoom" as string]: String(zoom) }}>
        {erreur ? (
          <p role="alert">Aperçu indisponible. <a href={src} target="_blank" rel="noreferrer">Ouvrir la pièce</a></p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/document-analyse/${preuve.fichierId}?apercu=${preuve.page}`}
            onError={() => setErreur(true)} alt={preuve.libelle} className="preuve-media" />
        )}
        {preuve.citation && (
          <div className="preuve-surbrillance" role="status">
            Zone citée · « {preuve.citation} »
          </div>
        )}
      </div>

      </div>
      <section className="preuve-correction">
        <p className="repere">Contrôle des revenus</p>
        <h2>{preuve.titulaire ?? "Titulaire à vérifier"}</h2>
        <p>{preuve.libelle} · {preuve.mois ?? "Période à vérifier"}</p>
        <h3>Correction du montant</h3>
        {preuve.decisionHumaine ? (
          <p className="preuve-humaine" data-decision={preuve.decisionHumaine.decision}>
            Décision humaine conservée · {preuve.decisionHumaine.decision}
            {preuve.decisionHumaine.montant ? ` · ${preuve.decisionHumaine.montant}` : " · illisible"}
            {preuve.decisionHumaine.citation ? ` · « ${preuve.decisionHumaine.citation} »` : ""}
          </p>
        ) : (
          <p className="muted">Proposition : {preuve.proposition ?? "aucune"} — aucune relance OCR automatique.</p>
        )}
        <p className="muted preuve-aide-actions">
          <strong>Confirmer</strong> = accepter la proposition telle quelle.
          {" "}
          <strong>Corriger</strong> = enregistrer le montant saisi (recalcule le revenu retenu).
          {" "}
          <strong>Illisible</strong> = pièce illisible, sans montant.
        </p>
        <form
          className="form-revue-net"
          onSubmit={(event) => {
            event.preventDefault();
            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            const form = new FormData(event.currentTarget, submitter);
            if (!form.get("decision") && submitter?.value) form.set("decision", submitter.value);
            startTransition(async () => {
              try {
                await revoirNet(preuve.fichierId, preuve.page, preuve.versionInterpretation, form);
                setMessage("Décision enregistrée. Le revenu retenu est recalculé (hypothèse H-base).");
                router.refresh();
              } catch {
                setMessage("Enregistrement impossible — vérifiez le montant et la ligne source.");
              }
            });
          }}
        >
          <label>Montant (€)
            <input
              name="montant"
              inputMode="decimal"
              defaultValue={preuve.decisionHumaine?.montant ?? preuve.proposition ?? ""}
            />
          </label>
          <label>Ligne du bulletin
            <input
              name="citation"
              maxLength={300}
              defaultValue={preuve.decisionHumaine?.citation ?? preuve.citation ?? ""}
            />
          </label>
          <div className="bouton-groupe">
            {(preuve.proposition || preuve.citation) && !preuve.decisionHumaine && (
              <button type="submit" name="decision" value="confirmer" disabled={pending}
                title="Accepter la proposition affichée sans la modifier">
                Confirmer la proposition
              </button>
            )}
            <button type="submit" name="decision" value="corriger" disabled={pending}
              title="Enregistrer le montant saisi comme correction humaine">
              Enregistrer la correction
            </button>
            <button type="submit" name="decision" value="illisible" className="secondary" disabled={pending}
              title="Marquer ce bulletin comme illisible">
              Illisible
            </button>
          </div>
        </form>
        <p aria-live="polite">{message}</p>
      </section>
    </aside>
  );
}
