import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase";
import { getSessionEmail } from "@/lib/auth";
import { requireCoach } from "@/lib/admin";
import { estId, texte } from "@/lib/suivi/types";

// Demandes de retour des élèves. Rien ne part tout seul : le
// brouillon préparé par la tâche du serveur attend le clic de Jeremy.

const refus = () => NextResponse.json({ error: "Non autorisé" }, { status: 401 });
const erreur = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const db = getAdminClient();
  const id = req.nextUrl.searchParams.get("student");
  if (id && !estId(id)) return erreur("Élève inconnu");
  let dq = db.from("espace_demandes")
    .select("id, student_id, type, message, liens, chiffres, acces, statut, brouillon, points, brouillon_le, reponse, document_id, repondu_par, reponse_le, lue_le, created_at")
    .neq("statut", "annulee").order("created_at", { ascending: false }).limit(300);
  if (id) dq = dq.eq("student_id", id);
  const [d, s] = await Promise.all([dq, db.from("students").select("id, name, app").order("name")]);
  const bad = d.error ?? s.error;
  if (bad) return erreur(bad.message, 500);
  return NextResponse.json({ demandes: d.data, eleves: s.data }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const b = await req.json().catch(() => null);
  if (!estId(b?.id)) return erreur("Demande inconnue");
  const db = getAdminClient();
  const now = new Date().toISOString();
  const par = await getSessionEmail();

  const { data: d, error: lecture } = await db.from("espace_demandes").select("id, student_id, statut").eq("id", b.id).maybeSingle();
  if (lecture) return erreur(lecture.message, 500);
  if (!d || d.statut === "annulee") return erreur("L'élève a annulé cette demande.", 409);

  if (b.action === "commencer") {
    const { data, error } = await db.from("espace_demandes").update({ statut: "en_cours", updated_at: now }).match({ id: d.id, statut: "recue" }).select("id");
    return error ? erreur(error.message, 500) : data.length ? NextResponse.json({ ok: true }) : erreur("Déjà en cours. Recharge la page.", 409);
  }

  if (b.action === "envoyer" || b.action === "corriger") {
    const reponse = texte(b.reponse, 8000);
    let documentId: string | null = null;
    if (b.document_id) {
      if (!estId(b.document_id)) return erreur("Document inconnu");
      // Un document joint à une réponse devient visible pour l'élève.
      const { data: doc, error } = await db.from("espace_documents").update({ visible: true }).match({ id: b.document_id, student_id: d.student_id }).select("id").maybeSingle();
      if (error) return erreur(error.message, 500);
      if (!doc) return erreur("Ce document n'est pas à cet élève.");
      documentId = doc.id;
    }
    if (!reponse && !documentId) return erreur("Écris une réponse ou joins un document.");
    // Le compte de test ne sert plus : il est effacé avec l'envoi.
    const { data, error } = await db.from("espace_demandes")
      .update({ statut: "envoyee", reponse: reponse || null, document_id: documentId, repondu_par: par, reponse_le: now, lue_le: null, acces: null, updated_at: now })
      .eq("id", d.id).in("statut", b.action === "corriger" ? ["envoyee"] : ["recue", "en_cours"]).select("id");
    return error ? erreur(error.message, 500) : data.length ? NextResponse.json({ ok: true }) : erreur("Déjà répondu par quelqu'un d'autre. Recharge la page.", 409);
  }
  return erreur("Action inconnue");
}
