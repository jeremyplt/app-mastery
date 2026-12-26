"use client";

import { enoughPaidForSkool } from "@/lib/skool-seuil";
import { useEffect, useMemo, useState } from "react";
import AdminNav from "@/components/admin/AdminNav";
import { BILLING_FIELDS, type Billing } from "@/lib/docuseal";

type ContractStatus = "none" | "sent" | "delivered" | "completed" | "declined" | "voided";

type Payment = {
  id: string;
  position: number;
  amount: number;
  due_date: string;
  paid: boolean;
  paid_at: string | null;
  reminders_sent: Record<string, string>;
};

type Sale = {
  id: string;
  created_at: string;
  email: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  offer: string;
  total_amount: number;
  currency: string;
  installments: number;
  start_date: string | null;
  closer_email: string | null;
  commission_rate: number;
  commission_amount: number | null;
  commission_cancelled_at: string | null;
  reminder_offsets: number[];
  notes: string | null;
  contract_status: ContractStatus;
  contract_sent_at: string | null;
  contract_signed_at: string | null;
  skool_invited_at: string | null;
  skool_auto: boolean;
  contract_reminders: Record<string, string>;
  contract_schedule: { amount: number; due_date: string }[] | null;
  meta_purchase_sent_at: string | null;
  origin: string | null;
  utm: Record<string, string>;
  archived: boolean;
  billing: Billing;
  sale_payments: Payment[];
};

const ORIGIN_LABELS: Record<string, string> = {
  vsl: "Conférence (VSL)",
  "plan-action": "Plan d'action",
  guide: "Lead magnet",
  candidature: "Candidature",
};

function originLabel(origin: string | null) {
  return origin ? (ORIGIN_LABELS[origin] ?? origin) : "Origine inconnue";
}

// L'échéancier de la vente n'est plus celui écrit dans le dernier contrat
// envoyé (montant, date ou nombre d'échéances changé depuis).
function scheduleChanged(sale: Sale): boolean {
  const sent = sale.contract_schedule;
  if (!sent) return false;
  if (sent.length !== sale.sale_payments.length) return true;
  return sale.sale_payments.some(
    (p, i) => Math.round(Number(p.amount) * 100) !== Math.round(Number(sent[i].amount) * 100) || p.due_date !== sent[i].due_date,
  );
}

type Bank = { holder: string; address: string; iban: string; bic: string; intermediaryBic: string; bank: string };

// Rappels proposés, en jours avant l'échéance (négatif = après, en retard).
const REMINDER_CHOICES: [number, string][] = [
  [7, "J-7"],
  [3, "J-3"],
  [1, "J-1"],
  [0, "Jour J"],
  [-3, "J+3 retard"],
  [-7, "J+7 dernier rappel"],
];
const DEFAULT_OFFSETS = [3, 1, 0, -3, -7];

function offsetLabel(o: number) {
  return o === 0 ? "jour J" : o > 0 ? `J-${o}` : `J+${-o}`;
}
const DEFAULT_OFFER = "Pack Incubateur App Mastery";

const CONTRACT_LABELS: Record<ContractStatus, { label: string; tone: Tone }> = {
  none: { label: "Pas envoyé", tone: "gray" },
  sent: { label: "Envoyé", tone: "blue" },
  delivered: { label: "Ouvert par le client", tone: "blue" },
  completed: { label: "Signé", tone: "green" },
  declined: { label: "Refusé", tone: "red" },
  voided: { label: "Annulé", tone: "red" },
};

type Tone = "red" | "orange" | "green" | "blue" | "gray";

const TONE_CLASSES: Record<Tone, string> = {
  red: "bg-[color-mix(in_srgb,var(--red)_14%,transparent)] text-[var(--red)]",
  orange: "bg-[color-mix(in_srgb,var(--orange)_16%,transparent)] text-[var(--orange)]",
  green: "bg-[color-mix(in_srgb,var(--green)_15%,transparent)] text-[var(--green)]",
  blue: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent2)]",
  gray: "bg-[var(--field)] text-[var(--fg2)]",
};

function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

function Toggle({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`rounded-md px-2.5 py-1 text-xs font-bold ring-1 transition-colors disabled:opacity-50 ${
        on
          ? "bg-[color-mix(in_srgb,var(--green)_18%,transparent)] text-[var(--green)] ring-[color-mix(in_srgb,var(--green)_45%,transparent)]"
          : "bg-transparent text-[var(--fg2)] ring-[var(--sep)] hover:text-[var(--fg)] hover:ring-[var(--field-brd)]"
      }`}
    >
      {on ? `✓ ${label}` : label}
    </button>
  );
}

