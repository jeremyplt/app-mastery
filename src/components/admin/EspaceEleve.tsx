"use client";

import { useEffect, useState } from "react";
import type { EspaceResume } from "@/lib/espace";

// Carte « Espace élève » de la fiche : ce que l'élève fait dans son espace
// (site appmastery) et le bouton pour voir son espace comme lui.

const eur = (n: number | null) => (n === null ? "–" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €`);
const nb = (n: number | null) => (n === null ? "–" : n.toLocaleString("fr-FR"));
const week = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

export function seenLabel(iso: string | null): string {
  if (!iso) return "jamais venu";
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "venu aujourd'hui" : d === 1 ? "venu hier" : `venu il y a ${d} jours`;
}

export default function EspaceEleve({ studentId }: { studentId: string }) {
  const [r, setR] = useState<EspaceResume | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`/api/admin/eleves/espace?id=${studentId}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((d: { resumes?: EspaceResume[] }) => {
        if (!d.resumes?.[0]) throw new Error();
        setR(d.resumes[0]);
      })
      .catch(() => setError(true));
  }, [studentId]);

  return (
    <section className="mac-group p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-bold">Espace élève</h2>
        <a href={`/api/admin/eleves/espace/ouvrir?id=${studentId}`} target="_blank" rel="noreferrer" className="mac-btn mac-btn-def mac-btn-sm">
          Voir son espace ›
        </a>
      </div>

      {error && <p className="text-sm font-semibold text-[var(--fg2)]">L&apos;espace élève ne répond pas pour l&apos;instant.</p>}
      {!r && !error && <p className="text-sm font-semibold text-[var(--fg2)]">Chargement...</p>}

      {r && (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
            {[
              ["Étape en cours", r.step ? `${r.step.n}. ${r.step.title}` : "Parcours terminé"],
              ["Actions faites", `${r.tasksDone}/${r.tasksTotal}`],
              ["Dernière visite", seenLabel(r.lastSeen).replace(/^venu /, "").replace(/^jamais venu$/, "jamais")],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-bold text-[var(--fg2)]">{k}</dt>
                <dd className="mt-0.5 text-[14.5px] font-semibold">{v}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-5 mb-1.5 text-xs font-bold text-[var(--fg2)]">Points de la semaine</p>
          {r.checkins.length === 0 ? (
            <p className="text-sm font-semibold text-[var(--fg3)]">Aucun point noté pour l&apos;instant.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-[13.5px]">
                  <thead>
                    <tr className="text-xs font-bold text-[var(--fg2)]">
                      <th className="py-1.5 pr-3 font-bold">Semaine du</th>
                      <th className="py-1.5 pr-3 font-bold">Revenus</th>
                      <th className="py-1.5 pr-3 font-bold">Téléch.</th>
                      <th className="py-1.5 pr-3 font-bold">Contenus</th>
                      <th className="py-1.5 font-bold">Meilleure vidéo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.checkins.slice(0, 6).map((c) => (
                      <tr key={c.week_start} className="border-t border-[var(--sep)] font-semibold">
                        <td className="py-1.5 pr-3 text-[var(--fg2)]">{week(c.week_start)}</td>
                        <td className="py-1.5 pr-3">{eur(c.revenue)}</td>
                        <td className="py-1.5 pr-3">{nb(c.downloads)}</td>
                        <td className="py-1.5 pr-3">{nb(c.contents_posted)}</td>
                        <td className="py-1.5">{c.best_views === null ? "–" : `${nb(c.best_views)} vues`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {r.checkins.some((c) => c.win || c.blocker) && (
                <ul className="mt-4 space-y-2">
                  {r.checkins.filter((c) => c.win || c.blocker).slice(0, 3).map((c) => (
                    <li key={c.week_start} className="rounded-lg bg-[var(--field)] px-3 py-2 text-[13.5px] font-medium">
                      <span className="text-xs font-bold text-[var(--fg3)]">Semaine du {week(c.week_start)}</span>
                      {c.win && <span className="mt-0.5 block"><span className="font-bold text-[var(--green)]">Victoire : </span>{c.win}</span>}
                      {c.blocker && <span className="mt-0.5 block"><span className="font-bold text-[var(--orange)]">Blocage : </span>{c.blocker}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {!!r.iaActions?.length && (
            <div className="mt-5">
              <p className="mb-1.5 text-xs font-bold text-[var(--fg2)]">Actions choisies par l’élève avec l’assistant</p>
              <ul className="divide-y divide-[var(--sep)] text-[13.5px] font-medium">
                {r.iaActions.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 py-2">
                    <span className={`shrink-0 font-bold ${a.done ? "text-[var(--green)]" : "text-[var(--fg2)]"}`}>{a.done ? "Fait" : "À faire"}</span>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{a.text}</span>
                    {a.at && <time className="shrink-0 text-xs text-[var(--fg3)]" dateTime={a.at}>
                      {new Date(a.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" })}
                    </time>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-5 mb-1.5 text-xs font-bold text-[var(--fg2)]">
            Questions à l&apos;assistant IA{r.iaQuestions ? ` (${r.iaQuestions})` : ""}
          </p>
          {r.iaLast.length === 0 ? (
            <p className="text-sm font-semibold text-[var(--fg3)]">Aucune question pour l&apos;instant.</p>
          ) : (
            <ul className="space-y-1.5">
              {r.iaLast.map((q) => (
                <Question key={q.id ?? q.created_at} question={q} studentId={studentId} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Question({ question: q, studentId }: { question: EspaceResume["iaLast"][number]; studentId: string }) {
  const [reply, setReply] = useState("");
  const [sent, setSent] = useState(q.coachReply);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = !sent && q.feedback === "bloque" && !q.reviewedAt;
  async function send() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/eleves/espace", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, id: q.id, reply }),
      });
      if (!res.ok) {
        setError((await res.json()).error ?? "Enregistrement impossible.");
        return;
      }
      setSent(reply.trim());
    } catch {
      setError("Connexion interrompue. Vérifie la fiche avant de réessayer.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className={`rounded-lg px-3 py-2.5 text-[13.5px] font-medium [overflow-wrap:anywhere] ${pending ? "bg-[var(--field)] outline outline-[var(--orange)]" : "bg-[var(--field)]"}`}>
      <p className="mb-1 text-xs font-bold text-[var(--fg3)]">
        {new Date(q.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
        {pending && <span className="text-[var(--orange)]"> · L’élève demande de l’aide</span>}
        {q.feedback === "utile" && <span className="text-[var(--green)]"> · Réponse utile</span>}
      </p>
      <p className="whitespace-pre-wrap">{q.content}</p>
      {q.answer && <details className="mt-2 text-[var(--fg2)]" open={pending}>
        <summary className="cursor-pointer text-xs font-bold">Réponse de l’assistant</summary>
        <p className="mt-1 whitespace-pre-wrap">{q.answer}</p>
      </details>}
      {sent && <p className="mt-2 whitespace-pre-wrap"><b className="text-[var(--green)]">Réponse de l’équipe · </b>{sent}</p>}
      {pending && <div className="mt-3">
        <textarea value={reply} disabled={busy} onChange={(e) => setReply(e.target.value)} rows={3} maxLength={3000}
          className="mac-field w-full" aria-label="Réponse à l’élève" placeholder="Ta réponse apparaîtra dans le chat de l’élève." />
        {error && <p role="alert" className="my-1 text-[var(--red)]">{error}</p>}
        <button type="button" className="mac-btn mac-btn-def mac-btn-sm mt-2" onClick={send} disabled={busy || !reply.trim()}>
          {busy ? "Enregistrement…" : "Répondre dans le chat"}
        </button>
      </div>}
    </li>
  );
}
