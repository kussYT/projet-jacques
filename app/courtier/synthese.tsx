import Icone from "../icones";
import { revoirOperation } from "./revoir-operation";
import type { RevueNet } from "@/lib/net-verifie";
import { proposerRattachement, type PretEncours } from "@/lib/prets";
import { echeancesRecurrentes } from "@/lib/lecture-credits";
import Preparer from "./preparer";
import Imprimer from "./imprimer";
import Assistant from "./assistant";
import { libelleSlot } from "@/lib/checklist-pieces";
import { preuveBulletin, controlesDossier, euroCentimes, type LotLu } from "@/lib/lecture-dossier";

function intitule(cle: string) {
  const personne = cle.startsWith("co_") ? "Co-emprunteur" : /^(joint|commun|credit)_/.test(cle) ? "Foyer" : "Emprunteur";
  const compte = cle.match(/compte_(emp|co|joint)_(\d+)_releve/);
  const contexte = compte ? " · compte " + (compte[1] === "joint" ? "joint" : compte[2]) : "";
  const avis = cle.match(/avis_(\d{4})$/);
  const piece = avis ? "Avis d’imposition · revenus " + avis[1] + " (année à confirmer)" : libelleSlot(cle);
  return personne + contexte + " · " + piece;
}

type Props = {
  profil:string;
  personnes: {nom:string;base:number|null|undefined;declare:number;origine:string;mois:string[]}[];
  commissions: Awaited<ReturnType<typeof import("@/lib/credits-dossier").commissionsDuDossier>>;
  dates: (string|null|undefined)[];

  echeances: Awaited<ReturnType<typeof import("@/lib/credits-dossier").echeancesDuDossier>>;
  compromis: Awaited<ReturnType<typeof import("@/lib/credits-dossier").compromisDuDossier>>;
 prix:number; apport:number; total:number; verrouille: boolean; revues: RevueNet[]; prets: PretEncours[]; baseMensuelle: number; partiel: boolean; nom: string; dossier: string; lot: LotLu | null; revenu: number; charges: number; manquantes: string[] };

