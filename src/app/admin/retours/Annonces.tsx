"use client";

import { useEffect, useState } from "react";
import type { Annonce } from "@/lib/suivi/types";

type Champs = { genre: Annonce["genre"]; id?: string; publiee?: boolean; titre: string; texte: string; video_url: string; lien_url: string; lien_label: string };
const VIDE = { titre: "", texte: "", video_url: "", lien_url: "", lien_label: "" };
const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
const URL_API = "/api/admin/annonces";

export default function Annonces() {
  const [liste, setListe] = useState<Annonce[] | null>(null);
  const [form, setForm] = useState<Champs | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const charger = () =>
    fetch(URL_API, { cache: "no-store" }).then(async (r) => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setListe(d.annonces);
    });
  useEffect(() => { charger().catch(() => setError("Les annonces ne se chargent pas.")); }, []);

  async function agir(method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(method === "DELETE" ? `${URL_API}?id=${body.id}` : URL_API, {
        method, ...(method === "DELETE" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setForm(null);
      await charger();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  }
  const modifier = (a: Annonce) => setForm({ id: a.id, genre: a.genre, publiee: !!a.publiee_le, titre: a.titre, texte: a.texte, video_url: a.video_url ?? "", lien_url: a.lien_url ?? "", lien_label: a.lien_label ?? "" });
  const enregistrer = (publier?: boolean) => form && agir(form.id ? "PATCH" : "POST", { ...form, ...(publier === undefined ? {} : { publier }) });
  const champ = (k: keyof typeof VIDE) => ({ value: form?.[k] ?? "", disabled: busy, onChange: (e: { target: { value: string } }) => setForm((f) => f && { ...f, [k]: e.target.value }) });
  const bienvenue = liste?.find((a) => a.genre === "bienvenue");

  return (
    <div className="mt-5">
      {!form && liste && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="mac-btn mac-btn-primary mac-btn-sm" onClick={() => setForm({ genre: "annonce", ...VIDE })}>Nouvelle annonce</button>
          {!bienvenue && <button type="button" className="mac-btn mac-btn-def mac-btn-sm" onClick={() => setForm({ genre: "bienvenue", ...VIDE, titre: "Bienvenue dans ton espace" })}>Ajouter la vidéo de bienvenue</button>}
        </div>
      )}
      {form && (
        <section className="mac-group space-y-3 p-5">
          <h2 className="text-[16px] font-bold">{form.genre === "bienvenue" ? "Vidéo de bienvenue" : form.id ? "Modifier l'annonce" : "Nouvelle annonce"}</h2>
          <input className="mac-field" aria-label="Titre" placeholder="Titre" maxLength={120} {...champ("titre")} />
          <input className="mac-field" aria-label="Lien de la vidéo" placeholder="Lien de la vidéo (YouTube non répertoriée, Loom ou Drive)" maxLength={1000} {...champ("video_url")} />
          <textarea className="mac-field w-full" aria-label="Texte" placeholder="Texte" rows={5} maxLength={4000} {...champ("texte")} />
          <div className="grid gap-3 sm:grid-cols-2">
            <input className="mac-field" aria-label="Lien du bouton" placeholder="Lien du bouton, si besoin" maxLength={1000} {...champ("lien_url")} />
            <input className="mac-field" aria-label="Nom du bouton" placeholder="Nom du bouton" maxLength={60} {...champ("lien_label")} />
          </div>
          <div className="flex flex-wrap gap-2">
            {form.publiee
              ? <button type="button" className="mac-btn mac-btn-primary mac-btn-sm" disabled={busy || !form.titre.trim()} onClick={() => enregistrer()}>Enregistrer</button>
              : <>
                  <button type="button" className="mac-btn mac-btn-primary mac-btn-sm" disabled={busy || !form.titre.trim()} onClick={() => enregistrer(true)}>Publier pour tous les élèves</button>
                  <button type="button" className="mac-btn mac-btn-def mac-btn-sm" disabled={busy || !form.titre.trim()} onClick={() => enregistrer(false)}>Garder en brouillon</button>
                </>}
            <button type="button" className="mac-btn mac-btn-def mac-btn-sm" disabled={busy} onClick={() => setForm(null)}>Annuler</button>
          </div>
        </section>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-[var(--red)]">{error}</p>}
      {!liste && !error && <p className="text-sm font-semibold text-[var(--fg2)]">Chargement...</p>}
      {liste?.length === 0 && !form && <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">Aucune annonce pour l&apos;instant.</p>}
      <div className="mt-4 space-y-3">
        {liste?.filter((a) => a.id !== form?.id).map((a) => (
          <article key={a.id} className="mac-group p-5">
            <p className="text-[13px] font-semibold text-[var(--fg2)]">
              {a.genre === "bienvenue" ? "Vidéo de bienvenue · " : ""}{a.publiee_le ? `Publiée le ${jour(a.publiee_le)} · vue par ${a.vues ?? 0} élève${(a.vues ?? 0) > 1 ? "s" : ""}` : "Brouillon, personne ne la voit"}
            </p>
            <h2 className="mt-1 text-[16px] font-bold">{a.titre}</h2>
            {a.texte && <p className="mt-1 whitespace-pre-wrap text-[14.5px] font-medium [overflow-wrap:anywhere]">{a.texte}</p>}
            {a.video_url && <p className="mt-2"><a href={a.video_url} target="_blank" rel="noreferrer" className="text-[14px] font-bold hover:underline">Voir la vidéo ↗</a></p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="mac-btn mac-btn-def mac-btn-sm" disabled={busy} onClick={() => modifier(a)}>Modifier</button>
              <button type="button" className={`mac-btn mac-btn-sm ${a.publiee_le ? "mac-btn-def" : "mac-btn-primary"}`} disabled={busy} onClick={() => agir("PATCH", { id: a.id, publier: !a.publiee_le })}>{a.publiee_le ? "Retirer" : "Publier pour tous les élèves"}</button>
              <button type="button" className="mac-btn mac-btn-def mac-btn-sm !text-[var(--red)]" disabled={busy} onClick={() => confirm("Supprimer cette annonce pour de bon ?") && agir("DELETE", { id: a.id })}>Supprimer</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
