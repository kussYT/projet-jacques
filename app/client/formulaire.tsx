"use client";
import {useFragment} from "../fragment";
import Icone from "../icones";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { bulletinDemo, estimation, euros } from "@/lib/estimation";
import { biens, dateParis, situations, tailleDossier, taillePiece } from "@/lib/dossier";
import {
  comptesPersonnels,
  groupesJustificatifs,
  libelleMoisCourt,
  type CompteChecklist,
  type CreditChecklist,
} from "@/lib/checklist-pieces";
import { cabinetsDemo, situationsFamiliales } from "@/lib/personnes";
import { LIBELLE_FORMATS_DEPOT } from "@/lib/formats-depot-client";
import { deposer } from "./actions";
import Depot from "./depot";

const BROUILLON_CLE = "jacques-demo-brouillon-v1";

const champs = [
  { id: "prix", label: "Prix du bien (€)", min: 1, max: 100000000 },
  { id: "apport", label: "Apport (€)", min: 0, max: 100000000 },
  { id: "duree", label: "Durée (années)", min: 1, max: 30 },
  { id: "taux", label: "Taux annuel facultatif (%)", min: 0, max: 30, step: 0.01 },
  { id: "revenu", label: "Revenus mensuels de l’emprunteur (€)", min: 0, max: 100000000 },
  { id: "charges", label: "Crédits en cours par mois (€)", min: 0, max: 100000000 },
] as const;

type Brouillon = {
  nom: string;
  nomEmprunteur: string;
  nomCoemprunteur: string;
  valeurs: Record<(typeof champs)[number]["id"], number>;
  situation: string;
  situationCo: string;
  debut: string;
  debutCo: string;
  coemprunteur: boolean;
  revenuCoemprunteur: number;
  situationFamiliale: string;
  typeBien: string;
  cabinet: string;
  nbCredits: number;
  tauxSaisi?: string;
  nbEmp?: number;
  nbCo?: number;
  avisCommun?: boolean;
  compteJoint: boolean;
};

const defauts: Brouillon = {
  nom: "Camille Martin & Jordan Leroy",
  nomEmprunteur: "Camille Martin",
  nomCoemprunteur: "Jordan Leroy",
  valeurs: { prix: 170000, apport: 25000, duree: 25, taux: 0, revenu: 2400, charges: 0 },
  situation: "salarie",
  situationCo: "salarie",
  debut: "",
  debutCo: "",
  coemprunteur: false,
  revenuCoemprunteur: 0,
  situationFamiliale: "concubinage",
  typeBien: "ancien",
  cabinet: "cabinet-fictif-nord",
  nbCredits: 0,
  compteJoint: false,
};

function sauverBrouillon(data: Brouillon) {
  try {
    localStorage.setItem(BROUILLON_CLE, JSON.stringify(data));
  } catch {
    /* quota */
  }
}

function chargerBrouillon(): Brouillon | null {
  try {
    const brut = localStorage.getItem(BROUILLON_CLE);
    if (!brut) return null;
    return { ...defauts, ...JSON.parse(brut) as Brouillon };
  } catch {
    return null;
  }
}

