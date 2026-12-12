"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import AdminNav from "@/components/admin/AdminNav";
import { addMonths, avatarColor, bilanDate, endDate, frDate, initials, today, type Student } from "../shared";

// Planning des élèves : une barre par élève, du début à la fin de son
// accompagnement (3 mois), la ligne d'aujourd'hui, et ce qui commence bientôt.
// Les dates viennent de la fiche élève (« Date de début ») : la changer là-bas
// déplace la barre ici.

type Phase = "en-cours" | "a-venir" | "termine";
type Row = { s: Student; start: string; end: string; bilan: string | null; phase: Phase };
type Filter = "actuels" | "tous";

const DAY = 86_400_000;
const PX_PER_DAY = 7;

const toMs = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const diffDays = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);
const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;

function phaseOf(start: string, end: string, now: string): Phase {
  if (start > now) return "a-venir";
  if (end <= now) return "termine";
  return "en-cours";
}

function relDays(n: number): string {
  if (n === 0) return "aujourd'hui";
  if (n === 1) return "demain";
  if (n === -1) return "hier";
  return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`;
}

// Couleurs lisibles dans les deux thèmes (l'accent de l'admin est noir ou blanc).
const BAR: Record<Phase, string> = {
  "en-cours": "bg-[var(--green)] text-[var(--bg)]",
  "a-venir": "bg-[var(--field)] text-[var(--fg)] ring-1 ring-inset ring-[var(--fg2)]",
  termine: "bg-[color-mix(in_srgb,var(--fg)_10%,transparent)] text-[var(--fg2)]",
};

export default function PlanningPage() {
  const [authorized, setAuthorized] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("actuels");
  const scroller = useRef<HTMLDivElement>(null);
  // Colonne des noms plus étroite sur téléphone, pour laisser voir la frise.
  const [NAME_COL, setNameCol] = useState(200);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const apply = () => setNameCol(mq.matches ? 132 : 200);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  const now = today();

  useEffect(() => {
    fetch("/api/admin/check")
      .then((r) => r.json())
      .then((d) => {
        if (d.role === "owner" || d.role === "coach") {
          setAuthorized(true);
          setIsOwner(d.role === "owner");
        } else window.location.href = d.admin ? "/admin/crm" : "/membres";
      })
      .catch(() => {
        window.location.href = "/membres";
      });
  }, []);

  useEffect(() => {
    if (!authorized) return;
    fetch("/api/admin/eleves", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => ({ error: "réseau" }))
      .then((d: { students?: Student[]; error?: string }) => {
        if (d.students) setStudents(d.students);
        else setError(d.error ?? "Chargement impossible");
        setLoading(false);
      });
  }, [authorized]);

  const rows: Row[] = useMemo(
    () =>
      students
        .filter((s) => !s.archived && s.start_date)
        .map((s) => {
          const start = s.start_date as string;
          const end = endDate(s) as string;
          return { s, start, end, bilan: bilanDate(s), phase: phaseOf(start, end, now) };
        })
        .sort((a, b) => a.start.localeCompare(b.start) || a.s.name.localeCompare(b.s.name)),
    [students, now],
  );
  const noDate = students.filter((s) => !s.archived && !s.start_date);
  const shown = filter === "tous" ? rows : rows.filter((r) => r.phase !== "termine");

  const enCours = rows.filter((r) => r.phase === "en-cours");
  const aVenir = rows.filter((r) => r.phase === "a-venir");
  const finProche = enCours.filter((r) => diffDays(now, r.end) <= 30);
  const termines = rows.filter((r) => r.phase === "termine");

  // Fenêtre de la frise : du début du mois du premier élève affiché (au plus tôt
  // 2 mois avant aujourd'hui) jusqu'à la fin du dernier accompagnement, et au
  // moins 4 mois après aujourd'hui.
  const range = useMemo(() => {
    const minStart = shown.length ? shown[0].start : now;
    const from = firstOfMonth(filter === "tous" ? minStart : [minStart, addMonths(now, -2)].sort().at(-1)!);
    const maxEnd = [addMonths(now, 4), ...shown.map((r) => r.end)].sort().at(-1)!;
    const to = firstOfMonth(addMonths(maxEnd, 1));
    const months: { iso: string; left: number; width: number }[] = [];
    for (let m = from; m < to; m = addMonths(m, 1)) {
      const next = addMonths(m, 1);
      months.push({ iso: m, left: diffDays(from, m) * PX_PER_DAY, width: diffDays(m, next) * PX_PER_DAY });
    }
    return { from, to, width: diffDays(from, to) * PX_PER_DAY, months };
  }, [shown, now, filter]);

  const x = (iso: string) => Math.max(0, Math.min(range.width, diffDays(range.from, iso) * PX_PER_DAY));
  const todayX = x(now);

  // À l'ouverture, la ligne d'aujourd'hui est placée vers le premier tiers.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = Math.max(0, todayX - (el.clientWidth - NAME_COL) / 3);
  }, [todayX, loading, NAME_COL]);

  if (!authorized) return null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] antialiased">
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <AdminNav current="planning" isOwner={isOwner} />

        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight">Planning des élèves</h1>
            <p className="mt-1 text-[14px] font-medium text-[var(--fg2)]">
              Chaque barre va du début à la fin de l&apos;accompagnement (3 mois). La date de début se change sur la fiche de l&apos;élève.
            </p>
          </div>
          <Link href="/admin/eleves" className="mac-btn mac-btn-def mac-btn-sm">
            Liste des élèves
          </Link>
        </header>

        {error && <p className="mt-3 text-sm font-semibold text-[var(--red)]">Erreur : {error}</p>}

        {/* Chiffres du jour */}
        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Chiffres du jour">
          {[
            { label: "En cours aujourd'hui", value: enCours.length, tone: "text-[var(--green)]" },
            { label: "Commencent bientôt", value: aVenir.length, tone: "text-[var(--fg)]" },
            { label: "Finissent dans 30 jours", value: finProche.length, tone: "text-[var(--orange)]" },
            { label: "Terminés", value: termines.length, tone: "text-[var(--fg2)]" },
          ].map((t) => (
            <div key={t.label} className="mac-group px-4 py-3">
              <p className="text-[12.5px] font-bold text-[var(--fg2)]">{t.label}</p>
              <p className={`mt-1 text-[30px] font-bold leading-none tabular-nums ${t.tone}`}>{loading ? "…" : t.value}</p>
            </div>
          ))}
        </section>

        {/* Frise */}
        <section className="mac-group mt-5 overflow-hidden" aria-label="Frise des accompagnements">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sep)] px-4 py-3">
            <p className="text-[14px] font-bold">
              Aujourd&apos;hui, {frDate(now)} : {enCours.length} élève{enCours.length > 1 ? "s" : ""} en cours
            </p>
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-3 text-[12.5px] font-semibold text-[var(--fg2)] sm:flex">
                <span className="flex items-center gap-1.5"><i className={`inline-block h-2.5 w-5 rounded-sm ${BAR["en-cours"]}`} />En cours</span>
                <span className="flex items-center gap-1.5"><i className={`inline-block h-2.5 w-5 rounded-sm ${BAR["a-venir"]}`} />À venir</span>
                <span className="flex items-center gap-1.5"><i className={`inline-block h-2.5 w-5 rounded-sm ${BAR.termine}`} />Terminé</span>
              </div>
              <div className="mac-seg">
                <button className={filter === "actuels" ? "on" : ""} onClick={() => setFilter("actuels")}>
                  En cours et à venir
                </button>
                <button className={filter === "tous" ? "on" : ""} onClick={() => setFilter("tous")}>
                  Tous
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <p className="px-4 py-6 text-sm font-semibold text-[var(--fg2)]">Chargement...</p>
          ) : shown.length === 0 ? (
            <p className="px-4 py-6 text-sm font-semibold text-[var(--fg2)]">Aucun élève avec une date de début.</p>
          ) : (
            <div ref={scroller} className="overflow-x-auto">
              <div className="relative" style={{ width: NAME_COL + range.width }}>
                {/* Mois */}
                <div className="sticky top-0 z-20 flex border-b border-[var(--sep)] bg-[var(--group)]">
                  <div className="sticky left-0 z-30 shrink-0 border-r border-[var(--sep)] bg-[inherit] px-4 py-2 text-[12px] font-bold text-[var(--fg2)]" style={{ width: NAME_COL }}>
                    Élève
                  </div>
                  <div className="relative h-9" style={{ width: range.width }}>
                    {range.months.map((m) => (
                      <div key={m.iso} className="absolute top-0 h-full border-l border-[var(--sep)] px-2 py-2 text-[12px] font-bold capitalize text-[var(--fg2)]" style={{ left: m.left, width: m.width }}>
                        {new Intl.DateTimeFormat("fr-FR", { month: "long", year: m.iso.slice(5, 7) === "01" || m.iso === range.from ? "numeric" : undefined }).format(new Date(`${m.iso}T12:00:00`))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Lignes */}
                <div className="relative">
                  {/* Quadrillage des mois et ligne d'aujourd'hui, derrière les barres */}
                  <div className="pointer-events-none absolute inset-y-0" style={{ left: NAME_COL, width: range.width }} aria-hidden="true">
                    {range.months.map((m) => (
                      <div key={m.iso} className="absolute inset-y-0 border-l border-[var(--sep)] opacity-60" style={{ left: m.left }} />
                    ))}
                    <div className="absolute inset-y-0 z-10 w-0.5 bg-[var(--red)]" style={{ left: todayX }} />
                  </div>

                  {shown.map((r) => {
                    const left = x(r.start);
                    const width = Math.max(6, x(r.end) - left);
                    const toEnd = diffDays(now, r.end);
                    const toStart = diffDays(now, r.start);
                    const detail =
                      r.phase === "a-venir" ? `Commence ${relDays(toStart)}` : r.phase === "en-cours" ? `Fin ${relDays(toEnd)}` : `Terminé le ${frDate(r.end, false)}`;
                    return (
                      <div key={r.s.id} className="group relative flex h-12 items-center border-b border-[var(--sep)] last:border-b-0">
                        <Link
                          href={`/admin/eleves/${r.s.id}`}
                          className="sticky left-0 z-20 flex h-full shrink-0 items-center gap-2.5 border-r border-[var(--sep)] bg-[var(--group)] px-3 hover:bg-[var(--field)] sm:px-4"
                          style={{ width: NAME_COL }}
                        >
                          <span className="hidden h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white sm:grid" style={{ background: avatarColor(r.s.name) }}>
                            {initials(r.s.name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[13.5px] font-bold">{r.s.name}</span>
                            <span className={`block truncate text-[11.5px] font-semibold ${r.phase === "en-cours" && toEnd <= 30 ? "text-[var(--orange)]" : "text-[var(--fg2)]"}`}>{detail}</span>
                          </span>
                        </Link>
                        <div className="relative h-full" style={{ width: range.width }}>
                          <Link
                            href={`/admin/eleves/${r.s.id}`}
                            title={`${r.s.name} : du ${frDate(r.start)} au ${frDate(r.end)}${r.bilan ? ` · bilan le ${frDate(r.bilan)}` : ""}`}
                            className={`absolute top-1/2 flex h-7 -translate-y-1/2 items-center ${r.phase === "a-venir" ? "justify-start" : "justify-end"} overflow-hidden rounded-lg px-2.5 text-[12px] font-bold whitespace-nowrap transition-opacity hover:opacity-85 ${BAR[r.phase]}`}
                            style={{ left, width }}
                          >
                            {frDate(r.start, false)} → {frDate(r.end, false)}
                          </Link>
                          {r.bilan && x(r.bilan) > x(r.end) && (
                            <span
                              className="absolute top-1/2 h-0 -translate-y-1/2 border-t-2 border-dashed border-[color-mix(in_srgb,var(--fg)_22%,transparent)]"
                              style={{ left: x(r.end) + 2, width: Math.max(0, x(r.bilan) - x(r.end) - 2) }}
                              title={`Garantie jusqu'au bilan, le ${frDate(r.bilan)}`}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <p className="border-t border-[var(--sep)] px-4 py-2.5 text-[12.5px] font-medium text-[var(--fg2)]">
            Ligne rouge : aujourd&apos;hui. Pointillés : la période de garantie, jusqu&apos;au bilan à 6 mois.
          </p>
        </section>

        {/* Prochains démarrages et fins */}
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <section className="mac-group p-4" aria-label="Prochains démarrages">
            <h2 className="text-[15px] font-bold">Prochains démarrages</h2>
            {aVenir.length === 0 ? (
              <p className="mt-2 text-sm font-semibold text-[var(--fg2)]">Aucun démarrage prévu.</p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--sep)]">
                {aVenir.map((r) => (
                  <li key={r.s.id}>
                    <Link href={`/admin/eleves/${r.s.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:opacity-80">
                      <span className="text-[14px] font-bold">{r.s.name}</span>
                      <span className="text-[13px] font-semibold text-[var(--fg2)]">
                        {frDate(r.start)} · {relDays(diffDays(now, r.start))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="mac-group p-4" aria-label="Fins dans les 30 jours">
            <h2 className="text-[15px] font-bold">Finissent dans les 30 jours</h2>
            {finProche.length === 0 ? (
              <p className="mt-2 text-sm font-semibold text-[var(--fg2)]">Aucune fin d&apos;accompagnement dans les 30 jours.</p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--sep)]">
                {finProche
                  .sort((a, b) => a.end.localeCompare(b.end))
                  .map((r) => (
                    <li key={r.s.id}>
                      <Link href={`/admin/eleves/${r.s.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:opacity-80">
                        <span className="text-[14px] font-bold">{r.s.name}</span>
                        <span className="text-[13px] font-semibold text-[var(--orange)]">
                          {frDate(r.end)} · {relDays(diffDays(now, r.end))}
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>

        {noDate.length > 0 && (
          <p className="mt-4 text-[13px] font-medium text-[var(--fg2)]">
            Sans date de début (absents du planning) :{" "}
            {noDate.map((s, i) => (
              <span key={s.id}>
                {i > 0 && ", "}
                <Link href={`/admin/eleves/${s.id}`} className="font-bold underline underline-offset-2">
                  {s.name}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
      </div>
    </div>
  );
}
