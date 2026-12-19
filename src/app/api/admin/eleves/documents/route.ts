import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase";
import { requireCoach } from "@/lib/admin";
import { estId, lienHttps, texte } from "@/lib/suivi/types";

// « Mes documents » de l'espace élève : l'équipe choisit ce que l'élève voit.
// Les liens envoyés sur WhatsApp s'ajoutent tout seuls (espace_documents_synchro).

const BUCKET = "eleves-documents";
const CHAMPS = "id, student_id, titre, url, fichier, origine, visible, envoye_le";
const refus = () => NextResponse.json({ error: "Non autorisé" }, { status: 401 });
const erreur = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const db = getAdminClient();
  // ?ouvrir=<id> : adresse signée du PDF, valable 5 minutes.
  const ouvrir = req.nextUrl.searchParams.get("ouvrir");
  if (ouvrir) {
    if (!estId(ouvrir)) return erreur("Document inconnu");
    const { data } = await db.from("espace_documents").select("fichier, url").eq("id", ouvrir).maybeSingle();
    if (!data) return erreur("Document inconnu", 404);
    if (!data.fichier) return NextResponse.redirect(data.url!, 302);
    const { data: lien, error } = await db.storage.from(BUCKET).createSignedUrl(data.fichier, 300);
    return error ? erreur(error.message, 502) : NextResponse.redirect(lien.signedUrl, 302);
  }
  const student = req.nextUrl.searchParams.get("student");
  if (!estId(student)) return erreur("Élève inconnu");
  await db.rpc("espace_documents_synchro", { p_student: student });
  const { data, error } = await db.from("espace_documents").select(CHAMPS).eq("student_id", student).order("envoye_le", { ascending: false });
  return error ? erreur(error.message, 500) : NextResponse.json({ documents: data }, { headers: { "Cache-Control": "private, no-store" } });
}

// Ajout d'un lien, ou d'un PDF en deux temps : { pdf: true } donne une adresse
// d'envoi, puis { fichier } enregistre le document une fois le PDF arrivé.
export async function POST(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const b = await req.json().catch(() => null);
  if (!estId(b?.student_id)) return erreur("Élève inconnu");
  const db = getAdminClient();
  if (b.pdf === true) {
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(`${b.student_id}/${randomUUID()}.pdf`);
    return error ? erreur(error.message, 502) : NextResponse.json({ fichier: data.path, envoi: data.signedUrl });
  }
  const titre = texte(b.titre, 160);
  if (!titre) return erreur("Donne un nom au document.");
  let ligne: { cle: string; url: string | null; fichier: string | null };
  if (typeof b.fichier === "string") {
    const nom = b.fichier.startsWith(`${b.student_id}/`) ? b.fichier.slice(37) : "";
    if (!/^[0-9a-f-]{36}\.pdf$/.test(nom)) return erreur("Fichier inconnu");
    const { data: existe } = await db.storage.from(BUCKET).exists(b.fichier);
    if (!existe) return erreur("Le PDF n'est pas arrivé. Réessaie.");
    ligne = { cle: `p:${nom.slice(0, 36)}`, url: null, fichier: b.fichier };
  } else {
    const url = lienHttps(b.url);
    if (!url) return erreur("Ce lien ne marche pas.");
    const { data: cle, error } = await db.rpc("espace_document_cle", { p_url: url });
    if (error) return erreur(error.message, 500);
    ligne = { cle, url, fichier: null };
  }
  const { data, error } = await db.from("espace_documents").insert({ student_id: b.student_id, titre, origine: "fiche", ...ligne }).select(CHAMPS).single();
  if (error?.code === "23505") {
    // Le lien est déjà dans ses documents : on le montre avec ce nom.
    const { data: deja, error: maj } = await db.from("espace_documents").update({ titre, visible: true }).match({ student_id: b.student_id, cle: ligne.cle }).select(CHAMPS).single();
    return maj ? erreur(maj.message, 500) : NextResponse.json({ document: deja });
  }
  return error ? erreur(error.message, 500) : NextResponse.json({ document: data });
}

export async function PATCH(req: NextRequest) {
  try { await requireCoach(); } catch { return refus(); }
  const b = await req.json().catch(() => null);
  if (!estId(b?.id)) return erreur("Document inconnu");
  const maj: Record<string, unknown> = {};
  if (typeof b.visible === "boolean") maj.visible = b.visible;
  if (texte(b.titre, 160)) maj.titre = texte(b.titre, 160);
  if (!Object.keys(maj).length) return erreur("Rien à enregistrer");
  const { data, error } = await getAdminClient().from("espace_documents").update(maj).eq("id", b.id).select(CHAMPS).maybeSingle();
  return error ? erreur(error.message, 500) : data ? NextResponse.json({ document: data }) : erreur("Document inconnu", 404);
}