function money(amount: number, currency = "EUR") {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

function shortDate(iso: string) {
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
}

// "2026-10-31" + 1 mois -> "2026-11-30" (fin de mois respectée)
function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

// Échéancier proposé, un paiement par mois à partir de la date du 1er (les
// montants restent modifiables à la main) :
// - parts égales quand elles tombent rond (3 000 € en 3 fois : 3 x 1 000) ;
// - sinon un 1er paiement arrondi aux 500 € du dessus, puis le reste en parts
//   égales (4 000 € en 3 fois : 1 500 + 1 250 + 1 250), pour un contrat et des
//   virements sans centimes ;
// - en dernier recours, parts égales au centime, le reste sur le 1er.
function buildSchedule(total: number, count: number, first: string): { amount: string; due_date: string }[] {
  if (!(total > 0) || count < 1) return [];
  const cents = Math.round(total * 100);
  const out = (amounts: number[]) => amounts.map((c, i) => ({ amount: String(c / 100), due_date: addMonths(first, i) }));
  if (cents % (count * 5000) === 0) return out(Array(count).fill(cents / count));
  if (count > 1 && cents % 100 === 0) {
    const firstCents = Math.ceil(cents / count / 50000) * 50000;
    const rest = cents - firstCents;
    if (rest > 0 && rest % ((count - 1) * 100) === 0) return out([firstCents, ...Array(count - 1).fill(rest / (count - 1))]);
  }
  const base = Math.floor(cents / count);
  return out(Array.from({ length: count }, (_, i) => (i === 0 ? base + (cents - base * count) : base)));
}

function paymentState(p: Payment): { label: string; tone: Tone } {
  if (p.paid) return { label: "Payé", tone: "green" };
  const t = today();
  if (p.due_date < t) return { label: "En retard", tone: "red" };
  if (p.due_date === t) return { label: "Aujourd'hui", tone: "orange" };
  return { label: "À venir", tone: "gray" };
}

// Commission du closer : taux x montant HT, avec toujours la TVA
// luxembourgeoise (HT = TTC / 1,17). Même calcul que src/lib/commissions.ts.
const DEFAULT_TOTAL = "3000";
const DEFAULT_COMMISSION_RATE = 20;
function commissionFor(ttc: number, rate: number) {
  return Math.round((Math.round((ttc / 1.17) * 100) / 100) * rate) / 100;
}

type Closer = { email: string; name: string | null };

// Valeurs par défaut d'une nouvelle vente : 3 000 €, 1er paiement et début de
// l'accompagnement aujourd'hui.
function newForm() {
  return { ...EMPTY_FORM, total: DEFAULT_TOTAL, first_due: today(), start_date: today() };
}

const EMPTY_FORM = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  offer: DEFAULT_OFFER,
  total: "",
  count: 3,
  first_due: "",
  start_date: "",
  notes: "",
  closer: "",
  commissionRate: String(DEFAULT_COMMISSION_RATE),
  offsets: DEFAULT_OFFSETS,
  sendContract: true,
  skoolAuto: true,
};

