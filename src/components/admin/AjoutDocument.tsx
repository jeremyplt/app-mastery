"use client";

import { useRef, useState } from "react";
import type { DocumentSuivi } from "@/lib/suivi/types";

// Ajoute un document dans l'espace d'un élève : un lien, ou un PDF envoyé
// directement dans le stockage privé.
const MAX = 50 * 1024 * 1024;

async function poster(body: unknown) {
  const res = await fetch("/api/admin/eleves/documents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error ?? "Enregistrement impossible");
  return d;
}

export default function AjoutDocument({ studentId, onAdded, onClose }: { studentId: string; onAdded: (d: DocumentSuivi) => void; onClose: () => void }) {
  const [titre, setTitre] = useState("");
  const [url, setUrl] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function ajouter() {
    setBusy(true);
    setError("");
    try {
      if (pdf) {
        const { fichier, envoi } = await poster({ student_id: studentId, pdf: true });
        const res = await fetch(envoi, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: pdf });
        if (!res.ok) throw new Error("L'envoi du PDF a échoué. Réessaie.");
        onAdded((await poster({ student_id: studentId, titre, fichier })).document);
      } else onAdded((await poster({ student_id: studentId, titre, url })).document);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-3 bg-[var(--field)] p-3">
      <input className="mac-field !py-2" aria-label="Nom du document" placeholder="Nom du document" maxLength={160} value={titre} disabled={busy} onChange={(e) => setTitre(e.target.value)} />
      {!pdf && <input className="mac-field !py-2" aria-label="Lien du document" placeholder="https://..." maxLength={1000} value={url} disabled={busy} onChange={(e) => setUrl(e.target.value)} />}
      <input
        ref={input} type="file" accept="application/pdf" className="hidden" aria-label="PDF"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          e.target.value = "";
          if (!f) return;
          if (f.type !== "application/pdf" || f.size > MAX) return setError("Choisis un PDF de 50 Mo au maximum.");
          setError("");
          setPdf(f);
          setTitre((t) => t || f.name.replace(/\.pdf$/i, "").replace(/^\d{4}-\d{2}-\d{2} - /, "").slice(0, 160));
        }}
      />
      {error && <p role="alert" className="text-[13px] font-semibold text-[var(--red)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={ajouter} disabled={busy || !titre.trim() || (!pdf && !url.trim())} className="mac-btn mac-btn-primary mac-btn-sm">{busy ? "Envoi…" : "Ajouter"}</button>
        {pdf
          ? <button type="button" onClick={() => setPdf(null)} disabled={busy} className="mac-btn mac-btn-def mac-btn-sm">Retirer {pdf.name.slice(0, 28)}</button>
          : <button type="button" onClick={() => input.current?.click()} disabled={busy} className="mac-btn mac-btn-def mac-btn-sm">Choisir un PDF</button>}
        <button type="button" onClick={onClose} disabled={busy} className="mac-btn mac-btn-def mac-btn-sm">Annuler</button>
      </div>
    </div>
  );
}
