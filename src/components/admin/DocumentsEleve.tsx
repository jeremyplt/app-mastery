"use client";

import { useEffect, useState } from "react";
import AjoutDocument from "./AjoutDocument";
import type { DocumentSuivi } from "@/lib/suivi/types";

// Ce que l'élève trouve dans « Mes documents ». Les liens envoyés sur WhatsApp
// arrivent tout seuls ; on choisit ici le nom et ce qui est montré.

const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

export default function DocumentsEleve({ studentId, liens }: { studentId: string; liens: { label: string; url: string }[] }) {
  const [docs, setDocs] = useState<DocumentSuivi[] | null>(null);
  const [error, setError] = useState("");
  const [ajout, setAjout] = useState(false);
  const [edit, setEdit] = useState<{ id: string; titre: string } | null>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    fetch(`/api/admin/eleves/documents?student=${studentId}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setDocs(d.documents);
      })
      .catch(() => setError("Les documents ne se chargent pas."));
  }, [studentId]);

  const garder = (d: DocumentSuivi) => setDocs((l) => [d, ...(l ?? []).filter((x) => x.id !== d.id)].sort((a, b) => b.envoye_le.localeCompare(a.envoye_le)));
  async function envoyer(method: "PATCH" | "POST", body: Record<string, unknown>, cle: string) {
    setBusy(cle);
    setError("");
    try {
      const res = await fetch("/api/admin/eleves/documents", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      garder(d.document);
      setEdit(null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy("");
    }
  }

  // Liens de la fiche que l'élève n'a pas encore dans son espace. Les dossiers
  // et PDF du Drive sont privés : l'élève ne pourrait pas les ouvrir.
  const cle = (u: string) => u.match(/artifact\/([\w-]{20,})/)?.[1] ?? u.match(/\/(?:d|folders)\/([\w-]{20,})/)?.[1] ?? u;
  const deja = new Set((docs ?? []).map((d) => d.url && cle(d.url)));
  const aAjouter = docs ? liens.filter((l) => !deja.has(cle(l.url)) && !/drive\.google\.com|\/admin\//.test(l.url)) : [];

  return (
    <section className="mac-group p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-bold">Documents dans son espace</h2>
        {!ajout && <button type="button" onClick={() => setAjout(true)} className="text-sm font-bold text-[var(--accent2)]">+ Ajouter</button>}
      </div>
      {error && <p role="alert" className="mb-2 text-sm font-semibold text-[var(--red)]">{error}</p>}
      {!docs && !error && <p className="text-sm font-semibold text-[var(--fg2)]">Chargement...</p>}
      {docs?.length === 0 && !ajout && <p className="text-sm font-semibold text-[var(--fg2)]">Rien pour l&apos;instant.</p>}
      {ajout && <AjoutDocument studentId={studentId} onClose={() => setAjout(false)} onAdded={(d) => { garder(d); setAjout(false); }} />}
      <ul className="divide-y divide-[var(--sep)]">
        {docs?.map((d) => (
          <li key={d.id} className="py-2.5">
            {edit?.id === d.id ? (
              <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (edit.titre.trim()) void envoyer("PATCH", edit, d.id); }}>
                <input autoFocus className="mac-field !w-auto min-w-0 flex-1 !py-2" aria-label="Nom du document" maxLength={160} value={edit.titre} onChange={(e) => setEdit({ ...edit, titre: e.target.value })} />
                <button type="submit" className="mac-btn mac-btn-primary mac-btn-sm" disabled={busy === d.id}>OK</button>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <a href={`/api/admin/eleves/documents?ouvrir=${d.id}`} target="_blank" rel="noreferrer" className={`min-w-0 flex-1 ${d.visible ? "" : "opacity-60"}`}>
                  <p className="text-[15px] font-bold [overflow-wrap:anywhere]">{d.titre} ↗</p>
                  <p className="text-[12.5px] font-medium text-[var(--fg2)]">{d.fichier ? "PDF · " : ""}{jour(d.envoye_le)}{d.visible ? "" : " · caché à l'élève"}</p>
                </a>
                <button type="button" className="text-[13px] font-bold text-[var(--fg2)] hover:text-[var(--fg)]" onClick={() => setEdit({ id: d.id, titre: d.titre })}>Renommer</button>
                <button type="button" disabled={busy === d.id} className="text-[13px] font-bold text-[var(--fg2)] hover:text-[var(--fg)]" onClick={() => envoyer("PATCH", { id: d.id, visible: !d.visible }, d.id)}>{d.visible ? "Cacher" : "Montrer"}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {aAjouter.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-bold text-[var(--fg2)]">Sur la fiche, pas encore dans son espace</p>
          <ul className="space-y-1.5">
            {aAjouter.map((l) => (
              <li key={l.url} className="flex items-center gap-3 text-[14px] font-medium">
                <a href={l.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate">{l.label} ↗</a>
                <button type="button" disabled={busy === l.url} className="mac-btn mac-btn-def mac-btn-sm" onClick={() => envoyer("POST", { student_id: studentId, titre: l.label, url: l.url }, l.url)}>Montrer à l&apos;élève</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
