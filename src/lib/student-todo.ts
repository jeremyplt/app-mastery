// « À faire » de la page élèves : ce qui attend Jeremy pour chaque élève
// (jamais contacté, kick-off pas réservé, message WhatsApp sans réponse...).
// Sans code serveur : calculé dans le navigateur à partir de la liste.
import { lastExchange, silentDays, type ThreadDates } from "./student-silence";

// Un élève est « en démarrage » tant que le kick-off n'est pas fait ou pendant
// les 30 jours qui suivent son début (ou avant son début).
export const ONBOARDING_DAYS = 30;

// Message WhatsApp sans réponse : signalé pendant 3 jours. Au-delà, c'est
// souvent un « merci » qui n'appelle pas de réponse ; « sans nouvelles »
// prend le relais.
export const REPLY_DAYS = 3;

export type TodoTone = "red" | "orange" | "blue";
export type TodoKey = "never_contacted" | "kickoff" | "contract" | "skool" | "questionnaire" | "reply" | "silent" | "late_payment";
export type Todo = { key: TodoKey; label: string; tone: TodoTone };

export type TodoStudent = {
  archived: boolean;
  start_date: string | null;
  last_contact_at: string | null;
  whatsapp_threads?: ThreadDates[] | null;
  kickoff: boolean;
  kickoff_call_at: string | null;
  skool_invited_at: string | null;
  questionnaire_sent_at: string | null;
  questionnaire_answered_at: string | null;
  sales: { contract_status: string; contract_submission_id: string | null; skool_invited_at: string | null } | null;
};

const parisDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
const dayGap = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

function ago(iso: string, today: string): string {
  const d = dayGap(parisDay(new Date(iso)), today);
  return d <= 0 ? "aujourd'hui" : d === 1 ? "hier" : `il y a ${d} jours`;
}

export function isOnboarding(s: TodoStudent, now = new Date()): boolean {
  if (s.archived) return false;
  if (!s.kickoff) return true;
  if (!s.start_date) return true;
  return dayGap(s.start_date, parisDay(now)) <= ONBOARDING_DAYS;
}

// Message de l'élève plus récent que la dernière réponse de Jeremy (tous fils
// confondus), comme « À répondre » dans l'onglet WhatsApp : un fil marqué
// « Traité » depuis, ou dont l'IA a jugé que le dernier message n'appelait
// pas de réponse (un pouce, un merci, « ok c'est noté »), ne compte pas.
export function unansweredSince(threads: ThreadDates[] | null | undefined): string | null {
  const ms = (x: string | null | undefined) => (x ? Date.parse(x) : -Infinity);
  const max = (xs: (string | null | undefined)[]) =>
    xs.filter((x): x is string => Boolean(x)).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? null;
  const pending = (threads ?? []).filter((t) => {
    if (!t.last_inbound_at) return false;
    const inbound = Date.parse(t.last_inbound_at);
    if (inbound <= ms(t.handled_at)) return false;
    if (t.needs_reply === false && inbound <= ms(t.summarized_through)) return false;
    return true;
  });
  const inbound = max(pending.map((t) => t.last_inbound_at));
  const outbound = max((threads ?? []).map((t) => t.last_outbound_at));
  if (!inbound) return null;
  return !outbound || Date.parse(inbound) > Date.parse(outbound) ? inbound : null;
}

// Liste des choses à faire, de la plus urgente à la moins urgente.
export function studentTodos(s: TodoStudent, opts: { latePayment?: boolean } = {}, now = new Date()): Todo[] {
  if (s.archived) return [];
  const today = parisDay(now);
  const todos: Todo[] = [];
  const onboarding = isOnboarding(s, now);
  const started = Boolean(s.start_date && s.start_date <= today);

  if (!lastExchange(s.last_contact_at, s.whatsapp_threads)) todos.push({ key: "never_contacted", label: "Jamais contacté", tone: "red" });
  if (opts.latePayment) todos.push({ key: "late_payment", label: "Paiement en retard", tone: "red" });
  if (!s.kickoff && !s.kickoff_call_at) todos.push({ key: "kickoff", label: "Kick-off pas réservé", tone: "red" });

  if (s.sales && s.sales.contract_status !== "completed") {
    todos.push({ key: "contract", label: s.sales.contract_submission_id ? "Contrat pas encore signé" : "Contrat pas envoyé", tone: "orange" });
  }
  if (s.sales && started && onboarding && !s.skool_invited_at && !s.sales.skool_invited_at) {
    todos.push({ key: "skool", label: "Pas encore invité sur Skool", tone: "orange" });
  }
  if (onboarding && !s.questionnaire_answered_at) {
    todos.push(
      s.questionnaire_sent_at
        ? { key: "questionnaire", label: `Questionnaire pas rempli (envoyé ${ago(s.questionnaire_sent_at, today)})`, tone: "orange" }
        : { key: "questionnaire", label: "Questionnaire pas envoyé", tone: "orange" },
    );
  }

  const waiting = unansweredSince(s.whatsapp_threads);
  if (waiting && dayGap(parisDay(new Date(waiting)), today) <= REPLY_DAYS) todos.push({ key: "reply", label: `A écrit sur WhatsApp ${ago(waiting, today)}, sans réponse`, tone: "blue" });
  const silent = silentDays(s, now);
  if (silent !== null) todos.push({ key: "silent", label: `Sans nouvelles depuis ${silent} jours`, tone: "orange" });

  return todos;
}

// Tri de la liste « À faire » : d'abord les rouges, puis le plus de tâches.
export function todoScore(todos: Todo[]): number {
  const weight = { red: 100, orange: 10, blue: 1 } as const;
  return todos.reduce((n, t) => n + weight[t.tone], 0);
}

// Kick-offs réservés à venir (ou aujourd'hui), du plus proche au plus lointain.
export function upcomingKickoffs<T extends TodoStudent>(students: T[], now = new Date()): T[] {
  const today = parisDay(now);
  return students
    .filter((s) => !s.archived && s.kickoff_call_at && parisDay(new Date(s.kickoff_call_at)) >= today)
    .sort((a, b) => Date.parse(a.kickoff_call_at!) - Date.parse(b.kickoff_call_at!));
}
