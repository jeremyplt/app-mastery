import { getAdminClient, withRetry } from "@/lib/supabase";
import { parisDay, parisHour } from "@/lib/call-reminders";
import { brevoDelivery, sendBuiltEmail } from "@/lib/emails/send";
import { adminAlert, contractReminder, formatDueDate, formatMoney, paymentReminder, amountTag, type BankDetails } from "@/lib/emails/ventes";
import { BILLING_FIELDS, contractsConfigured, contractStatus, type Billing } from "@/lib/docuseal";
import { esc } from "@/lib/emails/layout";
import { inviteToSkool } from "@/lib/skool";
import { proofDecision, requestProofAfterSignature } from "@/lib/residence-proofs";
import { sendMetaEvent } from "@/lib/meta-capi";
import { addMonths, type StudentPayment } from "@/lib/students";
import { firstTouch } from "@/lib/utm";
import { silentDays, type ThreadDates } from "@/lib/student-silence";
import { reminderDue, studentReminderDue, studentReminderKey, type StudentReminderRow } from "@/lib/payment-reminders";
import { manualPosition, receivedKey, receivedMap, type AlertedTransaction, type ReceivedMap } from "@/lib/paiements-recus";
import { enoughPaidForSkool, SKOOL_MIN_PAID } from "@/lib/skool-seuil";
import { kickoffUrl, QUESTIONNAIRE_TAG, questionnaireUrl, sendQuestionnaireForSale } from "@/lib/questionnaire";
import { commissionFor, sendMonthlyRecap, sendUnlockAlerts } from "@/lib/commissions";
import { billedWithoutVat } from "@/lib/residence-rules";
import { loadPipeline, pipelineLines } from "@/lib/pipeline";
import { digestSection, type DigestRow } from "@/lib/mises-de-cote/calcul";
import { markReported, readMode, reservesSection, unreportedSetAsides } from "@/lib/mises-de-cote/enregistrement";

export { reminderDue };

// Ventes déclarées dans l'admin (/admin/ventes) : contrat DocuSeal,
// échéancier payé par virement, invitation Skool.
//
// Règles :
// - Le client est "confirmé" quand le contrat est signé ET que le 1er
//   paiement est coché comme reçu (par le webhook Revolut dès que le virement
//   arrive, sinon à la main). À ce moment : événement Purchase envoyé à
//   Meta, alerte à Jeremy.
// - L'invitation Skool et le questionnaire attendent 1 000 encaissés
//   (lib/skool-seuil) : un dépôt de garantie n'ouvre pas l'accès.
// - Contrat envoyé mais pas signé : relance du client à J+1 puis J+3.
// - Chaque échéance non payée reçoit un rappel par email aux jours choisis
//   (par défaut J-3, J-1, le jour J, puis J+3 et J+7 en retard), à partir de
//   9 h, heure de Paris. Les rappels de retard (décalage négatif) annoncent la
//   coupure de l'accès et ne partent que si le contrat est signé : il faut
//   donc que l'échéance soit cochée « Payé » dès qu'un virement arrive. Un
//   virement reçu mais pas coché tout seul (doute) suspend les rappels. Une échéance due le jour
//   même de la vente (l'acompte) n'a pas de rappel avant l'échéance.
// - Les élèves sans vente (arrivés avant cette page, paiements saisis dans
//   /admin/eleves) reçoivent les mêmes rappels, retards compris, s'ils ont un
//   email sur leur fiche. Calculs dans lib/payment-reminders.

export type ContractStatus = "none" | "sent" | "delivered" | "completed" | "declined" | "voided";

export type SalePayment = {
  id: string;
  sale_id: string;
  position: number;
  amount: number;
  due_date: string;
  paid: boolean;
  paid_at: string | null;
  reminders_sent: Record<string, string>;
};

export type Sale = {
  id: string;
  created_at: string;
  created_by: string | null;
  email: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  offer: string;
  total_amount: number;
  currency: string;
  installments: number;
  start_date: string | null;
  company: Record<string, string>;
  // Infos de facturation remplies par le client dans le contrat DocuSeal.
  billing: Billing;
  reminder_offsets: number[];
  notes: string | null;
  contract_status: ContractStatus;
  contract_submission_id: string | null;
  contract_sent_at: string | null;
  contract_signed_at: string | null;
  skool_invited_at: string | null;
  // false : un acompte de réservation ne doit pas ouvrir le Skool, Jeremy invite à la main.
  skool_auto: boolean;
  commission_sans_tva: boolean;
  closer_email?: string | null;
  commission_rate?: number | string | null;
  commission_amount?: number | string | null;
  commission_cancelled_at?: string | null;
  contract_link: string | null;
  // Échéancier écrit dans le dernier contrat envoyé (null : envoyé avant le 16/12/2026).
  contract_schedule: { amount: number; due_date: string }[] | null;
  contract_reminders: Record<string, string>;
  meta_purchase_sent_at: string | null;
  origin: string | null;
  utm: Record<string, string>;
  alerts_sent: Record<string, string>;
  archived: boolean;
  sale_payments: SalePayment[];
};

export const SALE_SELECT = "*, sale_payments(*)";

export const EMPTY_BANK: BankDetails = { holder: "", address: "", iban: "", bic: "", intermediaryBic: "", bank: "" };

