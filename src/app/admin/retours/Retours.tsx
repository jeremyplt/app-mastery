"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminNav from "@/components/admin/AdminNav";
import AjoutDocument from "@/components/admin/AjoutDocument";
import type { Demande, DocumentSuivi, EleveCourt } from "@/lib/suivi/types";
import Annonces from "./Annonces";

type Data = { demandes: Demande[]; eleves: EleveCourt[] };
type Onglet = "demandes" | "annonces";

const TYPE = { app: "Son app", contenu: "Ses vidéos", question: "Une question" } as const;
const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
const LABEL = "text-xs font-bold text-[var(--fg2)]";

async function patch(body: unknown) {
  const res = await fetch("/api/admin/retours", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Enregistrement impossible");
}

export default function Retours() {
  const [data, setData] = useState<Data | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState("");
  const [onglet, setOnglet] = useState<Onglet>("demandes");

  const charger = useCallback(async () => {
    const res = await fetch("/api/admin/retours", { cache: "no-store" });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error ?? "Chargement impossible");
    setData(d);
  }, []);
  useEffect(() => {
    fetch("/api/admin/check")
      .then((r) => r.json())
      .then(async (d) => {
        if (d.role !== "owner" && d.role !== "coach") {
          window.location.href = d.admin ? "/admin/crm" : "/membres";
          return;
        }
        setIsOwner(d.role === "owner");
        await charger();
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur réseau"));
  }, [charger]);

  const eleves = useMemo(() => new Map((data?.eleves ?? []).map((e) => [e.id, e])), [data]);
  const ouvertes = (data?.demandes ?? []).filter((d) => d.statut !== "envoyee").reverse();
  const envoyees = (data?.demandes ?? []).filter((d) => d.statut === "envoyee");

  const onglets: [Onglet, string][] = [["demandes", `Demandes (${ouvertes.length})`], ...(isOwner ? [["annonces", "Annonces"] as [Onglet, string]] : [])];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] antialiased">
      <div className="mx-auto max-w-3xl px-5 py-6 sm:py-8">
        <AdminNav current="retours" isOwner={isOwner} />
        <h1 className="text-[28px] font-bold tracking-tight">Retours et annonces</h1>
        <div className="mt-5 mac-seg">
          {onglets.map(([k, l]) => <button key={k} className={onglet === k ? "on" : ""} aria-pressed={onglet === k} onClick={() => setOnglet(k)}>{l}</button>)}
        </div>
        {error && <p role="alert" className="mt-6 text-sm font-semibold text-[var(--red)]">{error}</p>}
        {!data && !error && <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">Chargement...</p>}

        {data && onglet === "demandes" && (
          <>
            {ouvertes.length === 0 && <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">Aucune demande à traiter.</p>}
            <div className="mt-4 space-y-4">
              {ouvertes.map((d) => <CarteDemande key={d.id} d={d} eleve={eleves.get(d.student_id)} onDone={charger} />)}
            </div>
            {envoyees.length > 0 && (
              <details className="mt-8">
                <summary className="cursor-pointer text-[14px] font-bold text-[var(--fg2)]">Réponses envoyées ({envoyees.length})</summary>
                <div className="mt-3 space-y-4">{envoyees.map((d) => <CarteDemande key={d.id} d={d} eleve={eleves.get(d.student_id)} onDone={charger} />)}</div>
              </details>
            )}
          </>
        )}

        {onglet === "annonces" && isOwner && <Annonces />}
      </div>
    </div>
  );
}

function Eleve({ e, suite }: { e?: EleveCourt; suite: string }) {
  return (
    <p className="min-w-0 text-[16px] font-bold">
      {e ? <Link href={`/admin/eleves/${e.id}`} className="hover:underline">{e.name}</Link> : "Élève supprimé"}
      <span className="font-semibold text-[var(--fg2)]"> · {suite}{e?.app ? ` · ${e.app}` : ""}</span>
    </p>
  );
}

function CarteDemande({ d, eleve, onDone }: { d: Demande; eleve?: EleveCourt; onDone: () => Promise<void> }) {
  const envoyee = d.statut === "envoyee";
  const [reponse, setReponse] = useState(d.reponse ?? d.brouillon ?? "");
  const [touche, setTouche] = useState(false);
  const [edit, setEdit] = useState(!envoyee);
  const [docs, setDocs] = useState<DocumentSuivi[] | null>(null);
  const [doc, setDoc] = useState(d.document_id ?? "");
  const [ajout, setAjout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function agir(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await patch({ id: d.id, ...body });
      await onDone();
      if (envoyee) setEdit(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  }
  async function voirDocs() {
    if (docs) return;
    const r = await fetch(`/api/admin/eleves/documents?student=${d.student_id}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    if (r?.documents) setDocs(r.documents);
    else setError("Les documents de l'élève ne se chargent pas.");
  }

  return (
    <article className="mac-group p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Eleve e={eleve} suite={TYPE[d.type]} />
        <span className="text-[13px] font-semibold text-[var(--fg2)]">{d.statut === "en_cours" ? "En cours, demandé le " : "Reçu le "}{jour(d.created_at)}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-[15px] font-medium leading-relaxed [overflow-wrap:anywhere]">{d.message}</p>
      {d.liens.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-2">
          {d.liens.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="mac-btn mac-btn-def mac-btn-sm">{l.label} ↗</a>)}
        </p>
      )}
      {d.chiffres && <div className="mt-3"><p className={LABEL}>Ses chiffres</p><p className="mt-0.5 whitespace-pre-wrap text-[14px] font-medium [overflow-wrap:anywhere]">{d.chiffres}</p></div>}
      {d.acces && <div className="mt-3"><p className={LABEL}>Compte de test, effacé à l&apos;envoi de la réponse</p><p className="mt-0.5 whitespace-pre-wrap text-[14px] font-medium [overflow-wrap:anywhere]">{d.acces}</p></div>}
      {!envoyee && !!d.points?.length && (
        <div className="mt-4 bg-[var(--field)] p-3">
          <p className={LABEL}>À regarder</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[14px] font-medium">{d.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}

      {envoyee && !edit ? (
        <div className="mt-4 bg-[var(--field)] p-3">
          <p className={LABEL}>Ta réponse{d.reponse_le ? ` du ${jour(d.reponse_le)}` : ""}{d.lue_le ? ", lue" : ", pas encore lue"}</p>
          <p className="mt-1 whitespace-pre-wrap text-[14.5px] font-medium [overflow-wrap:anywhere]">{d.reponse ?? "Document envoyé"}</p>
          <button type="button" className="mt-2 text-[13px] font-bold text-[var(--fg2)] hover:text-[var(--fg)]" onClick={() => { setReponse(d.reponse ?? ""); setEdit(true); void voirDocs(); }}>Corriger</button>
        </div>
      ) : (
        <div className="mt-4">
          <label className={LABEL} htmlFor={`r-${d.id}`}>{!envoyee && d.brouillon && !touche ? "Brouillon à relire, il n'est pas envoyé" : "Ta réponse"}</label>
          <textarea id={`r-${d.id}`} className="mac-field mt-1.5 w-full" rows={7} maxLength={8000} value={reponse} disabled={busy} onChange={(e) => { setReponse(e.target.value); setTouche(true); }} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select className="mac-field !w-auto min-w-0 max-w-full flex-1 !py-2" aria-label="Document joint" value={doc} disabled={busy} onFocus={voirDocs} onMouseDown={voirDocs} onChange={(e) => setDoc(e.target.value)}>
              <option value="">Aucun document joint</option>
              {docs?.map((x) => <option key={x.id} value={x.id}>{x.titre}</option>)}
              {doc && !docs && <option value={doc}>Document joint</option>}
            </select>
            {!ajout && <button type="button" className="mac-btn mac-btn-def mac-btn-sm" onClick={() => { void voirDocs(); setAjout(true); }}>Nouveau document</button>}
          </div>
          {ajout && <AjoutDocument studentId={d.student_id} onClose={() => setAjout(false)} onAdded={(x) => { setDocs((l) => [x, ...(l ?? []).filter((y) => y.id !== x.id)]); setDoc(x.id); setAjout(false); }} />}
          {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-[var(--red)]">{error}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="mac-btn mac-btn-primary mac-btn-sm" disabled={busy || (!reponse.trim() && !doc)} onClick={() => agir({ action: envoyee ? "corriger" : "envoyer", reponse, document_id: doc || null })}>{busy ? "Envoi…" : envoyee ? "Enregistrer la correction" : "Envoyer dans son espace"}</button>
            {d.statut === "recue" && <button type="button" className="mac-btn mac-btn-def mac-btn-sm" disabled={busy} onClick={() => agir({ action: "commencer" })}>Passer en cours</button>}
            {envoyee && <button type="button" className="mac-btn mac-btn-def mac-btn-sm" disabled={busy} onClick={() => setEdit(false)}>Annuler</button>}
          </div>
        </div>
      )}
    </article>
  );
}
