"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import AdminNav from "@/components/admin/AdminNav";
import CallPrepPanel from "@/components/admin/CallPrep";
import DocumentsEleve from "@/components/admin/DocumentsEleve";
import EspaceEleve from "@/components/admin/EspaceEleve";
import {
  LINK_PRESETS,
  MILESTONES,
  SOCIAL_PRESETS,
  TONE_CLASSES,
  lastContactLabel,
  avatarColor,
  callLink,
  bilanDate,
  endDate,
  frDate,
  initials,
  isLate,
  lastReminder,
  money,
  paymentsOf,
  relative,
  socialHandle,
  statusOf,
  today,
  type SalePayment,
  type Student,
} from "../shared";
import { answerEntries } from "@/lib/questionnaire-questions";
import { BILLING_FIELDS } from "@/lib/docuseal";
import { proofDecision } from "@/lib/residence-rules";
import { lastExchange, silentDays } from "@/lib/student-silence";

// Fiche élève : informations, parcours, paiements et notes. Les infos se
// modifient dans un formulaire avec un bouton Enregistrer ; les étapes et les
// paiements s'enregistrent au clic.

type Info = { name: string; email: string; phone: string; app: string; start_date: string; payment_label: string };

function infoOf(s: Student): Info {
  return {
    name: s.name,
    email: s.email ?? "",
    phone: s.phone ?? "",
    app: s.app ?? "",
    start_date: s.start_date ?? "",
    payment_label: s.payment_label ?? "",
  };
}

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="mac-group p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// Date au format français (JJ/MM/AAAA), quelle que soit la langue du
// navigateur : le champ date natif suit la langue de Chrome (mois en premier).
// Renvoie la date ISO (AAAA-MM-JJ), ou "" tant qu'elle n'est pas complète et valide.
function toIso(fr: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fr);
  if (!m) return "";
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : "";
}

