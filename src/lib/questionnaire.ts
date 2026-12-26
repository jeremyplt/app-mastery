import { getAdminClient } from "@/lib/supabase";
import { sendBuiltEmail } from "@/lib/emails/send";
import { P, button, esc, signature, wrap } from "@/lib/emails/layout";
import type { BuiltEmail } from "@/lib/emails/transactional";
import { ESPACE_URL } from "@/lib/espace";

// Questionnaire de démarrage envoyé à chaque nouvel élève (avec l'invitation
// Skool, ou à la main depuis sa fiche). L'élève répond sur
// /questionnaire/[token] ; les réponses arrivent dans sa fiche et Jeremy est
// prévenu par email.

export { QUESTIONS, type Question } from "@/lib/questionnaire-questions";

const SITE = "https://www.jeremypitault.com";

export const QUESTIONNAIRE_TAG = "eleve-questionnaire";

export function questionnaireUrl(token: string): string {
  return `${SITE}/questionnaire/${token}`;
}

// Lien Calendly secret du kick-off (30 min + 30 min de marge, à 14, 15 ou 16 h, 24 h de
// préavis). Il n'est donné que dans cet email. Nom et email sont pré-remplis :
// l'élève n'a rien à retaper et le RDV se rattache à sa fiche par l'email.
const KICKOFF_URL = "https://calendly.com/jeremypltpro/kick-off-app-mastery";

export function kickoffUrl(name: string, email: string): string {
  const u = new URL(KICKOFF_URL);
  u.searchParams.set("name", name);
  u.searchParams.set("email", email);
  return u.toString();
}

// L'espace élève s'ouvre en même temps que le Skool : contrat signé et 1 000 €
// encaissés, ou quand l'invitation ou cet email part à la main (acces.ts, ../appmastery).
export function questionnaireEmail(firstName: string, link: string, kickoff: string, email: string): BuiltEmail {
  const body = `
<p ${P}>Salut ${esc(firstName)},</p>
<p ${P}>Bienvenue dans App Mastery ! Pour qu'on démarre du bon pied, il y a trois étapes.</p>
<p ${P}><strong>1. Réponds au questionnaire.</strong> Ça prend quelques minutes : tes liens, tes outils, tes régies publicitaires, tes réseaux sociaux, tes concurrents. À la fin, je te demande aussi de m'envoyer quelques accès. Je lis tout avant notre appel de démarrage, pour qu'on aille droit à l'essentiel.</p>
${button("Répondre au questionnaire", link)}
<p ${P}><strong>2. Réserve notre appel de démarrage.</strong> Il dure 30 minutes, le mardi ou le jeudi après-midi. Prends le premier créneau qui te convient.</p>
${button("Réserver mon appel de démarrage", kickoff)}
<p ${P}><strong>3. Entre dans ton espace élève.</strong> Tu y trouves ton parcours étape par étape, la banque de contenus, l'assistant IA et tous mes retours sur ton app. Connecte-toi avec cette adresse : <strong>${esc(email)}</strong>. Tu reçois un lien par email, il n'y a pas de mot de passe.</p>
${button("Ouvrir mon espace", ESPACE_URL)}
<p ${P}>Pour la suite, la première leçon sur Skool t'explique comment me joindre et quand on s'appelle.</p>
<p ${P}>Si tu as la moindre question, réponds simplement à cet email.</p>
${signature("À très vite")}`;
  return { subject: "Avant de démarrer", html: wrap(body), tag: QUESTIONNAIRE_TAG };
}

type StudentRow = { id: string; name: string; email: string | null; questionnaire_token: string };

// Envoie (ou renvoie) le questionnaire à un élève. Retourne une erreur lisible.
// Ce mail porte l'accès à l'espace : il part même si l'élève s'est désinscrit
// des emails avant d'acheter (demande de Jeremy, 26/12/2026).
export async function sendQuestionnaire(studentId: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = getAdminClient();
  const { data } = await supabase.from("students").select("id, name, email, questionnaire_token").eq("id", studentId).maybeSingle();
  const s = data as StudentRow | null;
  if (!s) return { ok: false, error: "Élève introuvable" };
  if (!s.email) return { ok: false, error: "Ajoute d'abord l'email de l'élève sur sa fiche" };
  const email = questionnaireEmail(s.name.split(" ")[0], questionnaireUrl(s.questionnaire_token), kickoffUrl(s.name, s.email), s.email.trim());
  const r = await sendBuiltEmail({ email: s.email, name: s.name }, email, { mustArrive: true });
  if (!r.ok) return { ok: false, error: r.error ?? "Envoi impossible" };
  await supabase.from("students").update({ questionnaire_sent_at: new Date().toISOString() }).eq("id", s.id);
  return { ok: true };
}

// Questionnaire de l'élève d'une vente, une seule fois : il porte le lien vers
// l'espace élève, donc il accompagne toujours l'invitation Skool.
export async function sendQuestionnaireForSale(saleId: string): Promise<{ status: "sent" | "already" | "failed"; error?: string }> {
  const { data } = await getAdminClient().from("students").select("id, questionnaire_sent_at").eq("sale_id", saleId).maybeSingle();
  if (!data) return { status: "failed", error: "Aucune fiche élève liée à cette vente" };
  if (data.questionnaire_sent_at) return { status: "already" };
  const r = await sendQuestionnaire(data.id);
  return r.ok ? { status: "sent" } : { status: "failed", error: r.error };
}