export default function Synthese({profil,personnes,commissions,dates,echeances,compromis,prix,apport,total,verrouille, revues, prets, baseMensuelle, partiel, nom, dossier, lot, revenu, charges, manquantes}: Props) {
  const pages = (lot?.fichiers ?? []).flatMap(f => f.pages.map(p => ({
    f, p, lien: `/courtier?dossier=${dossier}&preuve=${f.id}&page=${p.page}`,
  })));
  const operations = pages.flatMap(({f,p,lien}) => (p.operations ?? []).map((op,position) => ({f,p,lien,op,position})));
  const recurrentes = echeancesRecurrentes(operations.map(({f,op}) => ({role:f.personneRole ?? "inconnu",op})));
  function rapprochement(libelle: string, montantCentimes: number | null) {
    if (!prets.length) return "Aucun prêt enregistré. Vérifier si une échéance manque au dossier.";
    const choix = proposerRattachement({libelle, montantCentimes}, prets);
    const pret = prets.find(p => p.id === choix.pretId);
    if (pret) return "À confirmer · " + pret.code + (pret.tableauRecu ? " · échéancier reçu" : " · échéancier à demander");
    const codes = prets.filter(p => choix.candidats.includes(p.id)).map(p => p.code);
    return [choix.alerte, ...codes].filter(Boolean).join(" · ");
  }
  const budget = Math.max(0, Math.round(baseMensuelle * 35) - charges * 100);
  const alertes = lot ? controlesDossier(lot) : [];
  const indices = operations.filter(({op})=>["Échéance possible","BPPF à identifier"].includes(op.nature));
  const actifs = indices.filter(({op})=>op.revue !== "ecarter");
  const enAttente = actifs.filter(({op})=>!op.revue);
  const sansPret = actifs.filter(({op}) => op.nature === "Échéance possible" && op.centimes != null &&
    !proposerRattachement({libelle:op.extrait,montantCentimes:op.centimes},prets).candidats.length);
  const aDemander = prets.filter(pret => !pret.tableauRecu);
  const source=(id:string|null,page:number|null)=>id&&page?
    "/courtier?dossier="+encodeURIComponent(dossier)+"&preuve="+encodeURIComponent(id)+"&page="+page:undefined;
  const pretsSaisis = prets.map(p=>({code:p.code,lien:source(p.fichierTableauId,1),texte:
    "Prêt enregistré · "+p.code+" · "+p.libelle+" · "+euroCentimes(p.mensualiteCentimes)+"/mois · "+(p.tableauRecu?"tableau reçu":"échéancier manquant")}));
  const manques = aDemander.map(p=>({texte:"Prêt "+p.code+" · tableau d’amortissement manquant"}));
  const detections = echeances.map(e=>({code:prets.find(p=>p.id===e.pretId)?.code,lien:source(e.fichierId,e.page),texte:
    "Relevé p. "+e.page+" · "+e.libelle+" · "+(e.montantCentimes===null?"Montant à vérifier":euroCentimes(e.montantCentimes))+" · "+e.statut+" · "+(prets.find(p=>p.id===e.pretId)?.code??"sans rattachement")+(e.alerteAmbiguite?" · "+e.alerteAmbiguite:"")}));
  const points = [
    ...manques,
    ...compromis.filter(c=>c.illisible).map(c=>({lien:source(c.fichierId,c.page),texte:"Compromis"+(c.page?" p. "+c.page:"")+" · "+c.champ+" illisible"})),
    ...detections.filter((_,i)=>echeances[i].alerteAmbiguite || echeances[i].fauxPositifPossible),
    ...enAttente.map(({op,f,p,lien})=>({texte:op.nature+" · "+f.nom+" p. "+p.page,lien})),
  ];
  const estimationBudget = {texte:"Mensualité disponible indicative · "+euroCentimes(budget)+" · hypothèse de 35 % sur la base de la synthèse, charges déclarées déduites"};
  return <section id="synthese" className="synthese">
    <div className="resume-finance">
      <div className="montants">{(["Prix du bien","Apport","Revenus déclarés","Charges déclarées"]).map((label,i)=>
        <div key={label}><i><Icone nom={i===0?"accueil":i===1?"euros":i===2?"clients":"carte"}/></i>
          <span>{label}<strong>{euroCentimes([prix,apport,revenu,charges][i]*100).replace(/,00(?=\s)/,"")}</strong></span></div>)}</div>
      <div className="reste-pieces"><h2>Justificatifs <small>{total-manquantes.length} sur {total}</small></h2>
        <progress value={total-manquantes.length} max={total||1}/>
        {manquantes.map(cle=><a key={cle} href="#documents"><Icone nom="pieces"/>{intitule(cle)}<span>Manquant</span></a>)}
        {manques.map(p=><a href="#banque" key={p.texte}><Icone nom="pieces"/>{p.texte}</a>)}
        {manquantes.length+manques.length>0?<a className="button" href="#suivi">Préparer une demande →</a>:<a className="button" href="#documents">Vérifier les pièces →</a>}
      </div>
      <div className="aide-revue"><h2><Icone nom="etoile"/> Points de contrôle</h2>
        <strong>{alertes.length+points.length} point(s) à vérifier</strong>
        {enAttente.length>0&&<div className="attention"><Icone nom="alerte"/><strong>Échéances à identifier</strong><p>{enAttente.length} opération(s) à rapprocher</p><a href="#banque">Voir les opérations</a></div>}
        {points.slice(0,2).map((p,i)=><div className="attention" key={i}><Icone nom="alerte"/>{p.texte}</div>)}
        {alertes.slice(0,Math.max(0,2-points.length)).map((alerte,i)=><div className="attention" key={i}><Icone nom="alerte"/><strong>{alerte.motif}</strong><p>{alerte.nom} · page {alerte.page}</p><a href={`/courtier?dossier=${dossier}&preuve=${alerte.fichier}&page=${alerte.page}`}>Consulter la pièce</a></div>)}
        {alertes.length+points.length>2 && <a href="#controles">Tous les points de contrôle</a>}
    <Assistant profil={profil} dossier={dossier} noms={personnes.map(p=>p.nom)} codes={prets.map(p=>p.code)} index={{
      bases:[
        {texte:"Foyer · base mensuelle "+euroCentimes(Math.round(baseMensuelle*100))+(partiel?" · vérification partielle":"")+" · déclaré "+euroCentimes(Math.round(revenu*100))},
        ...personnes.map((p,i)=>({personne:i,texte:p.nom+" · "+(p.base==null?"montant absent":euroCentimes(Math.round(p.base*100)))+" · "+p.origine+(p.origine==="Moyenne contrôlée"?" sur "+p.mois.join(", "):"")+" · déclaré "+euroCentimes(Math.round(p.declare*100))}))
      ],
      commissions:commissions.map(c=>({texte:"Commission d’intervention · "+(c.montant_centimes==null?"montant absent":euroCentimes(Number(c.montant_centimes)))+" · "+(c.date??"date à vérifier")+" · "+c.libelle+" · "+(c.decision_courtier||"détectée, à vérifier")+" · p. "+c.page,lien:source(c.fichier_id,c.page)})),
      revenus: pages.filter(({f}) => f.type === "bulletin").map(({f,p,lien}) => {
        const revue = revues.find(v => v.fichier_id === f.id && v.page === p.page);
        const personne = f.personneRole === "coemprunteur" ? "Co-emprunteur" : (f.personneRole??"emprunteur")==="emprunteur"?"Emprunteur":"Titulaire à vérifier";
        const valeurs = [
          revue?.montant_centimes != null ? "Relecture courtier " + euroCentimes(revue.montant_centimes) : "À vérifier",
          p.netImposable != null && "Net imposable lu " + euroCentimes(p.netImposable),
          p.netAvantImpot != null && "Avant impôt " + euroCentimes(p.netAvantImpot),
          p.netVerse != null && "Versé " + euroCentimes(p.netVerse),
          p.cumulAnnuel != null && "Cumul annuel " + euroCentimes(p.cumulAnnuel),
        ].filter(Boolean);
        const role=f.personneRole??"emprunteur";
        const titulaire=role==="coemprunteur"?personnes[1]:role==="emprunteur"?personnes[0]:undefined;
        const retenue=lot&&p.mois&&titulaire?preuveBulletin(lot,role,p.mois,titulaire.nom):null;
        return {inclus:!!(retenue?.fichier.id===f.id&&retenue.page.page===p.page&&p.mois&&titulaire?.origine==="Moyenne contrôlée"&&titulaire.mois.includes(p.mois)&&revue?.montant_centimes!=null),personne:role==="coemprunteur"?1:role==="emprunteur"?0:undefined,mois:p.mois??undefined,texte:[personne, p.titulaire || "Titulaire à vérifier", p.mois || "Mois à préciser", ...valeurs, f.nom + " p. " + p.page].join(" · "), lien};
      }),
      anciennete: dates.map((date,i)=>({texte:(i?"Co-emprunteur":"Emprunteur")+" · début de CDI déclaré : "+(date||"date non renseignée, à vérifier")})),
      resume: [{texte:nom+" · projet déclaré "+euroCentimes(prix*100)+" · apport "+euroCentimes(apport*100)+" · revenus déclarés "+euroCentimes(revenu*100)+" · charges déclarées "+euroCentimes(charges*100)},estimationBudget,...points],
      mensualite: [estimationBudget,{texte:"Charges déclarées · "+euroCentimes(charges*100)},...pretsSaisis,...detections],
      credits: [...pretsSaisis,...detections,...actifs
        .map(({f,p,lien,op})=>({texte:[op.revue === "confirmer" ? "Échéance confirmée" : op.nature,op.date ?? "Date à vérifier",
          op.centimes == null ? "Montant à vérifier" : euroCentimes(op.centimes),
          op.nature === "Échéance possible" ? rapprochement(op.extrait,op.centimes) : "Nature à vérifier",
          f.nom + " p. " + p.page].join(" · "),lien}))],
      pieces: [...manques,...manquantes.map(cle => ({texte:intitule(cle)}))],
      controles: [...points,...alertes.map(a => ({texte:a.motif + " · " + a.nom + " p. " + a.page, lien:`/courtier?dossier=${dossier}&preuve=${a.fichier}&page=${a.page}`}))],
      comptes: [...detections,...operations.map(({f,p,lien,op}) => ({texte:op.nature + " · " + op.extrait + " · " + f.nom + " p. " + p.page, lien}))],
    }} />

      </div>
    </div>
    <div className="bandeau-dossier">
      <small>PRÉ-ÉTUDE · DONNÉES FICTIVES</small>
      <h2>{nom}</h2>
      <dl>
        <div><dt>Revenus déclarés</dt><dd>{euroCentimes(revenu * 100)}</dd></div>
        <div><dt>Base indicative du calcul</dt><dd data-testid="base-foyer">{euroCentimes(Math.round(baseMensuelle * 100))}</dd></div>
        <div><dt>Charges déclarées</dt><dd>{euroCentimes(charges * 100)}</dd></div>
        <div><dt>Disponible / mois</dt><dd>{euroCentimes(budget)}</dd></div>
      </dl>
      {partiel && <p>Revenus partiellement vérifiés · calcul provisoire, certains mois restent à contrôler.</p>}
      <small>Hypothèse indicative à 35 % · {manquantes.length} pièce(s) de collecte manquante(s) · {manques.length} échéancier(s) non rattaché(s)</small>
    </div>
    <h2>Revue du dossier</h2>
    <div className="revue-rapide" data-testid="bilan-revue">
      <a href="#documents"><strong>{pages.length}</strong>Pages analysées</a>
      <a href="#controles"><strong>{alertes.length+points.length}</strong>Points de contrôle</a>
      <a href="#banque"><strong>{enAttente.length}</strong>Lignes à examiner</a>
      <a href="#banque"><strong>{actifs.length - enAttente.length}</strong>Confirmées · {indices.length - actifs.length} écartées</a>
    </div>
    {aDemander.length > 0 && <p>Échéanciers à vérifier avant relance · {aDemander.map(p=>p.code).join(", ")}.</p>}
    {sansPret.length > 0 && <p>{sansPret.length} ligne(s) sans prêt correspondant. Crédit potentiellement non déclaré. Vérifiez les lignes ci-dessous avant de demander un échéancier. Plusieurs lignes peuvent concerner le même prêt.</p>}
    <Imprimer />
    <Preparer key={[...manquantes,...aDemander.map(p=>p.id)].join(",")} pieces={[...manquantes.map(cle => intitule(cle)),...aDemander.map(p=>"Tableau d’amortissement · "+p.code)]} />
    <div className="fiche-pdf">
      <h2>Justificatifs en attente</h2>
      <ul>{manquantes.map(cle => <li key={cle}>{intitule(cle)}</li>)}</ul>
      <p>Estimation sur la base indiquée ci-dessus. Relecture du courtier requise avant toute utilisation.</p>
    </div>
    <h2 id="controles">Points à contrôler</h2>
    {points.map((p,i)=><p key={i}>{p.texte}</p>)}
    {!points.length && !alertes.length && <p className="muted">Contrôle manuel des pièces requis.</p>}
    {alertes.map((a,i) => <p key={i}>{a.motif} · <a href={`/courtier?dossier=${dossier}&preuve=${a.fichier}&page=${a.page}`}>{a.nom} · page {a.page}</a></p>)}
    <h2 id="banque">Relevés bancaires</h2>
    <p>Indices à confirmer sur la pièce originale. Aucun montant ajouté aux charges.</p>
    {recurrentes.map(r => <p key={r.role+r.reference+r.centimes}>
      {r.reference} · {r.role} · {euroCentimes(r.centimes)} observés sur {r.mois.length} mois distincts. Vérifier le rattachement au prêt.
    </p>)}
    {!operations.length && <p>Aucune ligne identifiée. Vérifier les relevés manuellement.</p>}
    {operations.map(({f,p,lien,op,position}) => <details key={f.id + ":" + p.page + ":" + position}>
      <summary>{op.revue === "ecarter" ? "Écartée · " : op.revue === "confirmer" ? "Confirmée · " : ""}{op.nature} · {op.date ?? "Date à vérifier"} · {op.centimes == null ? "Montant à vérifier" : euroCentimes(op.centimes)}</summary>
      <p>{op.extrait}</p>
      {["Échéance possible","BPPF à identifier"].includes(op.nature) && !verrouille &&
        <form action={revoirOperation.bind(null,f.id,p.page,position,op)}>
          {op.revue ? <button name="choix" value="rouvrir">Réexaminer</button> : <>
            <button name="choix" value="confirmer">Confirmer l’échéance</button>{" "}
            <button name="choix" value="ecarter">Écarter cet indice</button>
          </>}
          <small> Cette revue ne modifie ni les charges ni les prêts et ne déclenche aucun envoi.</small>
        </form>}
      {op.revue !== "ecarter" && op.nature === "Échéance possible" && <p data-testid="rapprochement">{rapprochement(op.extrait, op.centimes)}</p>}<a href={lien}>{f.nom} · page {p.page}</a>
    </details>)}
  </section>;
}