function toFr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function FrDateInput({ value, onChange, className }: { value: string; onChange: (iso: string) => void; className?: string }) {
  const [text, setText] = useState(toFr(value));
  useEffect(() => {
    if (toIso(text) !== value) setText(toFr(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  function type(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    const next = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join("/");
    setText(next);
    onChange(toIso(next));
  }
  return <input className={className} inputMode="numeric" placeholder="JJ/MM/AAAA" value={text} onChange={(e) => type(e.target.value)} />;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-bold text-[var(--fg2)]">{label}</span>
      {children}
    </label>
  );
}

export default function StudentPage() {
  const { id } = useParams<{ id: string }>();
  const [authorized, setAuthorized] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [student, setStudent] = useState<Student | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [notes, setNotes] = useState("");
  const [consignes, setConsignes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newPayment, setNewPayment] = useState<{ date: string; amount: string } | null>(null);
  const [editPayment, setEditPayment] = useState<{ index: number; date: string; amount: string } | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [newLink, setNewLink] = useState<{ label: string; url: string } | null>(null);
  const [newSocial, setNewSocial] = useState<{ label: string; url: string; note: string } | null>(null);
  const [sendingQuestionnaire, setSendingQuestionnaire] = useState(false);
  const [invitingSkool, setInvitingSkool] = useState(false);
  // Justificatif de domicile (particulier hors UE) : statut et lien de dépôt.
  type ProofRow = { id: string; studentId: string; createdAt: string; status: string; rejectReason: string | null };
  const [proof, setProof] = useState<{ link: string; requestedAt: string | null; proofs: ProofRow[] } | null>(null);
  const [proofBusy, setProofBusy] = useState(false);
  const [proofMsg, setProofMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/check")
      .then((r) => r.json())
      .then((d) => {
        // Élèves, paiements et conversations : propriétaire et coach.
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
    fetch(`/api/admin/eleves?id=${id}`)
      .then((r) => r.json())
      .catch(() => ({ error: "réseau" }))
      .then((d: { student?: Student; error?: string }) => {
        if (!d.student) {
          setError(d.error ?? "Élève introuvable");
          return;
        }
        setStudent(d.student);
        setInfo(infoOf(d.student));
        setNotes(d.student.notes ?? "");
        setConsignes(d.student.consignes_ia ?? "");
      });
  }, [authorized, id]);

  useEffect(() => {
    if (!authorized) return;
    fetch("/api/admin/factures/justificatifs", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { students?: { id: string; link: string; requestedAt: string | null }[]; proofs?: ProofRow[] }) => {
        const me = d.students?.find((x) => x.id === id);
        if (me) setProof({ link: me.link, requestedAt: me.requestedAt, proofs: (d.proofs ?? []).filter((p) => p.studentId === id) });
      })
      .catch(() => undefined);
  }, [authorized, id]);

  async function requestProof() {
    if (!proof) return;
    setProofBusy(true);
    setProofMsg(null);
    const d = await fetch("/api/admin/factures/justificatifs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: id }),
    })
      .then((r) => r.json())
      .catch(() => ({ error: "Connexion impossible, réessaie" }));
    setProofBusy(false);
    if (d.error) return setProofMsg({ ok: false, text: d.error });
    setProof({ ...proof, requestedAt: new Date().toISOString() });
    setProofMsg({ ok: true, text: "Demande envoyée par email." });
  }

  async function copyProofLink() {
    if (!proof) return;
    await navigator.clipboard.writeText(proof.link);
    setProofMsg({ ok: true, text: "Lien copié : colle-le dans WhatsApp." });
  }

  function flash(message: string) {
    setSaved(message);
    setTimeout(() => setSaved(null), 2500);
  }

  async function patch(fields: Partial<Student>, message?: string) {
    if (!student) return false;
    setStudent({ ...student, ...fields });
    const d = await fetch("/api/admin/eleves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: student.id, ...fields }),
    }).then((r) => r.json());
    if (d.error) {
      setError(d.error);
      return false;
    }
    if (message) flash(message);
    return true;
  }

  async function saveInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!info) return;
    setSaving(true);
    await patch({ ...info, start_date: info.start_date || null }, "Informations enregistrées");
    setSaving(false);
  }

  // Paiement coché ou décoché : sur la vente si l'élève en a une (ça peut
  // déclencher Skool comme sur la page Ventes), sinon sur l'élève.
  async function togglePayment(index: number) {
    if (!student) return;
    const p = paymentsOf(student)[index];
    if (p.saleId && student.sales) {
      setStudent({
        ...student,
        sales: { ...student.sales, sale_payments: student.sales.sale_payments.map((sp) => (sp.id === p.saleId ? { ...sp, paid: !p.paid } : sp)) },
      });
      const d = await fetch("/api/admin/ventes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: p.saleId, paid: !p.paid }),
      }).then((r) => r.json());
      if (d.error) setError(d.error);
      else if (d.skoolError) setError(`Invitation Skool impossible : ${d.skoolError}`);
      return;
    }
    patch({
      payments: student.payments.map((x, i) => (i === index ? { ...x, paid: !x.paid, paid_at: x.paid ? null : new Date().toISOString() } : x)),
    });
  }

  // Échéancier d'une vente : modifié côté serveur, qui renumérote les
  // échéances par date et remet à jour le total et la commission.
  // Affichage immédiat (optimiste) : la liste locale est mise à jour tout de
  // suite, puis remplacée par la réponse du serveur, ou remise en l'état si
  // le serveur refuse. Les erreurs s'affichent dans la carte Paiements.
  async function saleSchedule(body: Record<string, unknown>, message: string, optimistic: SalePayment[]) {
    if (!student?.sales) return false;
    const before = student;
    setPaymentError(null);
    setStudent({ ...student, sales: { ...student.sales, sale_payments: optimistic } });
    const d = await fetch("/api/admin/ventes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then((r) => r.json())
      .catch(() => ({ error: "Connexion impossible, réessaie" }));
    if (d.error) {
      setStudent(before);
      setPaymentError(d.error);
      return false;
    }
    if (d.sale) setStudent((cur) => (cur?.sales ? { ...cur, sales: { ...cur.sales, sale_payments: d.sale.sale_payments } } : cur));
    flash(message);
    return true;
  }

  // Même règle que le serveur, vérifiée avant l'envoi pour un message clair :
  // une échéance payée ne peut pas se retrouver après une échéance plus récente.
  function scheduleProblem(list: { due_date: string; paid: boolean; position: number }[]): string | null {
    const sorted = [...list].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.position - b.position);
    const lastPaid = sorted.map((p) => p.paid).lastIndexOf(true);
    const firstPaidAfterUnpaid = sorted.findIndex((p, i) => !p.paid && i < lastPaid);
    if (firstPaidAfterUnpaid === -1) return null;
    const paid = sorted[lastPaid];
    return `Cette date tombe avant une échéance déjà payée (${frDate(paid.due_date)}). Vérifie le jour, le mois et l'année.`;
  }

  function nextOptimistic(list: SalePayment[]): SalePayment[] {
    return [...list].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.position - b.position).map((p, i) => ({ ...p, position: i + 1 }));
  }

  async function addPayment() {
    if (!student || !newPayment) return;
    if (!newPayment.date) return setPaymentError("Date incomplète : écris-la au format JJ/MM/AAAA");
    const amount = Number(newPayment.amount.replace(",", ".")) || null;
    if (student.sales) {
      if (!amount) return setPaymentError("Indique le montant de l'échéance");
      const current = student.sales.sale_payments;
      const added = { ...current[0], id: `nouvelle-${Date.now()}`, position: current.length + 1, amount, due_date: newPayment.date, paid: false } as SalePayment;
      const problem = scheduleProblem([...current, added]);
      if (problem) return setPaymentError(problem);
      setNewPayment(null);
      await saleSchedule({ add_payment_sale_id: student.sales.id, due_date: added.due_date, amount }, "Échéance ajoutée", nextOptimistic([...current, added]));
      return;
    }
    const list = [...student.payments, { date: newPayment.date, amount, paid: false }].sort((a, b) => a.date.localeCompare(b.date));
    if (await patch({ payments: list }, "Paiement ajouté")) setNewPayment(null);
  }

  async function savePayment() {
    if (!student || !editPayment) return;
    if (!editPayment.date) return setPaymentError("Date incomplète : écris-la au format JJ/MM/AAAA");
    const amount = Number(editPayment.amount.replace(",", ".")) || null;
    const p = paymentsOf(student)[editPayment.index];
    if (p.saleId && student.sales) {
      if (!amount) return setPaymentError("Indique le montant de l'échéance");
      const changed = student.sales.sale_payments.map((sp) => (sp.id === p.saleId ? { ...sp, due_date: editPayment.date, amount } : sp));
      const problem = scheduleProblem(changed);
      if (problem) return setPaymentError(problem);
      setEditPayment(null);
      await saleSchedule({ payment_id: p.saleId, due_date: editPayment.date, amount }, "Échéance modifiée", nextOptimistic(changed));
      return;
    }
    const list = student.payments
      .map((x, i) => (i === editPayment.index ? { ...x, date: editPayment.date, amount } : x))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (await patch({ payments: list }, "Paiement modifié")) setEditPayment(null);
  }

  function removePayment(index: number) {
    if (!student || !confirm("Supprimer cette échéance ?")) return;
    const p = paymentsOf(student)[index];
    if (p.saleId && student.sales) {
      saleSchedule({ delete_payment_id: p.saleId }, "Échéance supprimée", nextOptimistic(student.sales.sale_payments.filter((sp) => sp.id !== p.saleId)));
      return;
    }
    patch({ payments: student.payments.filter((_, i) => i !== index) }, "Paiement supprimé");
  }

  // Dernier échange avec l'élève : noté au clic sur « Ouvrir WhatsApp » ou
  // avec le bouton « J'ai échangé aujourd'hui ».
  async function markContact() {
    if (!student) return;
    setStudent({ ...student, last_contact_at: new Date().toISOString() });
    await fetch("/api/admin/eleves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: student.id, last_contact_at: "now" }),
    });
    flash("Échange noté");
  }

  async function sendQuestionnaire() {
    if (!student) return;
    if (student.questionnaire_sent_at && !confirm(`Renvoyer le questionnaire à ${student.email} ?`)) return;
    setSendingQuestionnaire(true);
    setError(null);
    const d = await fetch("/api/admin/eleves/questionnaire", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: student.id }),
    }).then((r) => r.json());
    setSendingQuestionnaire(false);
    if (d.error) {
      setError(d.error);
      return flash("Questionnaire pas envoyé : la raison est en haut de la fiche");
    }
    setStudent({ ...student, questionnaire_sent_at: d.sent_at });
    flash("Questionnaire envoyé");
  }

  // Invitation Skool (et questionnaire s'il n'est pas encore parti).
  async function toggleSkoolAuto() {
    if (!student?.sales) return;
    const next = student.sales.skool_auto === false;
    const before = student;
    setStudent({ ...student, sales: { ...student.sales, skool_auto: next } });
    const d = await fetch("/api/admin/ventes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: student.sales.id, skool_auto: next }),
    })
      .then((r) => r.json())
      .catch(() => ({ error: "Connexion impossible, réessaie" }));
    if (d.error) {
      setStudent(before);
      setError(d.error);
      return;
    }
    flash(next ? "Invitation Skool automatique" : "Invitation Skool à la main");
  }

  async function inviteSkool() {
    if (!student) return;
    const already = student.skool_invited_at ?? student.sales?.skool_invited_at;
    if (already && !confirm(`Renvoyer l'invitation Skool à ${student.email} ?`)) return;
    setInvitingSkool(true);
    setError(null);
    const d = await fetch("/api/admin/eleves/skool", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: student.id }),
    }).then((r) => r.json());
    setInvitingSkool(false);
    if (d.error) return setError(`Invitation Skool impossible : ${d.error}`);
    setStudent({ ...student, skool_invited_at: d.skool_invited_at, questionnaire_sent_at: d.questionnaire_sent_at });
    if (d.questionnaireError) {
      setError(`Le mail d'accès (questionnaire et espace) n'est pas parti. ${d.questionnaireError}`);
      return flash("Skool envoyé, mais pas le mail d'accès : la raison est en haut de la fiche");
    }
    flash(!student.questionnaire_sent_at && d.questionnaire_sent_at ? "Invitation Skool et questionnaire envoyés" : "Invitation Skool envoyée");
  }

  function copy(text: string, message: string) {
    navigator.clipboard.writeText(text).then(() => flash(message));
  }

  async function addLink() {
    if (!student || !newLink) return;
    const url = /^https?:\/\//.test(newLink.url.trim()) ? newLink.url.trim() : `https://${newLink.url.trim()}`;
    if (await patch({ links: [...student.links, { label: newLink.label.trim() || "Lien", url }] }, "Lien ajouté")) setNewLink(null);
  }

  function removeLink(index: number) {
    if (!student || !confirm("Supprimer ce lien ?")) return;
    patch({ links: student.links.filter((_, i) => i !== index) }, "Lien supprimé");
  }

  async function addSocial() {
    if (!student || !newSocial) return;
    const raw = newSocial.url.trim();
    const url = !raw || /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
    const social = { label: newSocial.label.trim() || "Lien", url, ...(newSocial.note.trim() ? { note: newSocial.note.trim() } : {}) };
    if (await patch({ socials: [...student.socials, social] }, "Compte ajouté")) setNewSocial(null);
  }

  function removeSocial(index: number) {
    if (!student || !confirm("Supprimer ce compte ?")) return;
    patch({ socials: student.socials.filter((_, i) => i !== index) }, "Compte supprimé");
  }

  async function remove() {
    if (!student || !confirm(`Supprimer définitivement la fiche de ${student.name} ?`)) return;
    await fetch(`/api/admin/eleves?id=${student.id}`, { method: "DELETE" });
    window.location.href = "/admin/eleves";
  }

  if (!authorized) return null;

  const s = student;
  const payments = s ? paymentsOf(s) : [];
  const total = payments.reduce((n, p) => n + (p.amount ?? 0), 0);
  const cashed = payments.filter((p) => p.paid).reduce((n, p) => n + (p.amount ?? 0), 0);
  const status = s ? statusOf(s) : null;
  const doneSteps = s ? MILESTONES.filter(([k]) => s[k]).length : 0;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] antialiased">
      <div className="mx-auto max-w-5xl px-5 py-6 sm:py-8">
        <AdminNav current="eleves" isOwner={isOwner} />

        <Link href="/admin/eleves" className="text-[14px] font-bold text-[var(--accent2)] hover:underline">
          ‹ Tous les élèves
        </Link>

        {error && <p className="mt-4 text-sm font-semibold text-[var(--red)]">Erreur : {error}</p>}
        {!s && !error && <p className="mt-6 text-sm font-semibold text-[var(--fg2)]">Chargement...</p>}

        {s && info && status && (
          <>
            {/* En-tête */}
            <header className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <span
                  className="grid h-16 w-16 shrink-0 place-items-center rounded-full text-[22px] font-bold text-white"
                  style={{ background: avatarColor(s.name) }}
                >
                  {initials(s.name)}
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-[28px] font-bold tracking-tight">{s.name}</h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold text-[var(--fg2)]">{s.app || "App à définir"}</span>
                    <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES[status.tone]}`}>{status.label}</span>
                    {s.sale_id && (
                      <Link href="/admin/ventes" className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES.blue}`}>
                        Voir la vente ›
                      </Link>
                    )}
                  </div>
                  <p className="mt-1.5 text-[13.5px] font-semibold text-[var(--fg2)]">
                    Dernier échange : <span className="text-[var(--fg)]">{lastContactLabel(lastExchange(s.last_contact_at, s.whatsapp_threads))}</span>
                    {silentDays(s) !== null && <span className="font-semibold text-[var(--orange)]"> · sans message de sa part depuis {silentDays(s)} jours</span>}
                    <button onClick={markContact} className="ml-2 text-[var(--accent2)] hover:underline">
                      J&apos;ai échangé aujourd&apos;hui
                    </button>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {saved && <span className="text-sm font-bold text-[var(--green)]">✓ {saved}</span>}
                <a href={`/api/admin/eleves/espace/ouvrir?id=${s.id}`} target="_blank" rel="noreferrer" className="mac-btn mac-btn-def mac-btn-sm">
                  Voir son espace
                </a>
                <button onClick={() => patch({ archived: !s.archived }, s.archived ? "Élève désarchivé" : "Élève archivé")} className="mac-btn mac-btn-def mac-btn-sm">
                  {s.archived ? "Désarchiver" : "Archiver"}
                </button>
              </div>
            </header>

            {/* Chiffres clés */}
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ["Début", s.start_date ? frDate(s.start_date) : "-", s.start_date ? relative(s.start_date) : ""],
                ["Fin de l'accompagnement", endDate(s) ? frDate(endDate(s)!) : "-", endDate(s) ? relative(endDate(s)!) : ""],
                ["Bilan (fin de garantie)", bilanDate(s) ? frDate(bilanDate(s)!) : "-", bilanDate(s) ? relative(bilanDate(s)!) : ""],
                ["Encaissé", total > 0 ? `${money(cashed)} / ${money(total)}` : `${payments.filter((p) => p.paid).length}/${payments.length} paiements`, s.payment_label ?? ""],
              ].map(([label, value, sub]) => (
                <div key={label} className="mac-group px-4 py-3">
                  <p className="text-xs font-bold text-[var(--fg2)]">{label}</p>
                  <p className="mt-1 text-[17px] font-bold tracking-tight">{value}</p>
                  {sub && <p className="text-[12.5px] font-medium text-[var(--fg3)]">{sub}</p>}
                </div>
              ))}
            </div>

            {/* Préparation d'appel : fiche écrite par Claude avant chaque appel */}
            <div className="mt-5">
              <Card title="Préparation d'appel">
                <CallPrepPanel studentId={s.id} studentName={s.name} onMilestone={(k) => setStudent((cur) => (cur ? { ...cur, [k]: true } : cur))} />
              </Card>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="space-y-5">
                {/* Parcours */}
                <Card title="Parcours" action={<span className="text-sm font-bold text-[var(--fg2)]">{doneSteps}/{MILESTONES.length}</span>}>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--field-brd)]">
                    <div className="h-full rounded-full bg-[var(--green)] transition-[width] duration-300" style={{ width: `${(doneSteps / MILESTONES.length) * 100}%` }} />
                  </div>
                  <ul className="mt-4 space-y-1">
                    {MILESTONES.map(([k, label], i) => (
                      <li key={k}>
                        <button
                          type="button"
                          onClick={() => patch({ [k]: !s[k] }, s[k] ? `« ${label} » décoché` : `« ${label} » validé`)}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[var(--field)]"
                          aria-pressed={s[k]}
                        >
                          <span
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold ${
                              s[k] ? "bg-[var(--green)] text-white" : "border border-[var(--field-brd)] text-[var(--fg3)]"
                            }`}
                          >
                            {s[k] ? "✓" : i + 1}
                          </span>
                          <span className="min-w-0">
                            <span className={`block text-[15px] font-semibold ${s[k] ? "text-[var(--fg)]" : "text-[var(--fg2)]"}`}>{label}</span>
                            {s[k] && s.milestones_auto?.[k] && (
                              <span className="block text-[13.5px] font-semibold text-[var(--fg2)]">
                                D&apos;après {s.milestones_auto[k]!.source === "audit" ? "l'audit" : "WhatsApp"}
                                {s.milestones_auto[k]!.date ? `, le ${frDate(s.milestones_auto[k]!.date!, false)}` : ""} : {s.milestones_auto[k]!.preuve}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>

                {/* Ce que l'élève fait dans son espace (site appmastery) */}
                <EspaceEleve studentId={s.id} />

                {/* Paiements */}
                <Card
                  title="Paiements"
                  action={
                    <button type="button" onClick={() => setNewPayment({ date: today(), amount: "" })} className="text-sm font-bold text-[var(--accent2)]">
                      + Ajouter
                    </button>
                  }
                >
                  {payments.length === 0 && !newPayment && <p className="text-sm font-semibold text-[var(--fg2)]">Aucun paiement enregistré.</p>}
                  <ul className="divide-y divide-[var(--sep)]">
                    {payments.map((p, i) => {
                      const late = isLate(p);
                      const reminder = !s.sales ? lastReminder(s, p) : null;
                      if (editPayment?.index === i) {
                        return (
                          <li key={i} className="flex flex-wrap items-center gap-2 py-2.5">
                            <FrDateInput className="mac-field !w-36 !py-2" value={editPayment.date} onChange={(date) => setEditPayment({ ...editPayment, date })} />
                            <input
                              className="mac-field !w-32 !py-2"
                              inputMode="decimal"
                              placeholder="Montant (€)"
                              value={editPayment.amount}
                              onChange={(e) => setEditPayment({ ...editPayment, amount: e.target.value })}
                            />
                            <button type="button" onClick={savePayment} className="mac-btn mac-btn-primary mac-btn-sm">
                              Enregistrer
                            </button>
                            <button type="button" onClick={() => { setEditPayment(null); setPaymentError(null); }} className="mac-btn mac-btn-def mac-btn-sm">
                              Annuler
                            </button>
                            
                          </li>
                        );
                      }
                      return (
                        <li key={i} className="flex items-center gap-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-bold">{p.amount ? money(p.amount) : "Montant non précisé"}</p>
                            <p className={`text-[13px] font-medium ${late ? "text-[var(--red)]" : "text-[var(--fg2)]"}`}>
                              {frDate(p.date)} · {p.paid ? "payé" : late ? `en retard (${relative(p.date)})` : relative(p.date)}
                              {reminder && ` · ${reminder}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePayment(i)}
                            className={`rounded-md px-2.5 py-1 text-xs font-bold ring-1 transition-colors ${
                              p.paid
                                ? "bg-[color-mix(in_srgb,var(--green)_18%,transparent)] text-[var(--green)] ring-[color-mix(in_srgb,var(--green)_45%,transparent)]"
                                : late
                                  ? "bg-[color-mix(in_srgb,var(--red)_12%,transparent)] text-[var(--red)] ring-[color-mix(in_srgb,var(--red)_40%,transparent)]"
                                  : "text-[var(--fg2)] ring-[var(--sep)] hover:text-[var(--fg)]"
                            }`}
                          >
                            {p.paid ? "✓ Payé" : "Marquer payé"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditPayment({ index: i, date: p.date, amount: p.amount ? String(p.amount) : "" })}
                            className="px-1 text-xs font-bold text-[var(--fg2)] hover:text-[var(--fg)]"
                          >
                            Modifier
                          </button>
                          {!(s.sales && p.paid) && (
                            <button type="button" onClick={() => removePayment(i)} className="px-1 text-sm font-bold text-[var(--fg3)] hover:text-[var(--red)]" aria-label="Supprimer cette échéance">
                              ✕
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {newPayment && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[var(--field)] p-3">
                      <FrDateInput className="mac-field !w-36 !py-2" value={newPayment.date} onChange={(date) => setNewPayment({ ...newPayment, date })} />
                      <input
                        className="mac-field !w-32 !py-2"
                        inputMode="decimal"
                        placeholder="Montant (€)"
                        value={newPayment.amount}
                        onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })}
                      />
                      <button type="button" onClick={addPayment} className="mac-btn mac-btn-primary mac-btn-sm">
                        Ajouter
                      </button>
                      <button type="button" onClick={() => { setNewPayment(null); setPaymentError(null); }} className="mac-btn mac-btn-def mac-btn-sm">
                        Annuler
                      </button>
                      
                    </div>
                  )}
                  {paymentError && <p className="mt-3 text-[13px] font-semibold text-[var(--red)]">{paymentError}</p>}
                  {s.sales ? (
                    <p className="mt-3 text-[13px] font-medium text-[var(--fg2)]">
                      Paiements de la vente : les rappels par email et l&apos;invitation Skool suivent ces cases.
                    </p>
                  ) : s.email?.trim() ? (
                    payments.some((p) => !p.paid) && (
                      <p className="mt-3 text-[13px] font-medium text-[var(--fg2)]">
                        Rappels par email à J-3, J-1, le jour J, puis J+3 et J+7 tant que le paiement n&apos;est pas coché. Coche « Payé » dès que le virement arrive.
                      </p>
                    )
                  ) : (
                    <p className="mt-3 text-[13px] font-semibold text-[var(--orange)]">
                      Pas d&apos;email sur la fiche : cet élève ne reçoit aucun rappel de paiement. Ajoute son email pour les activer.
                    </p>
                  )}
                </Card>
              </div>

              <div className="space-y-5">
                {/* Réseaux sociaux de l'app */}
                <Card
                  title="Réseaux sociaux"
                  action={
                    !newSocial && (
                      <button type="button" onClick={() => setNewSocial({ label: SOCIAL_PRESETS[0], url: "", note: "" })} className="text-sm font-bold text-[var(--accent2)]">
                        + Ajouter
                      </button>
                    )
                  }
                >
                  {s.socials.length === 0 && !newSocial && (
                    <p className="text-sm font-semibold text-[var(--fg2)]">Les comptes de l&apos;app (Instagram, TikTok...). Ils arrivent tout seuls avec le questionnaire.</p>
                  )}
                  <ul className="divide-y divide-[var(--sep)]">
                    {s.socials.map((l, i) => (
                      <li key={i} className="flex items-center gap-3 py-2.5">
                        {l.url ? (
                          <a href={l.url} target="_blank" rel="noreferrer" className="group min-w-0 flex-1">
                            <p className="truncate text-[15px] font-bold text-[var(--fg)] group-hover:text-[var(--accent2)]">
                              {l.label} <span className="text-[var(--fg2)] group-hover:text-[var(--accent2)]">{socialHandle(l.url)}</span> ↗
                            </p>
                            {l.note && <p className="text-[12.5px] font-semibold text-[var(--fg2)]">{l.note}</p>}
                          </a>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-bold text-[var(--fg)]">{l.label}</p>
                            {l.note && <p className="text-[12.5px] font-semibold text-[var(--fg2)]">{l.note}</p>}
                          </div>
                        )}
                        {l.url && (
                          <button type="button" onClick={() => copy(l.url, "Lien copié")} className="text-xs font-bold text-[var(--fg2)] hover:text-[var(--fg)]">
                            Copier
                          </button>
                        )}
                        <button type="button" onClick={() => removeSocial(i)} className="px-1 text-sm font-bold text-[var(--fg3)] hover:text-[var(--red)]" aria-label={`Supprimer le compte ${l.label}`}>
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                  {newSocial && (
                    <div className="mt-2 space-y-3 rounded-xl bg-[var(--field)] p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {SOCIAL_PRESETS.map((label) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setNewSocial({ ...newSocial, label })}
                            className={`rounded-md px-2 py-1 text-xs font-bold ring-1 ${
                              newSocial.label === label ? `${TONE_CLASSES.blue} ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]` : "text-[var(--fg2)] ring-[var(--sep)]"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <input className="mac-field !py-2" placeholder="Réseau" value={newSocial.label} onChange={(e) => setNewSocial({ ...newSocial, label: e.target.value })} />
                      <input className="mac-field !py-2" placeholder="https://..." value={newSocial.url} onChange={(e) => setNewSocial({ ...newSocial, url: e.target.value })} />
                      <input className="mac-field !py-2" placeholder="Précision (facultatif), ex. compte facecam" value={newSocial.note} onChange={(e) => setNewSocial({ ...newSocial, note: e.target.value })} />
                      <div className="flex gap-2">
                        <button type="button" onClick={addSocial} disabled={!newSocial.url.trim() && !newSocial.note.trim()} className="mac-btn mac-btn-primary mac-btn-sm disabled:opacity-50">
                          Ajouter le compte
                        </button>
                        <button type="button" onClick={() => setNewSocial(null)} className="mac-btn mac-btn-def mac-btn-sm">
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}
                </Card>

                {/* Contrat et adresse de facturation (remplie par l'élève dans le contrat) */}
                {s.sales && (
                  <Card
                    title="Contrat et adresse"
                    action={
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES[s.sales.contract_status === "completed" ? "green" : "orange"]}`}>
                        {s.sales.contract_status === "completed"
                          ? `Signé${s.sales.contract_signed_at ? ` le ${frDate(s.sales.contract_signed_at.slice(0, 10))}` : ""}`
                          : s.sales.contract_submission_id
                            ? "Pas encore signé"
                            : "Pas encore envoyé"}
                      </span>
                    }
                  >
                    {Object.keys(s.sales.billing ?? {}).length > 0 ? (
                      <dl className="space-y-1.5">
                        {BILLING_FIELDS.filter((f) => s.sales?.billing?.[f]).map((f) => (
                          <div key={f} className="flex flex-wrap gap-x-2 text-[14.5px]">
                            <dt className="font-semibold text-[var(--fg2)]">{f} :</dt>
                            <dd className="select-all font-bold">{s.sales?.billing?.[f]}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="text-sm font-semibold text-[var(--fg2)]">
                        {s.sales.contract_status === "completed"
                          ? "Adresse absente : ce contrat a été signé avant que le client remplisse ses infos de facturation. Regarde dans le PDF, sinon demande-la."
                          : "L'adresse apparaîtra ici dès que le contrat sera signé."}
                      </p>
                    )}
                    {s.sales.contract_status === "completed" && (
                      <a
                        href={`/api/admin/ventes/contrat?id=${s.sales.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mac-btn mac-btn-def mac-btn-sm mt-4 inline-flex"
                      >
                        📄 Télécharger le contrat signé
                      </a>
                    )}
                  </Card>
                )}

                {/* Informations */}
                <Card title="Informations">
                  <form onSubmit={saveInfo} className="space-y-3">
                    <Field label="Nom et prénom">
                      <input className="mac-field" required value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Email">
                        <input className="mac-field" type="email" value={info.email} onChange={(e) => setInfo({ ...info, email: e.target.value })} />
                      </Field>
                      <Field label="Téléphone">
                        <input className="mac-field" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} />
                      </Field>
                      <Field label="App">
                        <input className="mac-field" placeholder="Nom de l'app" value={info.app} onChange={(e) => setInfo({ ...info, app: e.target.value })} />
                      </Field>
                      <Field label="Date de début">
                        <FrDateInput className="mac-field" value={info.start_date} onChange={(start_date) => setInfo({ ...info, start_date })} />
                      </Field>
                    </div>
                    <Field label="Formule de paiement">
                      <input className="mac-field" placeholder="ex. 3x1000" value={info.payment_label} onChange={(e) => setInfo({ ...info, payment_label: e.target.value })} />
                    </Field>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button type="submit" disabled={saving} className="mac-btn mac-btn-primary mac-btn-sm disabled:opacity-50">
                        {saving ? "Enregistrement..." : "Enregistrer"}
                      </button>
                      {s.phone && (
                        <a
                          href={`https://wa.me/${s.phone.replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={markContact}
                          className="text-sm font-bold text-[var(--green)] hover:underline"
                        >
                          Ouvrir WhatsApp
                        </a>
                      )}
                      {s.email && (
                        <a href={`mailto:${s.email}`} className="text-sm font-bold text-[var(--accent2)] hover:underline">
                          Envoyer un email
                        </a>
                      )}
                    </div>
                  </form>
                </Card>

                {/* Justificatif de domicile : particuliers hors UE (ou pays à vérifier) */}
                {proof && (proofDecision(s.sales?.billing) !== "skip" || proof.proofs.length > 0) && (() => {
                  const last = [...proof.proofs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
                  const status = !last
                    ? proof.requestedAt
                      ? { label: `Demandé le ${frDate(proof.requestedAt.slice(0, 10))}`, tone: TONE_CLASSES.orange }
                      : { label: "Pas encore demandé", tone: TONE_CLASSES.gray }
                    : last.status === "accepted"
                      ? { label: "Validé", tone: TONE_CLASSES.green }
                      : last.status === "rejected"
                        ? { label: "Refusé", tone: TONE_CLASSES.red }
                        : { label: "Reçu, à valider", tone: TONE_CLASSES.blue };
                  return (
                    <Card title="Justificatif de domicile" action={<span className={`rounded-md px-2 py-0.5 text-xs font-bold ${status.tone}`}>{status.label}</span>}>
                      <p className="text-sm font-semibold text-[var(--fg2)]">
                        Hors UE, la facture est sans TVA seulement avec un justificatif validé. L&apos;élève le dépose lui-même avec son lien.
                      </p>
                      {last?.status === "rejected" && last.rejectReason && <p className="mt-2 text-[13px] font-semibold text-[var(--red)]">Motif du refus : {last.rejectReason}</p>}
                      {last && last.status !== "accepted" && last.status !== "rejected" && (
                        <p className="mt-2 text-[13px] font-semibold">
                          Reçu le {frDate(last.createdAt.slice(0, 10))} :{" "}
                          <Link href="/admin/factures" className="underline underline-offset-2">
                            le valider dans Factures
                          </Link>
                        </p>
                      )}
                      {last?.status !== "accepted" && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <button type="button" onClick={requestProof} disabled={proofBusy || !s.email} className="mac-btn mac-btn-primary mac-btn-sm disabled:opacity-50">
                            {proofBusy ? "Envoi..." : proof.requestedAt ? "Renvoyer la demande par email" : "Envoyer la demande par email"}
                          </button>
                          <button type="button" onClick={copyProofLink} className="mac-btn mac-btn-def mac-btn-sm">
                            Copier le lien (WhatsApp)
                          </button>
                        </div>
                      )}
                      {proofMsg && <p className={`mt-2 text-[13px] font-semibold ${proofMsg.ok ? "text-[var(--green)]" : "text-[var(--red)]"}`}>{proofMsg.text}</p>}
                    </Card>
                  );
                })()}

                {/* Invitation Skool */}
                <Card
                  title="Communauté Skool"
                  action={
                    s.skool_invited_at || s.sales?.skool_invited_at ? (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES.green}`}>
                        Invité le {frDate((s.skool_invited_at ?? s.sales?.skool_invited_at ?? "").slice(0, 10))}
                      </span>
                    ) : (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES.gray}`}>Pas invité</span>
                    )
                  }
                >
                  <p className="text-sm font-semibold text-[var(--fg2)]">
                    Skool envoie lui-même l&apos;email d&apos;invitation. Le questionnaire de démarrage part avec, s&apos;il n&apos;est pas encore parti.
                  </p>
                  {s.sales && (
                    <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-[var(--field)] p-3">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={s.sales.skool_auto !== false} onChange={toggleSkoolAuto} />
                      <span className="text-[13px] font-semibold">
                        Inviter automatiquement quand le contrat est signé et 1 000 € encaissés
                        <span className="block font-medium text-[var(--fg2)]">
                          Un dépôt de garantie n&apos;ouvre pas l&apos;accès. Décoche si tu veux inviter toi-même, avec le bouton ci-dessous quand c&apos;est le moment.
                        </span>
                      </span>
                    </label>
                  )}
                  <div className="mt-4">
                    <button type="button" onClick={inviteSkool} disabled={invitingSkool || !s.email} className="mac-btn mac-btn-def mac-btn-sm disabled:opacity-50">
                      {invitingSkool ? "Envoi..." : s.skool_invited_at || s.sales?.skool_invited_at ? "Renvoyer l'invitation Skool" : "Inviter sur Skool"}
                    </button>
                  </div>
                  {!s.email && <p className="mt-2 text-[13px] font-semibold text-[var(--orange)]">Ajoute l&apos;email de l&apos;élève pour pouvoir l&apos;inviter.</p>}
                </Card>

                {/* Questionnaire de démarrage */}
                <Card
                  title="Kick-start (questionnaire de démarrage)"
                  action={
                    s.questionnaire_answered_at ? (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES.green}`}>Répondu le {frDate(s.questionnaire_answered_at.slice(0, 10))}</span>
                    ) : s.questionnaire_sent_at ? (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES.orange}`}>Envoyé le {frDate(s.questionnaire_sent_at.slice(0, 10))}</span>
                    ) : (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TONE_CLASSES.gray}`}>Pas envoyé</span>
                    )
                  }
                >
                  {s.questionnaire ? (
                    <dl className="space-y-3">
                      {answerEntries(s.questionnaire).map((e) => (
                        <div key={e.label}>
                          <dt className="text-[12.5px] font-bold text-[var(--fg2)]">{e.label}</dt>
                          <dd className="mt-0.5 whitespace-pre-line break-words text-[14.5px] font-semibold text-[var(--fg)]">{e.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-sm font-semibold text-[var(--fg2)]">
                      Part automatiquement avec l&apos;invitation Skool. Ce bouton envoie seulement le questionnaire. Les réponses arrivent ici, et tu reçois un email.
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={sendQuestionnaire} disabled={sendingQuestionnaire || !s.email} className="mac-btn mac-btn-def mac-btn-sm disabled:opacity-50">
                      {sendingQuestionnaire ? "Envoi..." : s.questionnaire_sent_at ? "Renvoyer par email" : "Envoyer par email"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copy(`https://www.jeremypitault.com/questionnaire/${s.questionnaire_token}`, "Lien du questionnaire copié")}
                      className="mac-btn mac-btn-def mac-btn-sm"
                    >
                      Copier le lien
                    </button>
                  </div>
                  {!s.email && <p className="mt-2 text-[13px] font-semibold text-[var(--orange)]">Ajoute l&apos;email de l&apos;élève pour pouvoir lui envoyer.</p>}
                </Card>

                {/* Appels */}
                <Card title="Appels">
                  <ul className="space-y-3">
                    {(
                      [
                        ["kickoff", "Appel de démarrage (kick-off)", s.kickoff_call_at],
                        ["cloture", "Appel de clôture", s.closing_call_at],
                      ] as const
                    ).map(([kind, label, at]) => (
                      <li key={kind} className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[15px] font-bold">{label}</p>
                          <p className={`text-[13px] font-semibold ${at ? "text-[var(--green)]" : "text-[var(--fg2)]"}`}>
                            {at
                              ? `Réservé le ${new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(at))}`
                              : "Pas encore réservé"}
                          </p>
                        </div>
                        <button type="button" onClick={() => copy(callLink(s, kind), "Lien de réservation copié")} className="mac-btn mac-btn-def mac-btn-sm">
                          Copier le lien de réservation
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[12.5px] font-medium text-[var(--fg2)]">
                    Envoie le lien à l&apos;élève : le créneau réservé s&apos;affiche ici, « Kick-off » se coche tout seul à la réservation et la date de début se cale sur le jour du kick-off.
                  </p>
                </Card>

                {/* Liens et documents */}
                <Card
                  title="Liens et documents"
                  action={
                    !newLink && (
                      <button type="button" onClick={() => setNewLink({ label: LINK_PRESETS[0], url: "" })} className="text-sm font-bold text-[var(--accent2)]">
                        + Ajouter
                      </button>
                    )
                  }
                >
                  {s.links.length === 0 && !newLink && (
                    <p className="text-sm font-semibold text-[var(--fg2)]">Audit, réponses au questionnaire, dossier Drive... tout au même endroit.</p>
                  )}
                  <ul className="divide-y divide-[var(--sep)]">
                    {s.links.map((l, i) => (
                      <li key={i} className="flex items-center gap-3 py-2.5">
                        <a href={l.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 group">
                          <p className="text-[15px] font-bold text-[var(--fg)] group-hover:text-[var(--accent2)]">{l.label} ↗</p>
                          <p className="truncate text-[12.5px] font-medium text-[var(--fg3)]">{l.url}</p>
                        </a>
                        <button type="button" onClick={() => removeLink(i)} className="px-1 text-sm font-bold text-[var(--fg3)] hover:text-[var(--red)]" aria-label={`Supprimer le lien ${l.label}`}>
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                  {newLink && (
                    <div className="mt-2 space-y-3 rounded-xl bg-[var(--field)] p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {LINK_PRESETS.map((label) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setNewLink({ ...newLink, label })}
                            className={`rounded-md px-2 py-1 text-xs font-bold ring-1 ${
                              newLink.label === label ? `${TONE_CLASSES.blue} ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]` : "text-[var(--fg2)] ring-[var(--sep)]"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <input className="mac-field !py-2" placeholder="Nom du lien" value={newLink.label} onChange={(e) => setNewLink({ ...newLink, label: e.target.value })} />
                      <input className="mac-field !py-2" placeholder="https://..." value={newLink.url} onChange={(e) => setNewLink({ ...newLink, url: e.target.value })} />
                      <div className="flex gap-2">
                        <button type="button" onClick={addLink} disabled={!newLink.url.trim()} className="mac-btn mac-btn-primary mac-btn-sm disabled:opacity-50">
                          Ajouter le lien
                        </button>
                        <button type="button" onClick={() => setNewLink(null)} className="mac-btn mac-btn-def mac-btn-sm">
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}
                </Card>

                {/* Ce que l'élève trouve dans « Mes documents » */}
                <DocumentsEleve studentId={s.id} liens={s.links} />

                {/* Notes */}
                <Card
                  title="Notes"
                  action={
                    notes !== (s.notes ?? "") && (
                      <button type="button" onClick={() => patch({ notes }, "Notes enregistrées")} className="mac-btn mac-btn-primary mac-btn-sm">
                        Enregistrer
                      </button>
                    )
                  }
                >
                  <textarea
                    className="mac-field min-h-[160px]"
                    placeholder="Avancement, points à revoir, prochaine étape..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </Card>

                {/* À savoir pour les brouillons WhatsApp */}
                <Card
                  title="À savoir pour les brouillons"
                  action={
                    consignes !== (s.consignes_ia ?? "") && (
                      <button type="button" onClick={() => patch({ consignes_ia: consignes }, "Enregistré : les prochains brouillons en tiennent compte")} className="mac-btn mac-btn-primary mac-btn-sm">
                        Enregistrer
                      </button>
                    )
                  }
                >
                  <p className="mb-2 text-[12.5px] font-medium text-[var(--fg2)]">L&apos;IA lit ce texte avant chaque brouillon pour cet élève.</p>
                  <textarea
                    className="mac-field min-h-[90px]"
                    placeholder="Ex. : ne veut pas montrer son visage dans ses vidéos ; préfère des réponses courtes…"
                    value={consignes}
                    onChange={(e) => setConsignes(e.target.value)}
                  />
                </Card>

                <button onClick={remove} className="text-sm font-bold text-[var(--fg3)] hover:text-[var(--red)]">
                  Supprimer cette fiche
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
