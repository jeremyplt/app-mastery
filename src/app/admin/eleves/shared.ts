// Types et calculs partagés entre la liste des élèves et la fiche élève.
import { KICKOFF_CALL_URL, STUDENT_CALL_URL } from "@/lib/calendly-events";
import type { ThreadDates } from "@/lib/student-silence";

export type Payment = { date: string; amount: number | null; paid: boolean; paid_at?: string | null };
export type StudentLink = { label: string; url: string };
// Compte de réseau social de l'app (url vide si l'élève a seulement donné le nom).
export type StudentSocial = { label: string; url: string; note?: string };

// Libellés proposés pour les liens de la fiche.
export const LINK_PRESETS = ["Audit", "Réponses au questionnaire", "Dossier Drive", "App Store", "Google Play", "Enregistrement d'appel"];

// Réseaux proposés pour les comptes de l'app.
export const SOCIAL_PRESETS = ["Instagram", "TikTok", "YouTube", "Facebook", "X", "Reddit", "Threads", "LinkedIn", "Site web"];

// "https://www.instagram.com/sentinelle_app/" -> "@sentinelle_app",
// "https://www.sentinelleapp.tech" -> "sentinelleapp.tech".
export function socialHandle(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const first = u.pathname.split("/").filter(Boolean)[0];
    if (/^(instagram\.com|tiktok\.com|x\.com|twitter\.com|threads\.net|youtube\.com)$/.test(host) && first) return `@${first.replace(/^@/, "")}`;
    return `${host}${u.pathname.replace(/\/$/, "")}`;
  } catch {
    return url;
  }
}

// "aujourd'hui", "hier", "il y a 12 jours" à partir d'un horodatage.
export function lastContactLabel(iso: string | null): string {
  if (!iso) return "jamais noté";
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(iso));
  const d = -daysFrom(day);
  return d <= 0 ? "aujourd'hui" : d === 1 ? "hier" : `il y a ${d} jours`;
}
export type SalePayment = { id: string; position: number; amount: number; due_date: string; paid: boolean };

export const MILESTONES = [
  ["kickoff", "Kick-off"],
  ["audit_done", "Audit fait"],
  ["app_published", "App publiée"],
  ["first_sale", "Première vente"],
  ["bilan_done", "Bilan"],
  ["ten_k", "10K"],
  ["guarantee", "Garantie applicable"],
] as const;
export type Milestone = (typeof MILESTONES)[number][0];

export type Student = {
  id: string;
  sale_id: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  app: string | null;
  start_date: string | null;
  payment_label: string | null;
  payments: Payment[];
  notes: string | null;
  consignes_ia?: string | null; // à savoir pour les brouillons WhatsApp
  links: StudentLink[];
  socials: StudentSocial[];
  last_contact_at: string | null;
  whatsapp_threads?: ThreadDates[] | null;
  skool_invited_at: string | null;
  questionnaire_token: string;
  questionnaire_sent_at: string | null;
  questionnaire_answered_at: string | null;
  questionnaire: Record<string, string> | null;
  kickoff_call_at: string | null;
  closing_call_at: string | null;
  // Rappels d'échéance envoyés (élèves sans vente) : "2026-11-07/1000/-3" -> date d'envoi.
  payment_reminders?: Record<string, string> | null;
  // Jalons cochés d'après WhatsApp (lib/whatsapp/jalons) : la preuve affichée sur la fiche.
  milestones_auto?: Partial<Record<Milestone, { date: string | null; preuve: string; source: string; at: string }>> | null;
  archived: boolean;
  // Membre du Skool sans accompagnement : fiche archivée, sans accès à l'espace.
  membre_skool?: boolean;
  sales: {
    id: string;
    contract_status: string;
    contract_signed_at: string | null;
    contract_submission_id: string | null;
    billing: Billing | null;
    skool_invited_at: string | null;
    skool_auto: boolean;
    sale_payments: SalePayment[];
  } | null;
} & Record<Milestone, boolean>;

// Paiement affiché : celui de la vente liée (saleId) ou saisi à la main.
export type ShownPayment = Payment & { saleId?: string };

