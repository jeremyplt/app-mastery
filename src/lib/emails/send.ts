// Envoi d'un email construit dans le code via l'API transactionnelle Brevo.
// Expéditeur et réponse : contact@jeremypitault.com. Chaque envoi porte son
// tag, c'est ce qui permet de le retrouver dans l'admin (/admin/emails).

import type { BuiltEmail } from "@/lib/emails/transactional";

const BREVO_SMTP = "https://api.brevo.com/v3/smtp/email";

export type SendResult = { ok: boolean; messageId?: string; error?: string };

// Pièces jointes en base64 et copie cachée, pour les emails qui en ont besoin
// (les factures).
export type SendOptions = {
  attachments?: { name: string; content: string }[];
  bcc?: { email: string }[];
  // Emails qui doivent arriver (facture, justificatif) : on vérifie d'abord que
  // Brevo ne bloque pas l'adresse. Sinon Brevo accepte l'envoi puis le bloque
  // sans erreur (cas de Jonathan, désinscrit d'une séquence le 21/11/2026).
  checkBlocked?: boolean;
  // Email indispensable à un client (accès à son espace) : si l'adresse est
  // bloquée parce qu'il s'est désinscrit, on lève le blocage puis on envoie. Il
  // reste désinscrit des newsletters (emailBlacklisted ne change pas, vérifié le
  // 26/12/2026). Seule une adresse en échec est refusée, avec une erreur.
  mustArrive?: boolean;
};

// Adresse bloquée pour les emails transactionnels chez Brevo (désinscription,
// plainte, rebond) : null si elle ne l'est pas. L'API ne filtre pas par adresse,
// on parcourt la liste (quelques centaines au plus).
export async function brevoBlock(email: string): Promise<{ reason: string; since: string; bounced: boolean } | null> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return null;
  const target = email.trim().toLowerCase();
  for (let offset = 0; offset < 2000; offset += 100) {
    const res = await fetch(`https://api.brevo.com/v3/smtp/blockedContacts?limit=100&offset=${offset}`, {
      headers: { "api-key": apiKey, Accept: "application/json" },
    });
    if (!res.ok) return null; // vérification impossible : on n'empêche pas l'envoi
    const d = (await res.json()) as { contacts?: { email: string; reason?: { code?: string; message?: string }; blockedAt?: string }[] };
    const list = d.contacts ?? [];
    const hit = list.find((c) => c.email.toLowerCase() === target);
    if (hit) {
      const code = hit.reason?.code ?? "";
      const bounced = /bounce|invalid/i.test(code);
      const reason = /unsubscribed/i.test(code) ? "désinscrit de tes emails" : bounced ? "adresse en échec" : /spam|complain/i.test(code) ? "a signalé un email comme spam" : hit.reason?.message || code || "bloquée";
      return { reason, since: (hit.blockedAt ?? "").slice(0, 10), bounced };
    }
    if (list.length < 100) return null;
  }
  return null;
}

// Lève le blocage transactionnel d'une adresse. Ne touche pas aux newsletters.
async function brevoUnblock(email: string): Promise<boolean> {
  const res = await fetch(`https://api.brevo.com/v3/smtp/blockedContacts/${encodeURIComponent(email.trim().toLowerCase())}`, {
    method: "DELETE",
    headers: { "api-key": process.env.BREVO_API_KEY ?? "", Accept: "application/json" },
  });
  return res.ok || res.status === 404;
}

// Un email accepté par Brevo peut encore être refusé par la boîte du client.
// Regarde ce qu'il est devenu depuis `since` (Brevo a 1 à 2 minutes de retard).
export async function brevoDelivery(email: string, tag: string, since: Date): Promise<"delivered" | "failed" | "pending"> {
  const q = new URLSearchParams({ email: email.trim().toLowerCase(), tags: tag, days: "3", limit: "100" });
  const res = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?${q}`, {
    headers: { "api-key": process.env.BREVO_API_KEY ?? "", Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Brevo events ${res.status}`);
  const events = ((await res.json()) as { events?: { event: string; date: string }[] }).events ?? [];
  const recent = events.filter((e) => new Date(e.date).getTime() >= since.getTime() - 60_000).map((e) => e.event);
  if (recent.some((e) => /^(delivered|opened|loadedByProxy|clicks)$/.test(e))) return "delivered";
  return recent.some((e) => /bounce|blocked|invalid|error/i.test(e)) ? "failed" : "pending";
}

export async function sendBuiltEmail(
  to: { email: string; name?: string },
  built: BuiltEmail,
  options: SendOptions = {},
): Promise<SendResult> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return { ok: false, error: "BREVO_API_KEY manquante" };
  if (options.checkBlocked || options.mustArrive) {
    const block = await brevoBlock(to.email);
    const lifted = Boolean(block && options.mustArrive && !block.bounced && (await brevoUnblock(to.email)));
    if (block && !lifted) {
      const since = block.since ? ` depuis le ${block.since.split("-").reverse().join("/")}` : "";
      return { ok: false, error: `Brevo bloque ${to.email} (${block.reason}${since}) : l'email n'arriverait pas. Envoie-le par WhatsApp, ou retire l'adresse des contacts bloqués dans Brevo.` };
    }
  }

  const res = await fetch(BREVO_SMTP, {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Jeremy Pitault", email: "contact@jeremypitault.com" },
      replyTo: { name: "Jeremy Pitault", email: "contact@jeremypitault.com" },
      to: [to],
      subject: built.subject,
      htmlContent: built.html,
      tags: [built.tag],
      ...(options.attachments?.length ? { attachment: options.attachments } : {}),
      ...(options.bcc?.length ? { bcc: options.bcc } : {}),
    }),
  });
  const body = await res.text();
  console.log(`Brevo ${built.tag} to ${to.email}: ${res.status} ${body}`);
  if (!res.ok) return { ok: false, error: body };
  let messageId: string | undefined;
  try {
    messageId = (JSON.parse(body) as { messageId?: string }).messageId;
  } catch {
    // Réponse non JSON : on garde juste le succès.
  }
  return { ok: true, messageId };
}
