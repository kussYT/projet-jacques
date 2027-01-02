"use client";
export default function Imprimer() {
  return <button type="button" className="secondary" onClick={() => window.print()}>Imprimer la synthèse / PDF</button>;
}