export default function VentesPage() {
  const [authorized, setAuthorized] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [sales, setSales] = useState<Sale[]>([]);
  const [bank, setBank] = useState<Bank>({ holder: "", address: "", iban: "", bic: "", intermediaryBic: "", bank: "" });
  const [contracts, setContracts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [closers, setClosers] = useState<Closer[]>([]);
  const [me, setMe] = useState<{ email: string | null; role: string | null }>({ email: null, role: null });
  const [schedule, setSchedule] = useState<{ amount: string; due_date: string }[]>([]);
  const [saving, setSaving] = useState(false);
  // Échéance à ajouter sur une vente déjà enregistrée (par vente).
  const [adding, setAdding] = useState<Record<string, { amount: string; due_date: string }>>({});

  const [bankOpen, setBankOpen] = useState(false);
  const [bankDraft, setBankDraft] = useState<Bank>(bank);

  useEffect(() => {
    fetch("/api/admin/check")
      .then((r) => r.json())
      .then((d) => {
        if (d.admin) {
          setAuthorized(true);
          setIsOwner(d.role === "owner");
        } else window.location.href = "/membres";
      })
      .catch(() => {
        window.location.href = "/membres";
      });
  }, []);

  useEffect(() => {
    if (!authorized) return;
    load();
    // Arrivée depuis le CRM : /admin/ventes?email=...&prenom=...&tel=...
    const q = new URLSearchParams(window.location.search);
    if (q.get("email")) {
      setForm({
        ...newForm(),
        email: q.get("email") ?? "",
        first_name: q.get("prenom") ?? "",
        phone: q.get("tel") ?? "",
      });
      setFormOpen(true);
    }
  }, [authorized]);

  // Échéancier recalculé quand le montant ou le nombre de paiements change.
  useEffect(() => {
    setSchedule(buildSchedule(Number(form.total.replace(",", ".")), form.count, form.first_due || today()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.total, form.count]);
  // La date du 1er paiement ne fait que décaler les dates : les montants
  // modifiés à la main par le closer sont gardés.
  useEffect(() => {
    setSchedule((s) => s.map((p, i) => ({ ...p, due_date: addMonths(form.first_due || today(), i) })));
  }, [form.first_due]);

  async function load() {
    try {
      const d = await fetch("/api/admin/ventes").then((r) => r.json());
      if (d.error) throw new Error(d.error);
      setSales(d.sales);
      setBank(d.bank);
      setContracts(d.contracts);
      setClosers(d.closers ?? []);
      if (d.me) setMe(d.me);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger les ventes");
    }
    setLoading(false);
  }

  function replaceSale(sale: Sale) {
    setSales((list) => list.map((s) => (s.id === sale.id ? sale : s)));
  }

  async function call(key: string, url: string, init: RequestInit, success?: string) {
    setBusy(key);
    setFlash(null);
    try {
      const d = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } }).then((r) => r.json());
      if (d.error) throw new Error(d.error);
      if (d.sale) replaceSale(d.sale);
      if (d.skoolError) setFlash(`Invitation Skool impossible : ${d.skoolError}`);
      else if (success) setFlash(success);
      return d;
    } catch (e) {
      setFlash(`Erreur : ${e instanceof Error ? e.message : "inconnue"}`);
      return null;
    } finally {
      setBusy(null);
    }
  }

  const patchSale = (id: string, fields: Record<string, unknown>, success?: string) =>
    call(`sale-${id}`, "/api/admin/ventes", { method: "PATCH", body: JSON.stringify({ id, ...fields }) }, success);

  const patchPayment = (p: Payment, fields: Record<string, unknown>) =>
    call(`pay-${p.id}`, "/api/admin/ventes", { method: "PATCH", body: JSON.stringify({ payment_id: p.id, ...fields }) });

  // Formulaire vierge, échéancier recalculé (sans garder les montants
  // modifiés à la main pour la vente précédente).
  function resetForm() {
    const f = newForm();
    setForm(f);
    setSchedule(buildSchedule(Number(f.total), f.count, f.first_due));
  }

  async function addPayment(sale: Sale) {
    const a = adding[sale.id];
    const amount = Number((a?.amount ?? "").replace(",", "."));
    if (!(amount > 0) || !a?.due_date) {
      setFlash("Erreur : indique le montant et la date de la nouvelle échéance");
      return;
    }
    const d = await call(`add-${sale.id}`, "/api/admin/ventes", { method: "PATCH", body: JSON.stringify({ add_payment_sale_id: sale.id, amount, due_date: a.due_date }) });
    if (d) setAdding((x) => ({ ...x, [sale.id]: { amount: "", due_date: "" } }));
  }

  async function deletePayment(sale: Sale, p: Payment) {
    if (!confirm(`Supprimer l'échéance ${p.position}/${sale.installments} (${money(p.amount, sale.currency)}) ?`)) return;
    await call(`pay-${p.id}`, "/api/admin/ventes", { method: "PATCH", body: JSON.stringify({ delete_payment_id: p.id }) });
  }

  async function sendContractFor(sale: Sale) {
    if (sale.contract_status !== "none" && !confirm(`Renvoyer un nouveau contrat à ${sale.email} ?`)) return;
    await call(`contract-${sale.id}`, "/api/admin/ventes/contrat", { method: "POST", body: JSON.stringify({ id: sale.id }) }, `Contrat envoyé à ${sale.email}`);
  }

  async function inviteSkool(sale: Sale) {
    if (!confirm(`Envoyer l'invitation Skool à ${sale.email} maintenant ?`)) return;
    const d = await call(`skool-${sale.id}`, "/api/admin/ventes/skool", { method: "POST", body: JSON.stringify({ id: sale.id }) }, `Invitation Skool envoyée à ${sale.email}`);
    if (d?.mail === "sent") setFlash(`Invitation Skool et mail d'accès à l'espace envoyés à ${sale.email}`);
    if (d?.mail === "failed") setFlash(`Invitation Skool envoyée, mais pas le mail d'accès à l'espace : ${d.mailError ?? "erreur inconnue"}`);
  }

  async function deleteSale(sale: Sale) {
    if (!confirm(`Supprimer la vente de ${sale.first_name} (${sale.email}) ? Les rappels s'arrêtent.`)) return;
    const d = await call(`sale-${sale.id}`, `/api/admin/ventes?id=${sale.id}`, { method: "DELETE" });
    if (d) setSales((list) => list.filter((s) => s.id !== sale.id));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const willSend = form.sendContract && contracts;
    if (contracts && !willSend && !confirm("Aucun contrat ne partira avec cette vente. Enregistrer quand même ?")) return;
    setSaving(true);
    setFlash(null);
    try {
      const res = await fetch("/api/admin/ventes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email,
          phone: form.phone,
          offer: form.offer,
          start_date: form.start_date || null,
          notes: form.notes,
          closer_email: form.closer || null,
          commission_rate: Number(form.commissionRate.replace(",", ".")),
          reminder_offsets: form.offsets,
          skool_auto: form.skoolAuto,
          payments: schedule.map((p) => ({ amount: Number(p.amount.replace(",", ".")), due_date: p.due_date })),
        }),
      }).then((r) => r.json());
      if (res.error) throw new Error(res.error);
      setSales((list) => [res.sale, ...list]);
      resetForm();
      setFormOpen(false);
      setFlash(`Vente de ${res.sale.first_name} enregistrée.`);
      if (form.sendContract && contracts) {
        await call(`contract-${res.sale.id}`, "/api/admin/ventes/contrat", { method: "POST", body: JSON.stringify({ id: res.sale.id }) }, `Vente enregistrée et contrat envoyé à ${res.sale.email}.`);
      }
    } catch (err) {
      setFlash(`Erreur : ${err instanceof Error ? err.message : "inconnue"}`);
    }
    setSaving(false);
  }

  async function saveBank() {
    const d = await call("bank", "/api/admin/ventes/banque", { method: "PUT", body: JSON.stringify(bankDraft) }, "Coordonnées bancaires enregistrées.");
    if (d?.bank) {
      setBank(d.bank);
      setBankOpen(false);
    }
  }

  const visible = useMemo(() => sales.filter((s) => s.archived === showArchived), [sales, showArchived]);

  const totals = useMemo(() => {
    const t = today();
    let cashed = 0;
    let upcoming = 0;
    let late = 0;
    for (const s of sales) {
      if (s.archived) continue;
      for (const p of s.sale_payments) {
        if (p.paid) cashed += p.amount;
        else if (p.due_date < t) late += p.amount;
        else upcoming += p.amount;
      }
    }
    return { cashed, upcoming, late };
  }, [sales]);

  // Montant vendu par origine (ventes non archivées), du plus gros au plus petit.
  const byOrigin = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sales) {
      if (s.archived) continue;
      const k = originLabel(s.origin);
      m.set(k, (m.get(k) ?? 0) + s.total_amount);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [sales]);

  if (!authorized) return null;

  const scheduleTotal = schedule.reduce((s, p) => s + (Number(p.amount.replace(",", ".")) || 0), 0);
  const bankMissing = !bank.holder || !bank.iban;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] antialiased">
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <AdminNav current="ventes" isOwner={isOwner} />

        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight">Ventes</h1>
            <p className="mt-1 text-[14px] font-medium text-[var(--fg2)]">
              Déclare une vente, envoie le contrat. L&apos;invitation Skool part toute seule quand le contrat est signé et 1 000 € encaissés. Les rappels de paiement partent tout seuls.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isOwner && (
              <button
                onClick={() => {
                  setBankDraft(bank);
                  setBankOpen((o) => !o);
                }}
                className="mac-btn mac-btn-def mac-btn-sm"
              >
                Coordonnées bancaires
              </button>
            )}
            <button
              onClick={() => {
                if (!formOpen) resetForm();
                setFormOpen((o) => !o);
              }}
              className="mac-btn mac-btn-primary mac-btn-sm"
            >
              + Déclarer une vente
            </button>
          </div>
        </header>

        {flash && <p className="mt-3 text-sm font-semibold text-[var(--accent2)]">{flash}</p>}
        {error && <p className="mt-3 text-sm font-semibold text-[var(--red)]">{error}</p>}

        {!loading && !contracts && (
          <p className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--orange)_14%,transparent)] px-4 py-3 text-sm font-semibold text-[var(--orange)]">
            DocuSeal n&apos;est pas encore branché : envoie le contrat à la main puis coche « Contrat signé ».
          </p>
        )}
        {!loading && bankMissing && (
          <p className="mt-3 rounded-xl bg-[color-mix(in_srgb,var(--red)_12%,transparent)] px-4 py-3 text-sm font-semibold text-[var(--red)]">
            Coordonnées bancaires manquantes : aucun rappel de paiement ne partira tant que l&apos;IBAN n&apos;est pas renseigné.
          </p>
        )}

        {bankOpen && (
          <div className="mac-group mt-5 p-4">
            <p className="text-sm font-semibold text-[var(--fg)]">Ces informations apparaissent dans chaque rappel de paiement.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input className="mac-field" placeholder="Titulaire du compte" value={bankDraft.holder} onChange={(e) => setBankDraft({ ...bankDraft, holder: e.target.value })} />
              <input className="mac-field" placeholder="Banque (facultatif)" value={bankDraft.bank} onChange={(e) => setBankDraft({ ...bankDraft, bank: e.target.value })} />
              <input className="mac-field font-mono" placeholder="IBAN" value={bankDraft.iban} onChange={(e) => setBankDraft({ ...bankDraft, iban: e.target.value })} />
              <input className="mac-field font-mono" placeholder="BIC" value={bankDraft.bic} onChange={(e) => setBankDraft({ ...bankDraft, bic: e.target.value })} />
              <input className="mac-field" placeholder="Adresse du bénéficiaire (facultatif)" value={bankDraft.address} onChange={(e) => setBankDraft({ ...bankDraft, address: e.target.value })} />
              <input className="mac-field font-mono" placeholder="BIC intermédiaire, hors EEE (facultatif)" value={bankDraft.intermediaryBic} onChange={(e) => setBankDraft({ ...bankDraft, intermediaryBic: e.target.value })} />
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={saveBank} disabled={busy === "bank"} className="mac-btn mac-btn-primary mac-btn-sm disabled:opacity-50">
                Enregistrer
              </button>
              <button onClick={() => setBankOpen(false)} className="mac-btn mac-btn-def mac-btn-sm">
                Annuler
              </button>
            </div>
          </div>
        )}

        {formOpen && (
          <form onSubmit={submit} className="mac-group mt-5 p-4 sm:p-5">
            <h2 className="text-lg font-bold">Nouvelle vente</h2>

            <p className="mac-grouplabel mt-4">Client</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="mac-field" required placeholder="Prénom" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
              <input className="mac-field" placeholder="Nom" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
              <input className="mac-field" required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <input className="mac-field" required placeholder="Téléphone (obligatoire dans le contrat)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>

            <p className="mt-3 text-sm font-semibold text-[var(--fg2)]">
              Adresse, particulier ou société : le client remplit lui-même ses infos de facturation dans le contrat.
            </p>

            <p className="mac-grouplabel mt-5">Paiement</p>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="sm:col-span-1">
                <span className="mb-1 block text-xs font-bold text-[var(--fg2)]">Montant total (€)</span>
                <input className="mac-field" required inputMode="decimal" placeholder="3000" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} />
              </label>
              <label>
                <span className="mb-1 block text-xs font-bold text-[var(--fg2)]">Nombre de paiements</span>
                <select className="mac-field" value={form.count} onChange={(e) => setForm({ ...form, count: Number(e.target.value) })}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "1 fois" : `${n} fois`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="mb-1 block text-xs font-bold text-[var(--fg2)]">1er paiement le</span>
                <input className="mac-field" type="date" required value={form.first_due} onChange={(e) => setForm({ ...form, first_due: e.target.value })} />
              </label>
              <label>
                <span className="mb-1 block text-xs font-bold text-[var(--fg2)]">Début de l&apos;accompagnement</span>
                <input className="mac-field" type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </label>
            </div>

            {schedule.length > 0 && (
              <div className="mt-4 overflow-hidden rounded-xl border border-[var(--sep)]">
                {schedule.map((p, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-3 border-b border-[var(--sep)] px-3 py-2 last:border-b-0">
                    <span className="w-24 text-sm font-bold">Paiement {i + 1}</span>
                    <input
                      className="mac-field !w-36 !py-2"
                      inputMode="decimal"
                      value={p.amount}
                      aria-label={`Montant du paiement ${i + 1}`}
                      onChange={(e) => setSchedule((s) => s.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
                    />
                    <input
                      className="mac-field !w-44 !py-2"
                      type="date"
                      value={p.due_date}
                      aria-label={`Date du paiement ${i + 1}`}
                      onChange={(e) => setSchedule((s) => s.map((x, j) => (j === i ? { ...x, due_date: e.target.value } : x)))}
                    />
                    {i === 0 && <span className="text-sm font-semibold text-[var(--fg2)]">Cochée toute seule à la réception du virement</span>}
                  </div>
                ))}
                <div className="bg-[var(--field)] px-3 py-2 text-sm font-bold">
                  Total : {money(scheduleTotal)}
                  <span className="ml-2 font-semibold text-[var(--fg2)]">Montants et dates modifiables : le contrat reprend exactement cet échéancier.</span>
                  {Math.round(scheduleTotal * 100) !== Math.round((Number(form.total.replace(",", ".")) || 0) * 100) && (
                    <span className="mt-1 block text-[var(--orange)]">
                      Différent du montant total saisi ({money(Number(form.total.replace(",", ".")) || 0)}) : la vente et le contrat retiendront {money(scheduleTotal)}.
                    </span>
                  )}
                </div>
              </div>
            )}

            <p className="mac-grouplabel mt-5">Rappels de paiement par email (avec l&apos;IBAN)</p>
            <div className="flex flex-wrap gap-2">
              {REMINDER_CHOICES.map(([o, label]) => (
                <Toggle
                  key={o}
                  on={form.offsets.includes(o)}
                  label={label}
                  onChange={(v) => setForm({ ...form, offsets: v ? [...form.offsets, o] : form.offsets.filter((x) => x !== o) })}
                />
              ))}
            </div>

            <p className="mac-grouplabel mt-5">Vendu par</p>
            {me.role === "closer" || me.role === "coach" ? (
              <p className="text-sm font-semibold text-[var(--fg)]">
                Toi ({me.email}) · {money(scheduleTotal)} TTC − TVA luxembourgeoise 17 % = {money(Math.round((scheduleTotal / 1.17) * 100) / 100)} HT × {DEFAULT_COMMISSION_RATE} %, soit{" "}
                <b className="text-[var(--accent2)]">{money(commissionFor(scheduleTotal, DEFAULT_COMMISSION_RATE))}</b>
              </p>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <select className="mac-field !w-auto min-w-[240px]" value={form.closer} onChange={(e) => setForm({ ...form, closer: e.target.value })} aria-label="Vendu par">
                  <option value="">Jeremy (pas de commission)</option>
                  {closers.map((c) => (
                    <option key={c.email} value={c.email}>
                      {c.name ? `${c.name} (${c.email})` : c.email}
                    </option>
                  ))}
                </select>
                {form.closer && (
                  <>
                    <label>
                      <span className="mb-1 block text-xs font-bold text-[var(--fg2)]">Commission (% du HT)</span>
                      <input
                        className="mac-field !w-28"
                        inputMode="decimal"
                        value={form.commissionRate}
                        onChange={(e) => setForm({ ...form, commissionRate: e.target.value })}
                      />
                    </label>
                    <p className="pb-3 text-sm font-semibold text-[var(--fg)]">
                      {money(scheduleTotal)} TTC − TVA luxembourgeoise 17 % (÷ 1,17) = {money(Math.round((scheduleTotal / 1.17) * 100) / 100)} HT ×{" "}
                      {Number(form.commissionRate.replace(",", ".")) || 0} % ={" "}
                      <b className="text-[var(--accent2)]">{money(commissionFor(scheduleTotal, Number(form.commissionRate.replace(",", ".")) || 0))}</b> de commission
                      <span className="block text-[12.5px] font-medium text-[var(--fg2)]">Si le client est facturé hors taxe (hors UE), elle sera recalculée sur le total à la signature du contrat.</span>
                    </p>
                  </>
                )}
                {closers.length === 0 && (
                  <p className="pb-3 text-sm font-semibold text-[var(--fg2)]">Ajoute un closer depuis la page Équipe pour lui attribuer des ventes.</p>
                )}
              </div>
            )}

            <p className="mac-grouplabel mt-5">Notes</p>
            <textarea className="mac-field" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Offre négociée, contexte..." />

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={saving || schedule.length === 0} className="mac-btn mac-btn-primary mac-btn-sm disabled:opacity-50">
                {saving ? "Enregistrement..." : form.sendContract && contracts ? "Enregistrer et envoyer le contrat" : "Enregistrer la vente"}
              </button>
              {contracts && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={form.sendContract} onChange={(e) => setForm({ ...form, sendContract: e.target.checked })} />
                  Envoyer le contrat tout de suite
                </label>
              )}
              <label className="flex items-center gap-2 text-sm font-semibold" title="Décoche pour un acompte de réservation : tu inviteras à la main depuis la fiche élève.">
                <input type="checkbox" checked={form.skoolAuto} onChange={(e) => setForm({ ...form, skoolAuto: e.target.checked })} />
                Inviter sur Skool à 1 000 € encaissés
              </label>
              <button type="button" onClick={() => setFormOpen(false)} className="mac-btn mac-btn-def mac-btn-sm">
                Annuler
              </button>
            </div>
          </form>
        )}

        {/* Chiffres */}
        <div className="mt-6 grid grid-cols-3 gap-3">
          {[
            ["Encaissé", totals.cashed, "text-[var(--green)]"],
            ["À venir", totals.upcoming, "text-[var(--fg)]"],
            ["En retard", totals.late, totals.late > 0 ? "text-[var(--red)]" : "text-[var(--fg)]"],
          ].map(([label, value, cls]) => (
            <div key={label as string} className="mac-group min-w-0 px-3 py-3 sm:px-4">
              <p className="text-xs font-bold text-[var(--fg2)]">{label as string}</p>
              <p className={`mt-1 whitespace-nowrap text-lg font-bold tracking-tight sm:text-2xl ${cls}`}>{money(value as number)}</p>
            </div>
          ))}
        </div>

        {byOrigin.length > 0 && (
          <p className="mt-3 text-sm font-semibold text-[var(--fg2)]">
            Vendu par origine :{" "}
            {byOrigin.map(([k, v], i) => (
              <span key={k}>
                {i > 0 && " · "}
                <span className="font-bold text-[var(--fg)]">{k}</span> {money(v)}
              </span>
            ))}
          </p>
        )}

        <div className="mt-6 flex items-center gap-2">
          <div className="mac-seg">
            <button className={!showArchived ? "on" : ""} onClick={() => setShowArchived(false)}>
              En cours ({sales.filter((s) => !s.archived).length})
            </button>
            <button className={showArchived ? "on" : ""} onClick={() => setShowArchived(true)}>
              Archivées ({sales.filter((s) => s.archived).length})
            </button>
          </div>
        </div>

        {loading && <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">Chargement...</p>}
        {!loading && visible.length === 0 && (
          <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">
            {showArchived ? "Aucune vente archivée." : "Aucune vente pour l'instant. Clique sur « Déclarer une vente »."}
          </p>
        )}

        <div className="mt-4 space-y-4">
          {visible.map((sale) => {
            const contract = CONTRACT_LABELS[sale.contract_status];
            const first = sale.sale_payments.find((p) => p.position === 1);
            const signed = sale.contract_status === "completed";
            const canSend = contracts;
            return (
              <div key={sale.id} className="mac-group">
                {/* Client */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sep)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-bold">
                      {sale.first_name} {sale.last_name}{" "}
                      <span className="ml-1 text-[var(--accent2)]">{money(sale.total_amount, sale.currency)}</span>
                      <span className="ml-2 text-sm font-semibold text-[var(--fg2)]">
                        en {sale.installments} fois · {sale.offer}
                      </span>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Chip tone="blue">{originLabel(sale.origin)}</Chip>
                      {sale.utm.campaign && <Chip tone="gray">{sale.utm.source ? `${sale.utm.source} · ` : ""}{sale.utm.campaign}</Chip>}
                      {sale.meta_purchase_sent_at && <Chip tone="green">Envoyé à Meta</Chip>}
                      {sale.closer_email && (
                        <Chip tone={sale.commission_cancelled_at ? "gray" : sale.sale_payments.every((p) => p.paid) ? "green" : "orange"}>
                          Closer : {closers.find((c) => c.email === sale.closer_email)?.name ?? sale.closer_email} ·{" "}
                          {money(sale.commission_amount ?? 0)}{" "}
                          {sale.commission_cancelled_at ? "commission annulée" : sale.sale_payments.every((p) => p.paid) ? "à payer" : "en attente des paiements"}
                        </Chip>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] font-medium text-[var(--fg2)]">
                      {sale.email}
                      {sale.phone ? ` · ${sale.phone}` : ""} · vendu le {shortDate(sale.created_at)}
                    </p>
                    {Object.keys(sale.billing ?? {}).length > 0 && (
                      <div className="mt-2 rounded-lg bg-[var(--field)] px-3 py-2 text-[13px]">
                        <p className="font-bold">🧾 Facturation (remplie dans le contrat)</p>
                        {BILLING_FIELDS.filter((f) => sale.billing[f]).map((f) => (
                          <p key={f} className="font-medium">
                            <span className="text-[var(--fg2)]">{f} :</span> <span className="select-all font-semibold">{sale.billing[f]}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => patchSale(sale.id, { archived: !sale.archived })}
                      className="rounded-md px-2 py-1 text-xs font-bold text-[var(--fg2)] hover:bg-[var(--field)] hover:text-[var(--fg)]"
                    >
                      {sale.archived ? "Désarchiver" : "Archiver"}
                    </button>
                    <button
                      onClick={() => deleteSale(sale)}
                      className="rounded-md px-2 py-1 text-xs font-bold text-[var(--fg2)] hover:bg-[color-mix(in_srgb,var(--red)_14%,transparent)] hover:text-[var(--red)]"
                    >
                      Suppr.
                    </button>
                  </div>
                </div>

                {/* Les 3 étapes */}
                <div className="grid gap-px bg-[var(--sep)] sm:grid-cols-3">
                  <div className="bg-[var(--group)] px-4 py-3">
                    <p className="text-xs font-bold text-[var(--fg2)]">1. Contrat</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <Chip tone={contract.tone}>{contract.label}</Chip>
                      {sale.contract_signed_at && <span className="text-xs font-semibold text-[var(--fg2)]">le {shortDate(sale.contract_signed_at)}</span>}
                      {!sale.contract_signed_at && Object.keys(sale.contract_reminders).length > 0 && (
                        <span className="text-xs font-semibold text-[var(--fg2)]">
                          Relancé : {Object.keys(sale.contract_reminders).map((k) => `J+${k}`).join(", ")}
                        </span>
                      )}
                    </div>
                    {scheduleChanged(sale) && (
                      <p className={`mt-1.5 text-xs font-bold ${signed ? "text-[var(--fg2)]" : "text-[var(--orange)]"}`}>
                        {signed
                          ? "Échéancier modifié depuis la signature : le contrat signé prévoit d'autres échéances."
                          : "Échéancier modifié depuis l'envoi : renvoie le contrat pour qu'il suive (l'ancien sera annulé)."}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {canSend && !signed && (
                        <button
                          onClick={() => sendContractFor(sale)}
                          disabled={busy === `contract-${sale.id}`}
                          className="mac-btn mac-btn-primary mac-btn-sm !px-3 !py-1.5 disabled:opacity-50"
                        >
                          {busy === `contract-${sale.id}`
                            ? "Envoi..."
                            : sale.contract_status === "none"
                              ? "Envoyer le contrat"
                              : scheduleChanged(sale)
                                ? "Renvoyer avec le nouvel échéancier"
                                : "Renvoyer"}
                        </button>
                      )}
                      <Toggle on={signed} label="Contrat signé" disabled={busy === `sale-${sale.id}`} onChange={(v) => patchSale(sale.id, { contract_signed: v })} />
                    </div>
                  </div>

                  <div className="bg-[var(--group)] px-4 py-3">
                    <p className="text-xs font-bold text-[var(--fg2)]">2. Preuve du 1er paiement</p>
                    {first && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Toggle on={first.paid} label={`Reçu (${money(first.amount, sale.currency)})`} disabled={busy === `pay-${first.id}`} onChange={(v) => patchPayment(first, { paid: v })} />
                        {first.paid_at && <span className="text-xs font-semibold text-[var(--fg2)]">le {shortDate(first.paid_at)}</span>}
                      </div>
                    )}
                  </div>

                  <div className="bg-[var(--group)] px-4 py-3">
                    <p className="text-xs font-bold text-[var(--fg2)]">3. Skool</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {sale.skool_invited_at ? (
                        <Chip tone="green">Invité le {shortDate(sale.skool_invited_at)}</Chip>
                      ) : (
                        <Chip tone="gray">{!signed ? "En attente du contrat" : sale.skool_auto === false ? "À inviter à la main" : enoughPaidForSkool(sale.sale_payments) ? "Envoi en cours" : "En attente de 1 000 € encaissés"}</Chip>
                      )}
                      <button
                        onClick={() => inviteSkool(sale)}
                        disabled={busy === `skool-${sale.id}`}
                        className="rounded-md px-2 py-1 text-xs font-bold text-[var(--accent2)] hover:bg-[var(--field)] disabled:opacity-50"
                      >
                        {sale.skool_invited_at ? "Renvoyer" : "Inviter maintenant"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Échéancier */}
                <div className="border-t border-[var(--sep)]">
                  {sale.sale_payments.map((p) => {
                    const state = paymentState(p);
                    const sent = Object.keys(p.reminders_sent)
                      .map(Number)
                      .sort((a, b) => b - a);
                    return (
                      <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--sep)] px-4 py-2.5 last:border-b-0">
                        <span className="w-24 text-sm font-bold">
                          {p.position}/{sale.installments}
                        </span>
                        {!signed && !p.paid ? (
                          <input
                            key={`${p.id}:${p.amount}`}
                            inputMode="decimal"
                            defaultValue={String(p.amount)}
                            aria-label={`Montant de l'échéance ${p.position}`}
                            onBlur={(e) => {
                              const v = Number(e.target.value.replace(",", "."));
                              if (v > 0 && Math.round(v * 100) !== Math.round(p.amount * 100)) patchPayment(p, { amount: v });
                              else e.target.value = String(p.amount);
                            }}
                            className="w-24 rounded-md border border-[var(--sep)] bg-[var(--field)] px-2 py-1 text-sm font-bold"
                          />
                        ) : (
                          <span className="w-24 text-sm font-bold">{money(p.amount, sale.currency)}</span>
                        )}
                        <input
                          type="date"
                          defaultValue={p.due_date}
                          aria-label={`Date de l'échéance ${p.position}`}
                          disabled={p.paid}
                          onBlur={(e) => e.target.value && e.target.value !== p.due_date && patchPayment(p, { due_date: e.target.value })}
                          className="rounded-md border border-[var(--sep)] bg-[var(--field)] px-2 py-1 text-sm font-semibold disabled:opacity-60"
                        />
                        <Chip tone={state.tone}>{state.label}</Chip>
                        {sent.length > 0 && (
                          <span className="text-xs font-semibold text-[var(--fg2)]">
                            Rappel envoyé : {sent.map(offsetLabel).join(", ")}
                          </span>
                        )}
                        <span className="flex-1" />
                        <a
                          href={`/api/admin/ventes/apercu?payment=${p.id}&offset=${sale.reminder_offsets[0] ?? 3}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-bold text-[var(--accent2)] hover:underline"
                        >
                          Voir le rappel
                        </a>
                        <a
                          href={`/api/admin/ventes/apercu?payment=${p.id}&offset=-7`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-bold text-[var(--red)] hover:underline"
                        >
                          Voir la relance
                        </a>
                        {!signed && !p.paid && sale.installments > 1 && (
                          <button
                            onClick={() => deletePayment(sale, p)}
                            disabled={busy === `pay-${p.id}`}
                            className="rounded-md px-2 py-1 text-xs font-bold text-[var(--fg2)] hover:bg-[color-mix(in_srgb,var(--red)_14%,transparent)] hover:text-[var(--red)] disabled:opacity-50"
                          >
                            Retirer
                          </button>
                        )}
                        <Toggle on={p.paid} label="Payé" disabled={busy === `pay-${p.id}`} onChange={(v) => patchPayment(p, { paid: v })} />
                      </div>
                    );
                  })}
                  {!signed && (
                    <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                      <span className="w-24 text-sm font-bold text-[var(--fg2)]">Ajouter</span>
                      <input
                        inputMode="decimal"
                        placeholder="Montant"
                        value={adding[sale.id]?.amount ?? ""}
                        aria-label="Montant de la nouvelle échéance"
                        onChange={(e) => setAdding((x) => ({ ...x, [sale.id]: { amount: e.target.value, due_date: x[sale.id]?.due_date ?? "" } }))}
                        className="w-24 rounded-md border border-[var(--sep)] bg-[var(--field)] px-2 py-1 text-sm font-semibold"
                      />
                      <input
                        type="date"
                        value={adding[sale.id]?.due_date ?? ""}
                        aria-label="Date de la nouvelle échéance"
                        onChange={(e) => setAdding((x) => ({ ...x, [sale.id]: { amount: x[sale.id]?.amount ?? "", due_date: e.target.value } }))}
                        className="rounded-md border border-[var(--sep)] bg-[var(--field)] px-2 py-1 text-sm font-semibold"
                      />
                      <button
                        onClick={() => addPayment(sale)}
                        disabled={busy === `add-${sale.id}`}
                        className="rounded-md px-2 py-1 text-xs font-bold text-[var(--accent2)] hover:bg-[var(--field)] disabled:opacity-50"
                      >
                        + Ajouter une échéance
                      </button>
                    </div>
                  )}
                </div>

                {/* Rappels + notes */}
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--sep)] bg-[var(--field)] px-4 py-2.5">
                  <span className="text-xs font-bold text-[var(--fg2)]">Rappels :</span>
                  {REMINDER_CHOICES.map(([o, label]) => (
                    <Toggle
                      key={o}
                      on={sale.reminder_offsets.includes(o)}
                      label={label}
                      disabled={busy === `sale-${sale.id}`}
                      onChange={(v) =>
                        patchSale(sale.id, {
                          reminder_offsets: v ? [...sale.reminder_offsets, o] : sale.reminder_offsets.filter((x) => x !== o),
                        })
                      }
                    />
                  ))}
                  {sale.notes && <span className="ml-2 text-sm font-medium text-[var(--fg)]">· {sale.notes}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
