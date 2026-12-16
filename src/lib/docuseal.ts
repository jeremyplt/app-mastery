// Envoi des contrats "Pack Incubateur App Mastery" via l'API DocuSeal.
//
// Le contrat est généré pour chaque vente (src/lib/contrat.ts) : prix,
// nombre d'échéances, montants et dates suivent exactement l'échéancier de la
// vente. Plus de modèle figé par prix : n'importe quel montant ou échéancier
// part tout seul. Un seul signataire, le rôle "Client". Le site pré-remplit
// le nom, l'email, le téléphone et la date de début. Le client remplit
// lui-même ses infos de facturation (adresse, particulier ou société, infos
// société), que le site relit une fois le contrat signé.
// DocuSeal envoie lui-même l'email de signature au client.

import { contractHtml, type ContractPayment } from "@/lib/contrat";

const ROLE = "Client";

// Champs du contrat remplis par le client pour la facture, dans l'ordre du
// contrat. Les noms sont ceux des balises des modèles DocuSeal.
export const BILLING_FIELDS = [
  "Statut", // Particulier ou Société
  "Adresse postale",
  "Code postal",
  "Ville",
  "Pays",
  "Dénomination sociale",
  "Forme juridique",
  "Immatriculation",
  "Adresse du siège",
  "N° de TVA",
  "Qualité du signataire",
] as const;

export type Billing = Partial<Record<(typeof BILLING_FIELDS)[number], string>>;

export type ContractInput = {
  payments: ContractPayment[]; // échéancier de la vente, dans l'ordre
  email: string;
  fullName: string;
  phone: string;
  startDate?: string | null; // "2026-10-09"
  today: string; // jour d'envoi, heure de Paris
};

export function contractsConfigured(): boolean {
  return Boolean(process.env.DOCUSEAL_API_KEY);
}

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const key = process.env.DOCUSEAL_API_KEY;
  if (!key) throw new Error("DocuSeal n'est pas configuré (DOCUSEAL_API_KEY manquante)");
  const base = process.env.DOCUSEAL_API_URL || "https://api.docuseal.com";
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers: { "X-Auth-Token": key, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  if (!res.ok) {
    let message = text;
    try {
      message = JSON.parse(text).error || text;
    } catch {
      // texte brut
    }
    throw new Error(`DocuSeal ${init.method ?? "GET"} ${path} : ${message}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

function frDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

// Crée la demande de signature et l'envoie au client. Retourne l'identifiant
// de la soumission DocuSeal et le lien de signature (pour les relances).
export async function sendContract(input: ContractInput): Promise<{ id: string; link: string }> {
  const doc = contractHtml({
    fullName: input.fullName,
    payments: input.payments,
    startDate: input.startDate,
    today: input.today,
  });

  const values: Record<string, string> = {
    "Nom et prénom": input.fullName,
    Email: input.email,
    Téléphone: input.phone,
  };
  if (input.startDate) values["Date de début"] = frDate(input.startDate);

  // Réponse : la soumission créée, avec son signataire (slug du lien de signature).
  const submission = await api<{ id: number; submitters: { slug: string }[] }>("/submissions/html", {
    method: "POST",
    body: {
      name: `${doc.title} – ${input.fullName}`,
      documents: [{ name: doc.title, html: doc.html, size: "A4" }],
      send_email: true,
      message: {
        subject: "App Mastery : ton contrat à signer",
        body:
          "Salut {{submitter.name}},\n\nVoici ton contrat App Mastery. Tu peux le lire et le signer en ligne ici :\n\n{{submitter.link}}\n\nÀ très vite,\nJeremy",
      },
      submitters: [{ role: ROLE, email: input.email, name: input.fullName, values }],
    },
  });
  const app = (process.env.DOCUSEAL_API_URL || "https://api.docuseal.com").replace("://api.", "://");
  return { id: String(submission.id), link: `${app}/s/${submission.submitters[0].slug}` };
}

export type ContractStatus = "sent" | "delivered" | "completed" | "declined" | "voided";

type Submission = {
  status: "pending" | "completed" | "declined" | "expired";
  completed_at?: string | null;
  submitters: {
    status: "awaiting" | "sent" | "opened" | "completed" | "declined";
    values?: { field: string; value: unknown }[];
  }[];
};

// Infos de facturation saisies par le client (champs vides ignorés).
function billingFrom(s: Submission): Billing {
  const billing: Billing = {};
  for (const v of s.submitters[0]?.values ?? []) {
    const field = BILLING_FIELDS.find((f) => f === v.field);
    const value = typeof v.value === "string" ? v.value.trim() : "";
    if (field && value) billing[field] = value;
  }
  return billing;
}

export async function contractStatus(
  submissionId: string,
): Promise<{ status: ContractStatus; completedAt?: string; billing?: Billing }> {
  const s = await api<Submission>(`/submissions/${submissionId}`);
  if (s.status === "completed") return { status: "completed", completedAt: s.completed_at ?? undefined, billing: billingFrom(s) };
  if (s.status === "declined") return { status: "declined" };
  if (s.status === "expired") return { status: "voided" };
  return { status: s.submitters.some((x) => x.status === "opened") ? "delivered" : "sent" };
}

// Annule (archive) une demande de signature pas encore signée, pour qu'un
// ancien contrat ne puisse plus être signé par erreur.
export async function archiveContract(submissionId: string): Promise<void> {
  await api(`/submissions/${submissionId}`, { method: "DELETE" });
}

// Lien du PDF signé (temporaire côté DocuSeal, à redemander à chaque fois).
export async function signedDocumentUrl(submissionId: string): Promise<string | null> {
  const res = await api<{ documents?: { name: string; url: string }[] }>(`/submissions/${submissionId}/documents?merge=true`);
  return res.documents?.[0]?.url ?? null;
}