export async function getBankDetails(): Promise<BankDetails> {
  const { data } = await getAdminClient().from("site_settings").select("value").eq("key", "bank_details").maybeSingle();
  return { ...EMPTY_BANK, ...(data?.value ?? {}) };
}

export async function setBankDetails(bank: BankDetails): Promise<void> {
  const { error } = await getAdminClient()
    .from("site_settings")
    .upsert({ key: "bank_details", value: bank, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export function bankReady(bank: BankDetails): boolean {
  return Boolean(bank.holder.trim() && bank.iban.trim());
}

export async function getSale(id: string): Promise<Sale> {
  const sale = await withRetry(() => getAdminClient().from("sales").select(SALE_SELECT).eq("id", id).single());
  return normalize(sale as Sale);
}

// Les montants numeric arrivent en chaîne depuis PostgREST.
export function normalize(sale: Sale): Sale {
  return {
    ...sale,
    total_amount: Number(sale.total_amount),
    sale_payments: [...(sale.sale_payments ?? [])]
      .map((p) => ({ ...p, amount: Number(p.amount) }))
      .sort((a, b) => a.position - b.position),
  };
}

export const ADMIN_ALERT_EMAIL = "jeremypltpro@gmail.com";

const ORIGIN_LABELS: Record<string, string> = {
  vsl: "Conférence (VSL)",
  "plan-action": "Plan d'action",
  guide: "Lead magnet",
  candidature: "Candidature",
};

export function originLabel(origin: string | null): string {
  return origin ? (ORIGIN_LABELS[origin] ?? origin) : "Inconnue";
}

function fullName(sale: Pick<Sale, "first_name" | "last_name">): string {
  return [sale.first_name, sale.last_name].filter(Boolean).join(" ");
}

// Bloc « facturation » des alertes : ce que le client a rempli dans le contrat.
export function billingLines(sale: Sale): string[] {
  const rows = BILLING_FIELDS.filter((f) => sale.billing?.[f]).map((f) => `${f} : <b>${esc(sale.billing[f]!)}</b>`);
  return rows.length ? [`<b>🧾 Facturation</b><br>${rows.join("<br>")}`] : [];
}

async function alertJeremy(subject: string, lines: string[], tag?: string, cta?: { label: string; href: string }) {
  const r = await sendBuiltEmail({ email: ADMIN_ALERT_EMAIL, name: "Jeremy" }, adminAlert(subject, lines, tag, cta));
  if (!r.ok) console.error(`Alerte vente "${subject}" non envoyée : ${r.error}`);
}

// Retient qu'une alerte est partie, pour ne pas l'envoyer deux fois.
async function markAlert(sale: Sale, key: string) {
  sale.alerts_sent = { ...sale.alerts_sent, [key]: new Date().toISOString() };
  await getAdminClient().from("sales").update({ alerts_sent: sale.alerts_sent }).eq("id", sale.id);
}

// Le mail « Avant de démarrer » (questionnaire, appel de démarrage, accès à
// l'espace) n'arrive pas : Jeremy est prévenu une fois par envoi, avec de quoi
// joindre l'élève sur WhatsApp. Vaut pour tous les élèves, avec ou sans vente.
// Retourne false s'il n'y a pas de fiche élève.
async function alertAccessMail(where: { id: string } | { sale_id: string }, reason: string): Promise<boolean> {
  const db = getAdminClient();
  const { data: s } = await db.from("students").select("id, name, email, questionnaire_token, questionnaire_sent_at, access_mail_alert_at").match(where).maybeSingle();
  if (!s) return false;
  if (s.access_mail_alert_at && (!s.questionnaire_sent_at || new Date(s.access_mail_alert_at) >= new Date(s.questionnaire_sent_at))) return true;
  const email = s.email ?? "";
  await alertJeremy(
    `⚠️ Mail d'accès pas arrivé : ${s.name}`,
    [
      `Le mail « Avant de démarrer » de <b>${esc(s.name)}</b> (questionnaire, appel de démarrage, accès à son espace) n'est pas arrivé${email ? ` à ${esc(email)}` : ""}.`,
      `Raison : ${esc(reason)}`,
      `<b>Message à lui envoyer sur WhatsApp :</b><br>Salut ${esc(s.name.split(" ")[0])}, mon mail de bienvenue n'arrive pas à ton adresse ${esc(email)}. Tu peux m'en donner une autre ? En attendant, voici ton questionnaire de démarrage : ${esc(questionnaireUrl(s.questionnaire_token))} et le lien pour réserver notre premier appel : ${esc(kickoffUrl(s.name, email))}`,
      "Ensuite, change l'adresse sur sa fiche et clique sur « Renvoyer par email » (ou « Envoyer par email ») dans la carte Kick-start. Il se connectera à son espace avec cette nouvelle adresse.",
    ],
    undefined,
    { label: "Ouvrir la fiche élève", href: `${SITE}/admin/eleves/${s.id}` },
  );
  await db.from("students").update({ access_mail_alert_at: new Date().toISOString() }).eq("id", s.id);
  return true;
}

// Vérifie que les mails d'accès partis depuis moins de deux jours sont arrivés.
// On attend une heure : un refus passager est souvent suivi d'une livraison.
export async function checkAccessMails(now: Date): Promise<string[]> {
  const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  const { data } = await getAdminClient()
    .from("students")
    .select("id, email, questionnaire_sent_at")
    .eq("archived", false)
    .not("email", "is", null)
    .gte("questionnaire_sent_at", ago(48))
    .lte("questionnaire_sent_at", ago(1));
  const failed: string[] = [];
  for (const s of (data ?? []) as { id: string; email: string; questionnaire_sent_at: string }[]) {
    if ((await brevoDelivery(s.email, QUESTIONNAIRE_TAG, new Date(s.questionnaire_sent_at))) !== "failed") continue;
    failed.push(s.email);
    await alertAccessMail({ id: s.id }, "sa boîte mail a refusé le message.");
  }
  return failed;
}

// Origine d'une vente : le premier funnel CRM où le client s'est inscrit,
// sinon une candidature, plus les UTM de son premier contact (fiche CRM ou
// candidature, la plus ancienne qui en a).
// Marque aussi le lead comme client dans le CRM (les séquences s'arrêtent).
export async function linkLead(email: string): Promise<{ origin: string | null; utm: Record<string, string> }> {
  const supabase = getAdminClient();
  const [{ data: leads }, { data: cands }] = await Promise.all([
    supabase
      .from("crm_leads")
      .select("id, source, created_at, utm_source, utm_medium, utm_campaign")
      .eq("email", email)
      .order("created_at", { ascending: true }),
    supabase
      .from("candidatures")
      .select("utm_source, utm_medium, utm_campaign, created_at")
      .eq("email", email)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  if (leads?.length) {
    await supabase
      .from("crm_leads")
      .update({ client: true, client_at: new Date().toISOString() })
      .in("id", leads.map((l) => l.id));
  }
  const cand = cands?.[0];
  const first = firstTouch([...(leads ?? []), ...(cand ? [cand] : [])]);
  const utm = Object.fromEntries(
    Object.entries({ source: first?.utm_source, medium: first?.utm_medium, campaign: first?.utm_campaign }).filter(
      (e): e is [string, string] => Boolean(e[1]),
    ),
  );
  return { origin: leads?.[0]?.source ?? (cand ? "candidature" : null), utm };
}

// Vente supprimée : le lead redevient prospect s'il n'a plus aucune vente.
export async function unlinkLead(email: string) {
  const supabase = getAdminClient();
  const { count } = await supabase.from("sales").select("id", { count: "exact", head: true }).eq("email", email);
  if (!count) await supabase.from("crm_leads").update({ client: false, client_at: null }).eq("email", email);
}

export function isConfirmed(sale: Sale): boolean {
  const first = sale.sale_payments.find((p) => p.position === 1);
  return sale.contract_status === "completed" && Boolean(first?.paid);
}

export function readyForSkool(sale: Sale): boolean {
  return isConfirmed(sale) && sale.skool_auto !== false && !sale.skool_invited_at && enoughPaidForSkool(sale.sale_payments);
}

// Client confirmé (contrat signé + 1er paiement reçu) : invitation Skool,
// Purchase Meta et alerte, chacun une seule fois. Ne fait rien sinon.
export async function onConfirmed(sale: Sale): Promise<{ invited: boolean; error?: string }> {
  if (!isConfirmed(sale)) return { invited: false };
  let result: { invited: boolean; error?: string } = { invited: false };
  // Invitation à la main (skool_auto désactivé) : ni Skool ni questionnaire ici,
  // ils partent avec le bouton « Inviter sur Skool » de la fiche élève.
  const autoSkool = sale.skool_auto !== false && enoughPaidForSkool(sale.sale_payments);
  if (readyForSkool(sale)) result = await inviteSkoolNow(sale);

  // Questionnaire de démarrage, envoyé avec l'invitation Skool (une fois).
  if (autoSkool) {
    const q = await sendQuestionnaireForSale(sale.id);
    if (q.status === "failed") {
      console.error(`Questionnaire non envoyé à ${sale.email} : ${q.error}`);
      const alerted = await alertAccessMail({ sale_id: sale.id }, q.error ?? "erreur inconnue");
      if (!alerted && !sale.alerts_sent.access_mail) {
        await alertJeremy(`⚠️ Mail d'accès pas envoyé : ${fullName(sale)}`, [
          `<b>${fullName(sale)}</b> est client, mais n'a pas de fiche élève : son mail « Avant de démarrer » ne peut pas partir.`,
          "Crée sa fiche dans /admin/eleves, puis clique sur « Inviter sur Skool » : le mail part avec.",
        ]);
        await markAlert(sale, "access_mail");
      }
    }
  }

  // En local, on n'envoie pas de vraie vente à Meta (sauf avec un code de test
  // de l'Events Manager) : les tests ne doivent pas fausser les pubs.
  const metaLive = process.env.NODE_ENV === "production" || Boolean(process.env.META_TEST_EVENT_CODE);
  if (!sale.meta_purchase_sent_at && !metaLive) {
    console.log(`Meta Purchase ignoré en dev pour ${sale.email} (${sale.total_amount} ${sale.currency})`);
  }
  if (!sale.meta_purchase_sent_at && metaLive) {
    await sendMetaEvent({
      eventName: "Purchase",
      eventId: `sale-${sale.id}`,
      actionSource: "phone_call",
      userData: {
        email: sale.email,
        phone: sale.phone ?? undefined,
        firstName: sale.first_name,
        lastName: sale.last_name ?? undefined,
      },
      customData: { value: sale.total_amount, currency: sale.currency, content_name: sale.offer },
    });
    sale.meta_purchase_sent_at = new Date().toISOString();
    await getAdminClient().from("sales").update({ meta_purchase_sent_at: sale.meta_purchase_sent_at }).eq("id", sale.id);
  }

  if (!sale.alerts_sent.client) {
    await alertJeremy(`🎉 ${fullName(sale)} est client (${formatMoney(sale.total_amount, sale.currency)})`, [
      `Montant : ${amountTag(formatMoney(sale.total_amount, sale.currency))} en ${sale.installments} fois.`,
      `<b>${fullName(sale)}</b> a signé son contrat et son 1er paiement est reçu.`,
      sale.skool_invited_at || result.invited
        ? "L'invitation Skool est partie."
        : !autoSkool
          ? sale.skool_auto === false
            ? "Skool : invitation à la main, depuis la fiche élève."
            : `Skool : l'invitation partira toute seule quand ${formatMoney(SKOOL_MIN_PAID, sale.currency)} seront encaissés.`
        : `⚠️ L'invitation Skool n'a pas pu partir${result.error ? ` (${result.error})` : ""}. Relance-la depuis la page ventes.`,
      `Origine : ${originLabel(sale.origin)}. ${sale.meta_purchase_sent_at ? "Vente envoyée à Meta." : "Vente pas envoyée à Meta (test en local)."}`,
      ...billingLines(sale),
    ]);
    await markAlert(sale, "client");
  }
  return result;
}

export async function inviteSkoolNow(sale: Sale): Promise<{ invited: boolean; error?: string }> {
  const r = await inviteToSkool(sale.email);
  if (!r.ok) return { invited: false, error: r.error };
  sale.skool_invited_at = new Date().toISOString();
  await getAdminClient().from("sales").update({ skool_invited_at: sale.skool_invited_at }).eq("id", sale.id);
  return { invited: true };
}

// Relance du contrat à envoyer maintenant (1 = J+1, 3 = J+3), ou null.
export function contractReminderDue(sale: Sale, now = new Date()): 1 | 3 | null {
  if (sale.archived || !sale.contract_link || !sale.contract_sent_at) return null;
  if (sale.contract_status !== "sent" && sale.contract_status !== "delivered") return null;
  if (parisHour(now) < 9 || parisHour(now) >= 21) return null;
  const days = (now.getTime() - new Date(sale.contract_sent_at).getTime()) / 86_400_000;
  if (days >= 3 && !sale.contract_reminders["3"]) return 3;
  if (days >= 1 && days < 3 && !sale.contract_reminders["1"]) return 1;
  return null;
}

// Rappels d'échéance des élèves sans vente. Un email par rappel dû, noté dans
// students.payment_reminders pour ne jamais partir deux fois.
async function runStudentReminders(now: Date, bank: BankDetails, received: ReceivedMap, reminders: Record<string, string>, errors: Record<string, string>) {
  const supabase = getAdminClient();
  const rows = await withRetry(() =>
    supabase.from("students").select("id, name, email, archived, payments, payment_reminders").is("sale_id", null).eq("archived", false),
  );
  for (const student of (rows ?? []) as StudentReminderRow[]) {
    const list = [...(student.payments ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    for (const [i, payment] of list.entries()) {
      if (received.has(receivedKey(student.id, manualPosition(student.payments ?? [], payment)))) continue;
      const offset = studentReminderDue(student, payment, now);
      if (offset === null) continue;
      if (!bankReady(bank)) {
        errors[`${student.email} rappel`] = "Coordonnées bancaires manquantes (/admin/ventes)";
        continue;
      }
      const [firstName, ...rest] = student.name.trim().split(/\s+/);
      const built = paymentReminder({
        firstName,
        lastName: rest.join(" ") || null,
        amount: payment.amount!,
        currency: "EUR",
        dueDate: payment.date,
        position: i + 1,
        installments: list.length,
        offset,
        bank,
      });
      const r = await sendBuiltEmail({ email: student.email!.trim(), name: firstName }, built);
      if (!r.ok) {
        errors[`${student.email} rappel ${i + 1}`] = r.error ?? "envoi impossible";
        continue;
      }
      student.payment_reminders = { ...(student.payment_reminders ?? {}), [studentReminderKey(payment, offset)]: now.toISOString() };
      const { error } = await supabase.from("students").update({ payment_reminders: student.payment_reminders }).eq("id", student.id);
      if (error) errors[`${student.email} rappel ${i + 1} noté`] = error.message;
      reminders[`${student.email} ${i + 1}/${list.length}`] = built.tag;
    }
  }
}

export function buildReminder(sale: Sale, payment: SalePayment, offset: number, bank: BankDetails) {
  return paymentReminder({
    firstName: sale.first_name,
    lastName: sale.last_name,
    amount: payment.amount,
    currency: sale.currency,
    dueDate: payment.due_date,
    position: payment.position,
    installments: sale.installments,
    offset,
    bank,
  });
}

export function contractPending(sale: Sale): boolean {
  return (
    Boolean(sale.contract_submission_id) &&
    contractsConfigured() &&
    !["completed", "declined", "voided"].includes(sale.contract_status)
  );
}

// Applique un nouveau statut de contrat : enregistrement, alertes à Jeremy,
// et client confirmé si le 1er paiement est déjà coché. Appelée par le
// webhook DocuSeal, l'ouverture de la page ventes et le cron.
export async function applyContractStatus(
  sale: Sale,
  next: ContractStatus,
  completedAt?: string,
  billing?: Billing,
): Promise<boolean> {
  if (next === sale.contract_status) return false;
  const update: Partial<Sale> = { contract_status: next };
  if (next === "completed") update.contract_signed_at = completedAt ?? new Date().toISOString();
  if (billing && Object.keys(billing).length) update.billing = billing;
  // Vente facturée hors taxe : la commission du closer se calcule sur le total.
  if (next === "completed" && !sale.commission_sans_tva && billedWithoutVat(update.billing ?? sale.billing)) {
    update.commission_sans_tva = true;
    if (sale.closer_email && !sale.commission_cancelled_at) update.commission_amount = commissionFor(Number(sale.total_amount), Number(sale.commission_rate ?? 20), true);
  }
  await getAdminClient().from("sales").update(update).eq("id", sale.id);
  Object.assign(sale, update);

  const first = sale.sale_payments.find((p) => p.position === 1);
  if (next === "completed" && !first?.paid && !sale.alerts_sent.signed) {
    await alertJeremy(`✍️ ${fullName(sale)} a signé son contrat`, [
      `<b>${fullName(sale)}</b> vient de signer son contrat (${amountTag(formatMoney(sale.total_amount, sale.currency))} en ${sale.installments} fois).`,
      first
        ? `Dès que le virement de ${amountTag(formatMoney(first.amount, sale.currency))} arrive sur Revolut, l'échéance se coche toute seule. L'invitation Skool part à partir de ${formatMoney(SKOOL_MIN_PAID, sale.currency)} encaissés.`
        : "",
      ...billingLines(sale),
    ]);
    await markAlert(sale, "signed");
  }
  if ((next === "declined" || next === "voided") && !sale.alerts_sent[next]) {
    await alertJeremy(`❌ Contrat ${next === "declined" ? "refusé" : "expiré"} : ${fullName(sale)}`, [
      `Le contrat de <b>${fullName(sale)}</b> (${sale.email}) a été ${next === "declined" ? "refusé" : "laissé expirer"}.`,
      "Les rappels de paiement sont coupés pour cette vente.",
    ]);
    await markAlert(sale, next);
  }
  if (next === "completed") await onConfirmed(sale);
  if (next === "completed") await requestProofIfNeeded(sale);
  return true;
}

// Après la signature : un particulier hors UE reçoit tout de suite le lien pour
// déposer son justificatif de domicile. Sans ce document, pas de facture sans TVA.
// Une panne ici ne doit jamais gêner le reste de la signature.
async function requestProofIfNeeded(sale: Sale): Promise<void> {
  try {
    const decision = proofDecision(sale.billing);
    if (decision === "skip") return;
    const pays = sale.billing?.["Pays"] || "non renseigné";
    const statut = sale.billing?.["Statut"] || "non renseigné";
    if (decision === "check") {
      await alertJeremy(`Justificatif de domicile : à vérifier pour ${fullName(sale)}`, [
        `<b>${fullName(sale)}</b> a signé son contrat, mais je ne peux pas savoir si c'est un particulier hors UE (statut : ${esc(statut)}, pays : ${esc(pays)}).`,
        "Si c'est le cas, envoie-lui la demande de justificatif depuis /admin/factures.",
      ]);
      return;
    }
    const r = await requestProofAfterSignature(sale.id);
    if (r.action === "failed") {
      await alertJeremy(`Justificatif de domicile : envoi échoué pour ${fullName(sale)}`, [
        `La demande de justificatif de <b>${fullName(sale)}</b> (${esc(pays)}) n'est pas partie : ${esc(r.error ?? "erreur inconnue")}.`,
        "Envoie-la depuis /admin/factures.",
      ]);
    }
  } catch (err) {
    console.error("Demande de justificatif :", err);
  }
}

// Va lire le statut chez DocuSeal et l'applique. Retourne le nouveau statut
// s'il a changé.
export async function syncContract(sale: Sale): Promise<ContractStatus | null> {
  const { status, completedAt, billing } = await contractStatus(sale.contract_submission_id!);
  return (await applyContractStatus(sale, status, completedAt, billing)) ? status : null;
}

// Virements reçus et signalés à Jeremy mais pas cochés tout seuls, et l'élève
// de chaque vente. Une lecture ratée arrête le passage : mieux vaut un rappel
// un quart d'heure plus tard qu'une relance à quelqu'un qui a payé.
async function loadReceived(): Promise<{ received: ReceivedMap; studentBySale: Map<string, string> }> {
  const supabase = getAdminClient();
  const txs = await withRetry(() =>
    supabase.from("revolut_transactions").select("student_id, schedule_position, amount, currency").eq("match_status", "alert").eq("state", "completed").not("student_id", "is", null),
  );
  const students = await withRetry(() => supabase.from("students").select("id, sale_id").not("sale_id", "is", null));
  return {
    received: receivedMap((txs ?? []) as AlertedTransaction[]),
    studentBySale: new Map(((students ?? []) as { id: string; sale_id: string }[]).map((s) => [s.sale_id, s.id])),
  };
}

// Un passage du cron : met à jour les contrats DocuSeal, invite sur le
// Skool quand c'est prêt, envoie les rappels d'échéance dus.
export async function runVentes(now = new Date()) {
  const supabase = getAdminClient();
  const rows = await withRetry(() => supabase.from("sales").select(SALE_SELECT).eq("archived", false));
  const sales = ((rows ?? []) as Sale[]).map(normalize);
  const bank = await getBankDetails();
  const { received, studentBySale } = await loadReceived();

  const contracts: Record<string, string> = {};
  const skool: Record<string, string> = {};
  const reminders: Record<string, string> = {};
  const errors: Record<string, string> = {};

  for (const sale of sales) {
    // 1. Contrat : suivre le statut de la demande de signature.
    if (contractPending(sale)) {
      try {
        const next = await syncContract(sale);
        if (next) contracts[sale.email] = next;
      } catch (err) {
        errors[`${sale.email} contrat`] = err instanceof Error ? err.message : String(err);
      }
    }

    // 2. Client confirmé : Skool, Meta, alerte.
    if (isConfirmed(sale) && (readyForSkool(sale) || !sale.meta_purchase_sent_at || !sale.alerts_sent.client)) {
      const r = await onConfirmed(sale);
      if (r.invited) skool[sale.email] = "invité";
      else if (r.error) errors[`${sale.email} skool`] = r.error;
    }

    // 2 bis. Relance du contrat pas encore signé.
    const step = contractReminderDue(sale, now);
    if (step) {
      const built = contractReminder(sale.first_name, sale.contract_link!, step);
      const r = await sendBuiltEmail({ email: sale.email, name: sale.first_name }, built);
      if (r.ok) {
        sale.contract_reminders = { ...sale.contract_reminders, [String(step)]: now.toISOString() };
        await supabase.from("sales").update({ contract_reminders: sale.contract_reminders }).eq("id", sale.id);
        reminders[`${sale.email} contrat`] = built.tag;
      } else {
        errors[`${sale.email} relance contrat`] = r.error ?? "envoi impossible";
      }
    }

    // 2 ter. Vente enregistrée sans contrat (case décochée, envoi refusé) :
    // alerte une seule fois, 30 min après, pour qu'un contrat ne reste jamais
    // en attente sans que Jeremy le sache.
    if (
      sale.contract_status === "none" &&
      !sale.alerts_sent.no_contract &&
      now.getTime() - new Date(sale.created_at).getTime() > 30 * 60_000
    ) {
      await alertJeremy(
        `📭 Contrat jamais envoyé : ${fullName(sale)}`,
        [
          `La vente de <b>${fullName(sale)}</b> (${sale.email}, ${amountTag(formatMoney(sale.total_amount, sale.currency))} en ${sale.installments} fois) est enregistrée, mais aucun contrat n'est parti.`,
          `Ouvre la page Ventes et clique « Envoyer le contrat ».`,
        ],
        "vente-contrat-non-envoye",
        { label: "Ouvrir les ventes", href: `${SITE}/admin/ventes` },
      );
      await markAlert(sale, "no_contract");
    }

    // 3. Rappels d'échéance.
    for (const payment of sale.sale_payments) {
      if (received.has(receivedKey(studentBySale.get(sale.id) ?? "", payment.position))) continue;
      const offset = reminderDue(sale, payment, now);
      if (offset === null) continue;
      if (!bankReady(bank)) {
        errors[`${sale.email} rappel`] = "Coordonnées bancaires manquantes (/admin/ventes)";
        continue;
      }
      const built = buildReminder(sale, payment, offset, bank);
      const r = await sendBuiltEmail({ email: sale.email, name: sale.first_name }, built);
      if (!r.ok) {
        errors[`${sale.email} rappel ${payment.position}`] = r.error ?? "envoi impossible";
        continue;
      }
      await supabase
        .from("sale_payments")
        .update({ reminders_sent: { ...payment.reminders_sent, [String(offset)]: now.toISOString() } })
        .eq("id", payment.id);
      reminders[`${sale.email} ${payment.position}/${sale.installments}`] = built.tag;
    }
  }

  // 4. Rappels d'échéance des élèves sans vente.
  await runStudentReminders(now, bank, received, reminders, errors).catch((err) => {
    errors.eleves = err instanceof Error ? err.message : String(err);
  });

  // Mails d'accès refusés par la boîte de l'élève.
  const accessFailed = await checkAccessMails(now).catch((err) => {
    errors.acces = err instanceof Error ? err.message : String(err);
    return [] as string[];
  });

  // Commissions : alerte au déblocage, récap du 1er du mois.
  const commissionMail = async (to: { email: string; name?: string }, subject: string, lines: string[], tag: string) => {
    const r = await sendBuiltEmail(to, adminAlert(subject, lines, tag, { label: "Voir les commissions", href: `${SITE}/admin/commissions` }));
    if (!r.ok) throw new Error(r.error ?? "envoi impossible");
  };
  const unlocks = await sendUnlockAlerts(commissionMail, parisHour(now)).catch((err) => {
    errors.commissions = err instanceof Error ? err.message : String(err);
    return 0;
  });
  const recap = await sendMonthlyRecap(commissionMail, parisDay(now), parisHour(now)).catch((err) => {
    errors.recap = err instanceof Error ? err.message : String(err);
    return false;
  });

  const digest = await sendDailyDigest(sales, now, received, studentBySale).catch((err) => {
    errors.digest = err instanceof Error ? err.message : String(err);
    return false;
  });

  return { active: sales.length, contracts, skool, reminders, accessFailed, digest, unlocks, recap, errors };
}

const SITE = "https://www.jeremypitault.com";

// Jours avant une échéance où Jeremy est prévenu (0 = le jour même).
const END_NOTICE_DAYS = [7, 1, 0];
const BILAN_NOTICE_DAYS = [14, 7, 0];

function dayGap(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function inDays(n: number): string {
  return n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`;
}

type StudentRow = {
  id: string;
  name: string;
  email: string | null;
  app: string | null;
  start_date: string | null;
  sale_id: string | null;
  payments: StudentPayment[];
  bilan_done: boolean;
  whatsapp_threads: ThreadDates[] | null;
};

// Échéances des élèves (/admin/eleves) pour le point du jour : fin de
// l'accompagnement (J-7, veille, jour J), bilan (J-14, J-7, jour J, puis
// chaque lundi tant qu'il n'est pas coché) et paiements saisis à la main pour
// les élèves sans vente (les autres sont déjà comptés avec les ventes). Le
// lundi, aussi les élèves en cours d'accompagnement qui n'ont rien écrit sur
// WhatsApp depuis au moins SILENT_DAYS jours.
export async function studentDeadlines(today: string, isMonday: boolean, now = new Date(), received: ReceivedMap = new Map()) {
  const { data } = await getAdminClient()
    .from("students")
    .select("id, name, email, app, start_date, sale_id, payments, bilan_done, whatsapp_threads(last_inbound_at)")
    .eq("archived", false);
  const ends: string[] = [];
  const silent: string[] = [];
  const bilans: string[] = [];
  const due: string[] = [];
  const late: string[] = [];
  const toTick: string[] = [];
  for (const s of (data ?? []) as StudentRow[]) {
    const who = `<a href="${SITE}/admin/eleves/${s.id}" style="color:#0a84ff;font-weight:600">${s.name}</a>${s.app ? ` (${s.app})` : ""}`;
    if (s.start_date) {
      const end = addMonths(s.start_date, 3);
      const n = dayGap(today, end);
      if (END_NOTICE_DAYS.includes(n)) {
        ends.push(`${who} : fin le ${formatDueDate(end)}, ${inDays(n)}. Prévois l'appel de clôture.`);
      }
      const bilan = addMonths(s.start_date, 6);
      const b = dayGap(today, bilan);
      if (!s.bilan_done && (BILAN_NOTICE_DAYS.includes(b) || (b < 0 && isMonday))) {
        bilans.push(
          b < 0
            ? `${who} : bilan prévu le ${formatDueDate(bilan)}, il y a ${-b} jours, pas encore coché.`
            : `${who} : bilan le ${formatDueDate(bilan)}, ${inDays(b)}.`,
        );
      }
    }
    const quiet = isMonday ? silentDays(s, now) : null;
    if (quiet !== null) silent.push(`${who} : aucun message depuis ${quiet} jours.`);
    if (!s.sale_id) {
      for (const p of s.payments) {
        if (p.paid) continue;
        const got = received.get(receivedKey(s.id, manualPosition(s.payments, p)));
        if (got) {
          toTick.push(`${who} : ${formatMoney(got.amount, got.currency)} reçus (échéance du ${formatDueDate(p.date)})`);
          continue;
        }
        if (p.date > today) continue;
        const amount = p.amount ? amountTag(formatMoney(p.amount), p.date < today) : "montant non précisé";
        // Sans email ou sans montant, l'élève ne reçoit aucun rappel : à
        // relancer à la main.
        const noReminder = !s.email?.trim() || !p.amount ? " · <b>aucun rappel automatique</b> (pas d'email ou de montant sur la fiche)" : "";
        (p.date === today ? due : late).push(`${who} : ${amount} (${formatDueDate(p.date)})${noReminder}`);
      }
    }
  }
  return { ends, bilans, due, late, toTick, silent };
}

// Point du jour envoyé à Jeremy à 9 h (heure de Paris) s'il y a quelque chose
// à vérifier : virements attendus aujourd'hui ou en retard, contrats envoyés
// depuis plus de 2 jours et toujours pas signés, fins d'accompagnement et
// bilans des élèves qui approchent. Une fois par jour au plus.
async function sendDailyDigest(sales: Sale[], now: Date, received: ReceivedMap, studentBySale: Map<string, string>): Promise<boolean> {
  if (parisHour(now) < 9) return false;
  const today = parisDay(now);
  const supabase = getAdminClient();
  const { data: state } = await supabase.from("site_settings").select("value").eq("key", "ventes_digest").maybeSingle();
  if (state?.value?.day === today) return false;

  const due: string[] = [];
  const late: string[] = [];
  const toTick: string[] = [];
  const unsigned: string[] = [];
  const notSent: string[] = [];
  for (const sale of sales) {
    if (sale.contract_status === "none" && now.getTime() - new Date(sale.created_at).getTime() > 30 * 60_000) {
      notSent.push(`${fullName(sale)} (${sale.email}), vente du ${formatDueDate(sale.created_at.slice(0, 10))}`);
    }
    if (sale.contract_status === "declined" || sale.contract_status === "voided") continue;
    for (const p of sale.sale_payments) {
      if (p.paid) continue;
      const got = received.get(receivedKey(studentBySale.get(sale.id) ?? "", p.position));
      if (got) {
        toTick.push(`${fullName(sale)} : ${formatMoney(got.amount, got.currency)} reçus (échéance ${p.position}/${sale.installments} de ${formatMoney(p.amount, sale.currency)})`);
        continue;
      }
      if (p.due_date > today) continue;
      const line = `${fullName(sale)} : ${amountTag(formatMoney(p.amount, sale.currency), p.due_date < today)} (échéance ${p.position}/${sale.installments}, ${formatDueDate(p.due_date)})`;
      (p.due_date === today ? due : late).push(line);
    }
    if (
      (sale.contract_status === "sent" || sale.contract_status === "delivered") &&
      sale.contract_sent_at &&
      now.getTime() - new Date(sale.contract_sent_at).getTime() > 2 * 86_400_000
    ) {
      unsigned.push(`${fullName(sale)} (${sale.email}), envoyé le ${formatDueDate(sale.contract_sent_at.slice(0, 10))}`);
    }
  }

  const isMonday = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", weekday: "short" }).format(now) === "Mon";
  const students = await studentDeadlines(today, isMonday, now, received);
  due.push(...students.due);
  late.push(...students.late);
  toTick.push(...students.toTick);
  // Le lundi, le pipeline de la semaine (leads et RDV) ; best-effort.
  const pipeline = isMonday
    ? await loadPipeline(now).then(pipelineLines).catch((err) => {
        console.error("Point du jour : pipeline non calculé", err);
        return [] as string[];
      })
    : [];

  // Mises de côté TVA et closer pas encore présentées (simulation, à virer ou
  // virées) ; best-effort, la table peut ne pas exister encore.
  const asideMode = await readMode(supabase).catch(() => null);
  const asideRows = await unreportedSetAsides(supabase, asideMode?.mode ?? "auto").catch((err) => {
    console.error("Point du jour : mises de côté non lues", err);
    return [] as DigestRow[];
  });
  // Réserves chez BGL : montants à virer le lundi, rappel le jeudi.
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", weekday: "short" }).format(now);
  const reserves = asideMode
    ? await reservesSection(supabase, asideMode, weekday, now).catch((err) => {
        console.error("Point du jour : réserves BGL non calculées", err);
        return null;
      })
    : null;
  const asides = digestSection(asideRows);

  await supabase.from("site_settings").upsert({ key: "ventes_digest", value: { day: today }, updated_at: now.toISOString() });
  if (!due.length && !late.length && !toTick.length && !unsigned.length && !notSent.length && !students.ends.length && !students.bilans.length && !students.silent.length && !pipeline.length && !asides && !reserves) return false;

  const list = (items: string[]) => items.map((i) => `• ${i}`).join("<br>");
  const lines: string[] = [];
  if (due.length) lines.push(`<b>💶 Virements attendus aujourd'hui</b><br>${list(due)}`);
  if (toTick.length) lines.push(`<b>✅ Virements reçus, à cocher</b> (l'argent est là, mais le montant ou la devise ne colle pas à l'échéance ; le client ne reçoit aucune relance)<br>${list(toTick)}`);
  if (late.length) lines.push(`<b>⏰ Virements en retard</b> (aucun virement reconnu sur Revolut : s'il est arrivé sous un autre nom, coche « Payé », sinon le client reçoit une relance à J+3 et J+7 qui annonce la coupure de son accès)<br>${list(late)}`);
  if (notSent.length) lines.push(`<b>📭 Contrats jamais envoyés</b> (ouvre /admin/ventes et clique « Envoyer le contrat »)<br>${list(notSent)}`);
  if (unsigned.length) lines.push(`<b>✍️ Contrats pas encore signés</b><br>${list(unsigned)}`);
  if (students.ends.length) lines.push(`<b>🏁 Fins d'accompagnement</b><br>${list(students.ends)}`);
  if (students.bilans.length) lines.push(`<b>📋 Bilans (fin de garantie)</b><br>${list(students.bilans)}`);
  if (students.silent.length) lines.push(`<b>🔕 Sans nouvelles depuis une semaine</b> (d'après WhatsApp : un petit message de ta part peut les relancer)<br>${list(students.silent)}`);
  if (pipeline.length) lines.push(`<b>📈 Pipeline de la semaine</b><br>${list(pipeline)}`);
  if (reserves) lines.push(`<b>🏦 ${esc(reserves.headline)}</b><br>${list(reserves.lines.map(esc))}`);
  if (asides) lines.push(`<b>🏦 ${esc(asides.headline)}</b><br>${list(asides.lines.map(esc))}`);
  const count = due.length + late.length + toTick.length;
  const onlyStudents = !count && !unsigned.length && !notSent.length;
  const studentItems = students.ends.length + students.bilans.length + students.silent.length;
  await alertJeremy(
    count
      ? `💶 ${count} virement${count > 1 ? "s" : ""} à vérifier aujourd'hui`
      : notSent.length
        ? "📭 Un contrat n'est jamais parti"
        : unsigned.length
          ? "✍️ Des contrats attendent une signature"
        : studentItems
          ? "📅 Échéances élèves du jour"
          : pipeline.length
            ? "📈 Pipeline de la semaine"
            : reserves
              ? "🏦 Virements TVA et Closers à faire chez BGL"
              : "🏦 Mises de côté du jour",
    lines,
    "vente-admin-jour",
    onlyStudents
      ? studentItems
        ? { label: "Ouvrir les élèves", href: `${SITE}/admin/eleves` }
        : { label: "Ouvrir le CRM", href: `${SITE}/admin/crm` }
      : undefined,
  );
  if (asides) {
    await markReported(supabase, asideRows.map((r) => r.id), now).catch((err) => console.error("Point du jour : mises de côté non marquées", err));
  }
  return true;
}
