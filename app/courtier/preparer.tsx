"use client";
import {useState} from "react";

export default function Preparer({pieces}: {pieces:string[]}) {
  const [date, changer] = useState("");
  const [canal, choisir] = useState("mail");
  const [copie, retour] = useState("");
  const [message, modifier] = useState("Bonjour, pour compléter votre dossier, merci de déposer les justificatifs suivants dans votre espace :\n" + pieces.join("\n") + "\nMerci.");
  const sms = "Bonjour, des justificatifs sont attendus dans votre espace. Merci de consulter la liste et de les déposer sur votre dossier.";
  const debut = new Date(date);
  const stamp = (d:Date) => d.toISOString().replace(/[-:]/g,"").split(".")[0] + "Z";
  const calendrier = date && Number.isFinite(debut.getTime()) ? [
    "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Projet Jacques//Demo//FR","BEGIN:VEVENT",
    "UID:"+stamp(debut)+"@demo.invalid","DTSTAMP:"+stamp(new Date()),"DTSTART:"+stamp(debut),
    "DTEND:"+stamp(new Date(debut.getTime()+1800000)),"SUMMARY:Revue de dossier fictif","END:VEVENT","END:VCALENDAR",""
  ].join("\r\n") : "";
  return <details className="preparer"><summary>Préparer le suivi</summary>
    {pieces.length > 0 && <>
      <label>Brouillon<select value={canal} onChange={e => {choisir(e.target.value); retour("");}}>
        <option value="mail">E-mail</option><option value="sms">SMS</option></select></label>
      <textarea aria-label="Message" rows={5} value={canal === "mail" ? message : sms} readOnly={canal === "sms"}
        onChange={e => {modifier(e.target.value); retour("");}} />
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(canal === "mail" ? message : sms); retour("Copié. Aucun envoi."); }
        catch { retour("Sélectionnez le texte pour le copier."); }
      }}>Copier le brouillon</button><p role="status">{copie}</p>
    </>}
    <label>Rappel personnel de 30 minutes · heure locale<input type="datetime-local" value={date} onChange={e => changer(e.target.value)} /></label>
    {calendrier && <a download="rappel.ics" href={"data:text/calendar;charset=utf-8,"+encodeURIComponent(calendrier)}>Télécharger le rappel calendrier</a>}
  </details>;
}
