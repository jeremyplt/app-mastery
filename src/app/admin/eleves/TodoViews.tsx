"use client";

// Onglets « À faire » et « Démarrage » de la page élèves : la vue focus sur ce
// qui attend Jeremy, au lieu de la liste complète.
import Link from "next/link";
import { useState } from "react";
import { lastExchange } from "@/lib/student-silence";
import { isOnboarding, studentTodos, todoScore, upcomingKickoffs, type Todo, type TodoTone } from "@/lib/student-todo";
import { TONE_CLASSES, avatarColor, callLink, daysFrom, isLate, lastContactLabel, paymentsOf, type Student } from "./shared";

const TODO_TONE: Record<TodoTone, string> = { red: TONE_CLASSES.red, orange: TONE_CLASSES.orange, blue: TONE_CLASSES.blue };

export function todosOf(s: Student): Todo[] {
  return studentTodos(s, { latePayment: paymentsOf(s).some(isLate) });
}

const callWhen = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(iso));

function Avatar({ name }: { name: string }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-bold text-white" style={{ background: avatarColor(name) }}>
      {ini}
    </span>
  );
}

function waLink(phone: string | null): string | null {
  const digits = phone?.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : null;
}

// Liste des élèves qui ont quelque chose en attente, les plus urgents en haut.
export function TodoView({ students, onContacted }: { students: Student[]; onContacted: (id: string) => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const rows = students
    .filter((s) => !s.archived)
    .map((s) => ({ s, todos: todosOf(s) }))
    .filter((r) => r.todos.length > 0)
    .sort((a, b) => todoScore(b.todos) - todoScore(a.todos));
  const kickoffs = upcomingKickoffs(students);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 1800);
    });
  }

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="mac-group">
        {rows.length === 0 && <p className="px-4 py-5 text-sm font-semibold text-[var(--fg2)]">Rien en attente. Tout le monde est lancé.</p>}
        {rows.map(({ s, todos }) => {
          const wa = waLink(s.phone);
          const needsKickoff = todos.some((t) => t.key === "kickoff");
          const never = todos.some((t) => t.key === "never_contacted");
          return (
            <div key={s.id} className="flex flex-col gap-2.5 border-b border-[var(--sep)] px-4 py-3.5 last:border-b-0 sm:flex-row sm:items-start sm:justify-between">
              <Link href={`/admin/eleves/${s.id}`} className="group flex min-w-0 items-start gap-3">
                <Avatar name={s.name} />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold group-hover:text-[var(--accent2)]">{s.name}</p>
                  <p className="text-[12px] font-medium text-[var(--fg3)]">
                    {s.app || "App à définir"} · dernier échange : {lastContactLabel(lastExchange(s.last_contact_at, s.whatsapp_threads))}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {todos.map((t) => (
                      <span key={t.key} className={`rounded-md px-1.5 py-0.5 text-[11.5px] font-bold ${TODO_TONE[t.tone]}`}>
                        {t.label}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
              <div className="flex shrink-0 flex-wrap gap-1.5 sm:justify-end">
                {wa && (
                  <a href={wa} target="_blank" rel="noreferrer" className="mac-btn mac-btn-def mac-btn-sm">
                    WhatsApp
                  </a>
                )}
                {needsKickoff && (
                  <button type="button" onClick={() => copy(callLink(s, "kickoff"), s.id)} className="mac-btn mac-btn-def mac-btn-sm">
                    {copied === s.id ? "Lien copié" : "Lien kick-off"}
                  </button>
                )}
                {never && (
                  <button type="button" onClick={() => onContacted(s.id)} className="mac-btn mac-btn-def mac-btn-sm">
                    C&apos;est fait, contacté
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <aside className="mac-group h-fit p-4">
        <p className="text-[13px] font-bold text-[var(--fg2)]">Kick-offs à venir</p>
        {kickoffs.length === 0 && <p className="mt-2 text-sm font-medium text-[var(--fg3)]">Aucun kick-off réservé.</p>}
        <ul className="mt-2 space-y-2.5">
          {kickoffs.map((s) => (
            <li key={s.id}>
              <Link href={`/admin/eleves/${s.id}`} className="group block">
                <p className="text-[14px] font-bold group-hover:text-[var(--accent2)]">{s.name}</p>
                <p className="text-[12.5px] font-semibold text-[var(--green)]">{callWhen(s.kickoff_call_at!)}</p>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

// Étapes du démarrage, cochées ou non, pour chaque élève en démarrage.
type Step = { label: string; done: boolean; detail?: string; na?: boolean; later?: boolean };
function stepsOf(s: Student): Step[] {
  const contacted = lastExchange(s.last_contact_at, s.whatsapp_threads);
  const skool = s.skool_invited_at || s.sales?.skool_invited_at;
  return [
    { label: "Contacté", done: Boolean(contacted), detail: contacted ? lastContactLabel(contacted) : undefined },
    { label: "Contrat", done: s.sales?.contract_status === "completed", na: !s.sales },
    // Invitation automatique au paiement : rien à faire avant le début.
    { label: "Skool", done: Boolean(skool), later: !skool && s.sales?.skool_auto !== false && Boolean(s.start_date && daysFrom(s.start_date) > 0), detail: !skool && s.start_date && daysFrom(s.start_date) > 0 ? "au début" : undefined },
    { label: "Questionnaire", done: Boolean(s.questionnaire_answered_at), detail: !s.questionnaire_answered_at && s.questionnaire_sent_at ? "envoyé" : undefined },
    {
      label: "Kick-off",
      done: Boolean(s.kickoff_call_at || s.kickoff),
      detail: s.kickoff_call_at
        ? new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(s.kickoff_call_at))
        : undefined,
    },
  ];
}

export function onboardingStudents(students: Student[]): Student[] {
  return students
    .filter((s) => isOnboarding(s))
    .sort((a, b) => (b.start_date ?? "9999").localeCompare(a.start_date ?? "9999"));
}

export function OnboardingView({ students }: { students: Student[] }) {
  const list = onboardingStudents(students);
  const labels = ["Contacté", "Contrat", "Skool", "Questionnaire", "Kick-off"];
  if (list.length === 0) return <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">Aucun élève en démarrage.</p>;
  return (
    <div className="mac-group mt-4 overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))] gap-3 border-b border-[var(--sep)] px-4 py-2.5 text-xs font-bold text-[var(--fg2)]">
          <span>Élève (démarrage depuis moins de 30 jours ou kick-off pas fait)</span>
          {labels.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
        {list.map((s) => (
          <Link
            key={s.id}
            href={`/admin/eleves/${s.id}`}
            className="group grid grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))] items-center gap-3 border-b border-[var(--sep)] px-4 py-3 last:border-b-0 hover:bg-[color-mix(in_srgb,var(--fg)_3%,transparent)]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={s.name} />
              <div className="min-w-0">
                <p className="truncate text-[14.5px] font-bold group-hover:text-[var(--accent2)]">{s.name}</p>
                <p className="text-[12px] font-medium text-[var(--fg3)]">
                  {s.start_date
                    ? `Début ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(`${s.start_date}T12:00:00`))}`
                    : "Pas de date de début"}
                </p>
              </div>
            </div>
            {stepsOf(s).map((st) => (
              <div key={st.label} className="min-w-0">
                <span
                  className={`inline-block rounded-md px-1.5 py-0.5 text-[12px] font-bold ${
                    st.na || st.later ? TONE_CLASSES.gray : st.done ? TONE_CLASSES.green : TONE_CLASSES.red
                  }`}
                >
                  {st.na ? "-" : st.done ? "✓" : st.later ? "Plus tard" : "À faire"}
                </span>
                {st.detail && <p className="mt-0.5 truncate text-[11.5px] font-medium text-[var(--fg3)]">{st.detail}</p>}
              </div>
            ))}
          </Link>
        ))}
      </div>
    </div>
  );
}