// Dernier rappel d'échéance envoyé pour un paiement saisi à la main :
// "rappel J+3 le 10 nov." (mêmes clés que studentReminderKey dans lib/payment-reminders).
export function lastReminder(s: Student, p: Payment): string | null {
  const prefix = `${p.date}/${p.amount ?? 0}/`;
  // Une valeur qui n'est pas une date = rappel annulé à la main : on ne l'affiche pas.
  const sent = Object.entries(s.payment_reminders ?? {})
    .filter(([k, v]) => k.startsWith(prefix) && !Number.isNaN(Date.parse(v)))
    .sort((a, b) => a[1].localeCompare(b[1]));
  const last = sent.at(-1);
  if (!last) return null;
  const offset = Number(last[0].slice(prefix.length));
  const label = offset === 0 ? "jour J" : offset > 0 ? `J-${offset}` : `J+${-offset}`;
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(last[1]));
  return `rappel ${label} le ${day}`;
}

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
}

import { addMonths } from "@/lib/students";
import type { Billing } from "@/lib/docuseal";
export { addMonths };

export function endDate(s: Student): string | null {
  return s.start_date ? addMonths(s.start_date, 3) : null;
}

// Bilan = fin de la période de garantie, 6 mois après le début.
export function bilanDate(s: Student): string | null {
  return s.start_date ? addMonths(s.start_date, 6) : null;
}

export function frDate(iso: string, withYear = true): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) }).format(
    new Date(`${iso}T12:00:00`),
  );
}

export function daysFrom(iso: string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);
}

// "dans 4 jours", "aujourd'hui", "il y a 2 jours"
export function relative(iso: string): string {
  const d = daysFrom(iso);
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "demain";
  if (d === -1) return "hier";
  return d > 0 ? `dans ${d} jours` : `il y a ${-d} jours`;
}

export function paymentsOf(s: Student): ShownPayment[] {
  if (s.sales) {
    return [...s.sales.sale_payments]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({ date: p.due_date, amount: Number(p.amount), paid: p.paid, saleId: p.id }));
  }
  return s.payments;
}

export function isLate(p: Payment): boolean {
  return !p.paid && p.date < today();
}

export function money(n: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

// Statut affiché sur la liste et la fiche, dans l'ordre de priorité.
export type Tone = "red" | "orange" | "green" | "blue" | "gray";
export function statusOf(s: Student): { label: string; tone: Tone } {
  if (s.archived) return s.membre_skool ? { label: "Membre Skool", tone: "blue" } : { label: "Archivé", tone: "gray" };
  if (paymentsOf(s).some(isLate)) return { label: "Paiement en retard", tone: "red" };
  const end = endDate(s);
  if (end && daysFrom(end) < 0) return { label: "Accompagnement terminé", tone: "gray" };
  if (end && daysFrom(end) <= 14) return { label: "Fin proche", tone: "orange" };
  return { label: "En cours", tone: "green" };
}

export const TONE_CLASSES: Record<Tone, string> = {
  red: "bg-[color-mix(in_srgb,var(--red)_14%,transparent)] text-[var(--red)]",
  orange: "bg-[color-mix(in_srgb,var(--orange)_16%,transparent)] text-[var(--orange)]",
  green: "bg-[color-mix(in_srgb,var(--green)_15%,transparent)] text-[var(--green)]",
  blue: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent2)]",
  gray: "bg-[var(--field)] text-[var(--fg2)]",
};

// Couleur stable par élève pour l'avatar.
const AVATAR_COLORS = ["#0a84ff", "#30b0c7", "#34c759", "#ff9f0a", "#ff375f", "#bf5af2", "#5e5ce6", "#64d2ff"];
export function avatarColor(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

// Appels élève : « Kick-off App Mastery » pour le démarrage, « Appel élève App
// Mastery » pour la clôture. Le paramètre utm_content dit au webhook s'il
// s'agit du kick-off ou de la clôture.
export function callLink(s: { name: string; email: string | null }, kind: "kickoff" | "cloture"): string {
  const q = new URLSearchParams({ name: s.name, utm_source: "admin", utm_content: kind });
  if (s.email) q.set("email", s.email);
  return `${kind === "kickoff" ? KICKOFF_CALL_URL : STUDENT_CALL_URL}?${q}`;
}
