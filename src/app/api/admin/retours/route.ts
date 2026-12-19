import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase";
import { getSessionEmail } from "@/lib/auth";
import { requireCoach } from "@/lib/admin";
import { toutLire } from "@/lib/suivi/pages";
import { estId, texte, type FormatSuivi, type PostSuivi } from "@/lib/suivi/types";

// Demandes de retour et formats des élèves. Rien ne part tout seul : le
// brouillon préparé par la tâche du serveur attend le clic de Jeremy.

const refus = () => NextResponse.json({ error: "Non autorisé" }, { status: 401 });
const erreur = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const db = getAdminClient();
  const id = req.nextUrl.searchParams.get("student");
  if (id && !estId(id)) return erreur("Élève inconnu");
  let dq = db.from("espace_demandes")
    .select("id, student_id, type, message, liens, chiffres, acces, format_id, statut, brouillon, points, brouillon_le, reponse, document_id, repondu_par, reponse_le, lue_le, created_at")
    .neq("statut", "annulee").order("created_at", { ascending: false }).limit(300);
  let fq = db.from("espace_formats")
    .select("id, student_id, nom, reference_url, ajoute_par, statut, bilan, bilan_brouillon, bilan_le, bilan_posts, avis, avis_le, created_at")
    .order("created_at", { ascending: false }).limit(500);
  if (id) { dq = dq.eq("student_id", id); fq = fq.eq("student_id", id); }
  const lirePosts = toutLire<PostSuivi>((de, a) => {
    const q = db.from("espace_posts").select("id, format_id, url, plateforme, vues, likes, legende, publie_le, created_at").order("created_at").order("id").range(de, a);
    return id ? q.eq("student_id", id) : q;
  }).catch(() => null);
  const [d, f, p, s] = await Promise.all([dq, fq, lirePosts, db.from("students").select("id, name, app").order("name")]);
  const bad = d.error ?? f.error ?? s.error;
  if (bad || !p) return erreur(bad?.message ?? "Les posts ne se chargent pas.", 500);
  const posts = new Map<string, PostSuivi[]>();
  for (const x of p) posts.set(x.format_id, [...(posts.get(x.format_id) ?? []), x]);
  const formats = ((f.data ?? []) as Omit<FormatSuivi, "posts">[]).map((x) => ({ ...x, posts: posts.get(x.id) ?? [] }));
  return NextResponse.json({ demandes: d.data, formats, eleves: s.data }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const b = await req.json().catch(() => null);
  if (!estId(b?.id)) return erreur("Demande inconnue");
  const db = getAdminClient();
  const now = new Date().toISOString();
  const par = await getSessionEmail();

  // L'avis sur un format : garder, changer ou arrêter, avec un mot pour l'élève.
  if (b.action === "avis") {
    const avis = texte(b.avis, 4000);
    if (!["garde", "a_changer", "arrete"].includes(b.statut)) return erreur("Choisis ce que l'élève doit faire.");
    if (!avis) return erreur("Écris un mot à l'élève.");
    const { data, error } = await db.from("espace_formats").update({ statut: b.statut, avis, avis_par: par, avis_le: now, updated_at: now }).eq("id", b.id).select("id");
    return error ? erreur(error.message, 500) : data.length ? NextResponse.json({ ok: true }) : erreur("Format supprimé par l'élève.", 404);
  }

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