export default function Formulaire() {
  const router = useRouter();
  const [tauxSaisi, setTauxSaisi] = useState("");
  const [valeurs, setValeurs] = useState(defauts.valeurs);
  const [situation, setSituation] = useState(defauts.situation);
  const [situationCo, setSituationCo] = useState(defauts.situationCo);
  const [debut, setDebut] = useState(defauts.debut);
  const [debutCo, setDebutCo] = useState(defauts.debutCo);
  const [coemprunteur, setCoemprunteur] = useState(defauts.coemprunteur);
  const [revenuCoemprunteur, setRevenuCoemprunteur] = useState(defauts.revenuCoemprunteur);
  const [situationFamiliale, setSituationFamiliale] = useState(defauts.situationFamiliale);
  const [typeBien, setTypeBien] = useState(defauts.typeBien);
  useEffect(() => {
    function avertir(event: BeforeUnloadEvent) {
      if (!Array.from(document.querySelectorAll<HTMLInputElement>('.client-grid input[type=file]')).some(input => input.files?.length)) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, []);
  const params=useSearchParams();
  const [invitation]=useState(()=>params.get("invitation"));
  const [cabinet, setCabinet] = useState(()=>invitation!==null ? params.get("cabinet")??"" : defauts.cabinet);
  const [nom, setNom] = useState(defauts.nom);
  const [nomEmprunteur, setNomEmprunteur] = useState(defauts.nomEmprunteur);
  const [nomCoemprunteur, setNomCoemprunteur] = useState(defauts.nomCoemprunteur);
  const [nbCredits, setNbCredits] = useState(defauts.nbCredits);
  const [compteJoint, setCompteJoint] = useState(defauts.compteJoint);
  const [empreintes, changerEmpreintes] = useState<Record<string,string>>({});
  const versions = useRef(new Map<string,number>());
  const recues = useMemo(()=>{
    const uniques=new Map<string,string>();
    for(const [cle,hash] of Object.entries(empreintes)) if(!uniques.has(hash)) uniques.set(hash,cle);
    return new Set(uniques.values());
  },[empreintes]);
  const doublon=recues.size<Object.keys(empreintes).length;
  const [erreur, setErreur] = useState("");
  const fragment=useFragment();
  useEffect(()=>{
    if(["#pieces","#envoi","#projet"].includes(fragment)) {
      document.querySelector(".parcours")?.scrollIntoView({block:"start"});
    }
  },[fragment]);
  const [envoi, setEnvoi] = useState(false);
  const [brouillonMsg, setBrouillonMsg] = useState("");
  const resultat = estimation(
    valeurs.prix,
    valeurs.apport,
    valeurs.duree || 1,
    valeurs.taux,
    valeurs.revenu + (coemprunteur ? revenuCoemprunteur : 0),
    valeurs.charges,
  );

  const reference = dateParis();
  const entrees = useMemo(() => [
    {
      role: "emprunteur" as const,
      situation,
      debutCdi: debut || null,
      nom: nomEmprunteur,
    },
    ...(coemprunteur
      ? [{
        role: "coemprunteur" as const,
        situation: situationCo,
        debutCdi: debutCo || null,
        nom: nomCoemprunteur,
      }]
      : []),
  ], [situation, debut, nomEmprunteur, coemprunteur, situationCo, debutCo, nomCoemprunteur]);

  const [nbEmp, setNbEmp] = useState(1);
  const [nbCo, setNbCo] = useState(1);
  const [avisCommun, setAvisCommun] = useState(false);
  const comptes: CompteChecklist[] = useMemo(() => {
    const liste = comptesPersonnels("emprunteur", nomEmprunteur || "Emprunteur", nbEmp);
    if (coemprunteur) {
      liste.push(...comptesPersonnels("coemprunteur", nomCoemprunteur || "Co-emprunteur", nbCo));
    }
    if (compteJoint && coemprunteur) {
      liste.push({
        id: "compte_joint_1",
        libelle: "Compte joint",
        type: "joint",
      });
    }
    return liste;
  }, [nbEmp, nbCo, coemprunteur, compteJoint, nomEmprunteur, nomCoemprunteur]);

  const credits: CreditChecklist[] = useMemo(
    () => Array.from({ length: Math.max(0, Math.min(5, nbCredits)) }, (_, i) => ({
      id: `pret_${i + 1}`,
      libelle: `Crédit ${i + 1}`,
    })),
    [nbCredits],
  );

  const groupes = useMemo(
    () => groupesJustificatifs(entrees, reference, {
      avisCommun: coemprunteur && avisCommun,
      comptes,
      credits,
      recues,
    }),
    [entrees, reference, avisCommun, coemprunteur, comptes, credits, recues],
  );

  const persister = (patch: Partial<Brouillon> = {}) => {
    sauverBrouillon({
      nom,
      nomEmprunteur,
      nomCoemprunteur,
      valeurs,
      situation,
      situationCo,
      debut,
      debutCo,
      coemprunteur,
      revenuCoemprunteur,
      situationFamiliale,
      typeBien, cabinet,
      nbCredits,
      tauxSaisi, nbEmp, nbCo, avisCommun, compteJoint,
      ...patch,
    });
  };

  const reprendreBrouillon = () => {
    const data = chargerBrouillon();
    if (!data) {
      setBrouillonMsg("Aucun brouillon local trouvé.");
      return;
    }
    setNom(data.nom);
    setNomEmprunteur(data.nomEmprunteur);
    setNomCoemprunteur(data.nomCoemprunteur);
    setValeurs(data.valeurs);
    setTauxSaisi(data.tauxSaisi ?? "");
    setSituation(data.situation);
    setSituationCo(data.situationCo);
    setDebut(data.debut);
    setDebutCo(data.debutCo);
    setCoemprunteur(data.coemprunteur);
    setRevenuCoemprunteur(data.revenuCoemprunteur);
    setSituationFamiliale(data.situationFamiliale);
    setTypeBien(data.typeBien);
    if(invitation===null) setCabinet(data.cabinet);
    setNbCredits(data.nbCredits ?? 0);
    setNbEmp(data.nbEmp ?? 1);
    setNbCo(data.nbCo ?? 1);
    setAvisCommun(Boolean(data.avisCommun));
    setCompteJoint(Boolean(data.compteJoint));
    setBrouillonMsg("Brouillon local repris (reprise après coupure).");
  };

  const marquerRempli = useCallback(async (cle:string, rempli:boolean, fichier?:File) => {
    const version=(versions.current.get(cle)??0)+1;
    versions.current.set(cle,version);
    let hash="";
    if(rempli && fichier){
      try {
        hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await fichier.arrayBuffer()))).join(".");
      } catch {
        // Le serveur vérifie systématiquement le contenu, même sans Web Crypto.
        hash=cle;
      }
    }
    if(versions.current.get(cle)!==version) return;
    changerEmpreintes(prev=>{
      if(!hash && !prev[cle]) return prev;
      const next={...prev};
      if(hash) next[cle]=hash;
      else delete next[cle];
      return next;
    });
  },[]);

  const groupesParOrganisation = {
    personne: groupes.filter((g) => g.organisation === "personne"),
    commun: groupes.filter((g) => g.organisation === "commun"),
    compte: groupes.filter((g) => g.organisation === "compte"),
    credit: groupes.filter((g) => g.organisation === "credit"),
  };

  return (
    <form
      onInvalidCapture={(event)=>{
        const form=event.currentTarget;
        const premier=form.querySelector<HTMLElement>(":invalid:not(fieldset)");
        if (premier && event.target===premier) {
          location.hash=premier.closest("#projet")?"projet":"envoi";
          requestAnimationFrame(()=>premier.focus());
        }
      }}
      onKeyDown={event=>{
        if(event.key==="Enter" && event.target instanceof HTMLInputElement && event.target.closest("#projet")) {
          event.preventDefault();
          location.hash="pieces";
        }
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (envoi) return;
        if(doublon){
          setErreur("Un fichier apparaît plusieurs fois. Retourne aux justificatifs pour retirer la copie.");
          return;
        }
        setErreur("");
        const form = new FormData(event.currentTarget);
        const slots = groupes.flatMap((g) => g.slots);
        let total = 0;
        for (const slot of slots) {
          const fichier = form.get(slot.cle);
          if (!(fichier instanceof File) || !fichier.size) continue;
          if (fichier.size > taillePiece) {
            setErreur(`${slot.libelle} — 10 Mo maximum.`);
            return;
          }
          total += fichier.size;
        }
        if (total > tailleDossier) {
          setErreur("Les pièces jointes dépassent 25 Mo au total.");
          return;
        }
        setEnvoi(true);
        try {
          const resultatDepot = await deposer(form);
          if (resultatDepot.erreur) {
            setErreur(resultatDepot.erreur);
          } else {
            localStorage.removeItem(BROUILLON_CLE);
            router.push(`/client/suivi/${resultatDepot.id}`);
            return;
          }
        } catch {
          setErreur("Le dossier n’a pas pu être envoyé. Vérifie les champs et la pièce jointe, puis réessaie.");
        }
        setEnvoi(false);
      }}
      data-etape={fragment==="#envoi"?"envoi":fragment==="#pieces"?"pieces":"projet"}
      className="client-grid"
    >
      <section id="projet" className="projet">
        <h2><Icone nom="accueil"/> Projet et situation</h2>
        <p className="muted">Champs enregistrés sur cet appareil · pièces à joindre à nouveau après actualisation.</p>
        <button type="button" className="secondary reprendre" onClick={reprendreBrouillon}>Reprendre le brouillon</button>
        {brouillonMsg && <p className="muted" role="status">{brouillonMsg}</p>}
        <label>Nom du dossier fictif<input name="nom" value={nom} onChange={(e) => { setNom(e.target.value); persister({ nom: e.target.value }); }} maxLength={100} required /></label>
        <div className="champs">
          <label>Prénom et nom de l’emprunteur
            <input name="nomEmprunteur" value={nomEmprunteur} onChange={(e) => { setNomEmprunteur(e.target.value); persister({ nomEmprunteur: e.target.value }); }} maxLength={100} required />
          </label>
          <label>Situation familiale
            <select name="situationFamiliale" value={situationFamiliale} onChange={(e) => { setSituationFamiliale(e.target.value); persister({ situationFamiliale: e.target.value }); }}>
              {Object.entries(situationsFamiliales).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Cabinet destinataire (démo)
            {invitation!==null && <><input type="hidden" name="invitation" value={invitation}/><input type="hidden" name="cabinetDestinataire" value={cabinet}/></>}
            <select disabled={invitation!==null} name="cabinetDestinataire" value={cabinet} onChange={(e) => { setCabinet(e.target.value); persister({ cabinet: e.target.value }); }} required>
              {Object.entries(cabinetsDemo).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Type de bien<select name="typeBien" value={typeBien} onChange={e=>{setTypeBien(e.target.value);persister({typeBien:e.target.value});}}>
            {Object.entries(biens).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label>Situation professionnelle de l’emprunteur<select name="situation" value={situation} onChange={(event) => { setSituation(event.target.value); persister({ situation: event.target.value }); }}>
            {Object.entries(situations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          {situation === "cdi" && <label>Début du CDI de l’emprunteur
            <input name="debutCDI" type="date" min="1900-01-01" max={dateParis()} value={debut} onChange={(event) => { setDebut(event.target.value); persister({ debut: event.target.value }); }} required />
          </label>}
          {champs.map((champ) => <label key={champ.id}>{champ.label}
            <input name={champ.id} type="number" min={champ.min} max={champ.id === "apport" ? valeurs.prix : champ.max} step={"step" in champ ? champ.step : 1}
              value={champ.id === "taux" ? tauxSaisi : valeurs[champ.id]} onChange={(event) => {
                if (champ.id === "taux") setTauxSaisi(event.target.value);
                const next = { ...valeurs, [champ.id]: Number(event.target.value) };
                setValeurs(next);
                persister({ valeurs: next, tauxSaisi: champ.id === "taux" ? event.target.value : tauxSaisi });
              }} required={champ.id !== "taux"} />
          </label>)}
          <label>Comptes personnels de l’emprunteur
            <input type="number" name="nbEmp" min={0} max={25} value={nbEmp} required
              onChange={e => {
                const nombre = Math.min(25, Math.max(0, Math.trunc(Number(e.target.value))));
                setNbEmp(nombre);
                persister({ nbEmp: nombre });
              }} />
          </label>
          <label>Nombre de crédits en cours (tableaux d’amortissement)
            <input
              name="nbCredits"
              type="number"
              min={0}
              max={5}
              value={nbCredits}
              onChange={(event) => {
                const next = Math.max(0, Math.min(5, Number(event.target.value) || 0));
                setNbCredits(next);
                persister({ nbCredits: next });
              }}
            />
          </label>
        </div>
        <label className="check"><input name="coemprunteur" type="checkbox" checked={coemprunteur}
          onChange={(event) => {
            const on = event.target.checked;
            setCoemprunteur(on);
            if (!on) setCompteJoint(false);
            persister({ coemprunteur: on, compteJoint: on ? compteJoint : false });
          }} /> Ajouter un co-emprunteur</label>
        {coemprunteur && <div className="champs">
          <label>Prénom et nom du co-emprunteur
            <input name="nomCoemprunteur" value={nomCoemprunteur} onChange={(e) => { setNomCoemprunteur(e.target.value); persister({ nomCoemprunteur: e.target.value }); }} maxLength={100} required />
          </label>
          <label>Situation du co-emprunteur<select name="situationCoemprunteur" value={situationCo} onChange={(event) => { setSituationCo(event.target.value); persister({ situationCo: event.target.value }); }}>
            {Object.entries(situations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          {situationCo === "cdi" && <label>Début du CDI du co-emprunteur
            <input name="debutCDICo" type="date" min="1900-01-01" max={dateParis()} value={debutCo} onChange={(event) => { setDebutCo(event.target.value); persister({ debutCo: event.target.value }); }} required />
          </label>}
          <label>Revenus mensuels du co-emprunteur (€)<input name="revenuCoemprunteur" type="number" min={0} max={100000000}
            value={revenuCoemprunteur} onChange={(event) => { setRevenuCoemprunteur(event.target.valueAsNumber || 0); persister({ revenuCoemprunteur: event.target.valueAsNumber || 0 }); }} required /></label>
          <label>Comptes personnels de la seconde personne
            <input type="number" name="nbCo" min={0} max={25} value={nbCo} required
              onChange={e => {
                const nombre = Math.min(25, Math.max(0, Math.trunc(Number(e.target.value))));
                setNbCo(nombre);
                persister({ nbCo: nombre });
              }} />
          </label>
          <label className="check"><input type="checkbox" name="avisCommun" checked={avisCommun}
            onChange={e => { setAvisCommun(e.target.checked); persister({ avisCommun: e.target.checked }); }} /> Avis d’imposition communs aux deux emprunteurs</label>
          <label className="check"><input name="compteJoint" type="checkbox" checked={compteJoint}
            onChange={(event) => { setCompteJoint(event.target.checked); persister({ compteJoint: event.target.checked }); }} /> Ajouter un compte joint (3 relevés, un dépôt pour les deux)</label>
        </div>}
        <a className="button continuer" href="#pieces">Continuer vers mes justificatifs →</a>
      </section>
      <section className="estimation">
        <h2><Icone nom="calcul"/> Estimation indicative</h2>
        <p>Mensualité disponible indicative <strong>{euros.format(Math.max(0,
          (valeurs.revenu + (coemprunteur ? revenuCoemprunteur : 0)) * 0.35 - valeurs.charges))}</strong></p>
        <progress aria-label="Part de la capacité mensuelle déjà engagée" max={Math.max(1,(valeurs.revenu + (coemprunteur ? revenuCoemprunteur : 0))*0.35)} value={Math.max(0,valeurs.charges)}/>
        <small>Crédits en cours · {euros.format(valeurs.charges)} / mois</small>
        {tauxSaisi === "" ? <p className="muted">Estimation à 35 % des revenus, crédits en cours déduits. Saisis un taux pour estimer le capital.</p> : <>
        <p className="muted">Le taux saisi est une <strong>hypothèse de calcul</strong>, jamais une offre bancaire. Recalcul immédiat à la modification.</p>
        <dl className="mesures">
          <div><dt>Mensualité estimée</dt><dd>{euros.format(resultat.mensualite)}</dd></div>
          <div><dt>Endettement</dt><dd>{resultat.endettement.toFixed(1)} %</dd></div>
          <div><dt>Reste à vivre</dt><dd>{euros.format(resultat.reste)}</dd></div>
          <div><dt>Capacité d’emprunt (capital estimé)</dt><dd>{euros.format(resultat.capacite)}</dd></div>
        </dl>
        <p className="muted">Hypothèses de démo. Assurance à 0,30 %, taux d’effort de 35 % pour la capacité. Frais d’acquisition / garantie : versionnés côté courtier.</p>
        </>}
      </section>
      <section id="pieces" className="justificatifs" data-testid="justificatifs-client">
        <h2><Icone nom="pieces"/> Justificatifs</h2>
        <p>Fichiers sélectionnés, sous réserve de vérification par le courtier. Un rechargement efface les fichiers non envoyés.</p>
        {doublon && <p role="alert">Doublon détecté. Un même fichier ne compte qu’une fois. Retire la copie avant l’envoi.</p>}
        <progress aria-label="Pièces reçues" value={groupes.reduce((n,g) => n + g.recu, 0)}
          max={groupes.reduce((n,g) => n + g.attendu, 0)} />
        <p>{groupes.reduce((n,g) => n + g.recu, 0)} sur {groupes.reduce((n,g) => n + g.attendu, 0)} pièces sélectionnées</p>
        <label className="check"><input name="bulletin" type="checkbox" defaultChecked /> Joindre le bulletin de démonstration ({euros.format(bulletinDemo.revenu)} nets)</label>
        <p className="muted">
          {LIBELLE_FORMATS_DEPOT}, jusqu’à 10 Mo par pièce et 25 Mo pour l’envoi initial.
          Tu peux envoyer un dossier incomplet.
          Photo floue : conservée et signalée au courtier — aucune relance automatique.
        </p>
        {(["personne", "commun", "compte", "credit"] as const).map((org) => {
          const liste = groupesParOrganisation[org];
          if (!liste.length) return null;
          const titreOrg = org === "personne"
            ? "Par personne"
            : org === "commun"
              ? "Pièces communes du foyer"
              : org === "compte"
                ? "Par compte bancaire"
                : "Par crédit";
          return (
            <div key={org} className="justif-org" data-organisation={org}>
              <h3>{titreOrg}</h3>
              {liste.map((groupe) => (
                <article key={groupe.id} className="justif-groupe" data-groupe={groupe.id} data-recu={groupe.recu} data-attendu={groupe.attendu}>
                  <header className="justif-groupe-entete">
                    <strong>{groupe.titre}</strong>
                    <span className="muted">{groupe.contexte}</span>
                  </header>
                  {groupe.moisAttendus && groupe.moisAttendus.length > 0 && (
                    <p className="muted justif-mois">
                      Mois attendus : {groupe.moisAttendus.map((m) => libelleMoisCourt(m)).join(" · ")}
                      {" "}(décembre N−1 pour le cumul annuel, sans doublon si déjà dans les 3 derniers)
                    </p>
                  )}
                  <div className="depots">
                    {groupe.slots.map((slot) => (
                      <Depot
                        key={slot.cle}
                        categorie={slot.cle}
                        libelle={slot.libelle}
                        doublon={!!empreintes[slot.cle]&&!recues.has(slot.cle)}
                        onChangeFilled={marquerRempli}
                      />
                    ))}
                  </div>
                </article>
              ))}
            </div>
          );
        })}

        <div className="suite"><a href="#projet">← Mon projet</a>
          <a className="button" href="#envoi">Vérifier mon dossier →</a>
        </div>
      </section>
      <section className="validation-client" id="envoi">
          <a href="#pieces">← Mes justificatifs</a>
          <h2><Icone nom="envoi"/> Transmettre mon dossier</h2>
          <dl>
            <div><dt>Demande</dt><dd>{nom}</dd></div>
            <div><dt>Destinataire</dt><dd>{cabinetsDemo[cabinet as keyof typeof cabinetsDemo]}</dd></div>
            <div><dt>Prix du bien</dt><dd>{euros.format(valeurs.prix)}</dd></div>
            <div><dt>Pièces sélectionnées</dt><dd>{groupes.reduce((n,g)=>n+g.recu,0)} sur {groupes.reduce((n,g)=>n+g.attendu,0)}</dd></div>
            <div><dt>Apport</dt><dd>{euros.format(valeurs.apport)}</dd></div>
          </dl>
          <a href="#projet">Modifier mon projet</a>
          <p>Après l’envoi, tu pourras suivre le dossier et compléter les pièces manquantes.</p>
        <label className="check"><input name="confirmation" type="checkbox" required /> Je confirme que ce dossier contient uniquement des données fictives.</label>
        {erreur && <p role="alert">{erreur}</p>}
        <button className="submit" disabled={envoi}>{envoi ? "Envoi en cours…" : "Envoyer le dossier"}</button>
        <p className="muted">Tu peux envoyer un dossier incomplet.</p>
      </section>
    </form>
  );
}
