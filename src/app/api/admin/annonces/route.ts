import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase";
import { requireOwner } from "@/lib/admin";
import { toutLire } from "@/lib/suivi/pages";
import { estId, lienHttps, texte } from "@/lib/suivi/types";

// Vidéo de bienvenue et annonces, vues par tous les élèves sur leur accueil.
// Une annonce est un brouillon tant que Jeremy ne l'a pas publiée.

const refus = () => NextResponse.json({ error: "Non autorisé" }, { status: 401 });
const erreur = (error: string, status = 400) => NextResponse.json({ error }, { status });
const CHAMPS = "id, genre, titre, texte, video_url, lien_url, lien_label, publiee_le, created_at";

export async function GET() {
  try { await requireOwner(); } catch { return refus(); }
  const db = getAdminClient();
  const [a, v] = await Promise.all([
    db.from("espace_annonces").select(CHAMPS).order("created_at", { ascending: false }),
    toutLire<{ annonce_id: string }>((de, b) => db.from("espace_annonces_vues").select("annonce_id").order("annonce_id").order("student_id").range(de, b)).catch(() => null),
  ]);
  if (a.error || !v) return erreur(a.error?.message ?? "Les vues ne se chargent pas.", 500);
  const vues = (id: string) => v.filter((x) => x.annonce_id === id).length;
  return NextResponse.json({ annonces: (a.data ?? []).map((x) => ({ ...x, vues: vues(x.id) })) });
}

function lire(b: Record<string, unknown>): { champs?: Record<string, string | null>; error?: string } {
  const titre = texte(b.titre, 120);
  if (!titre) return { error: "Il manque le titre." };
  const video = lienHttps(b.video_url);
  if (texte(b.video_url, 1000) && !video) return { error: "Le lien de la vidéo ne marche pas." };
  // Un lien peut aussi mener à une page de l'espace, par exemple /banque.
  const brut = texte(b.lien_url, 1000);
  const lien = /^\/[a-z0-9]/i.test(brut) ? brut : lienHttps(brut);
  if (brut && !lien) return { error: "Le lien du bouton ne marche pas." };
  const champs = { titre, texte: texte(b.texte, 4000), video_url: video, lien_url: lien, lien_label: lien ? texte(b.lien_label, 60) || "Ouvrir" : null };
  return !champs.texte && !video ? { error: "Ajoute un texte ou une vidéo." } : { champs };
}

export async function POST(req: NextRequest) {
  try { await requireOwner(); } catch { return refus(); }
  const b = await req.json().catch(() => null);
  if (b?.genre !== "bienvenue" && b?.genre !== "annonce") return erreur("Type inconnu");
  const { champs, error: invalide } = lire(b);
  if (!champs) return erreur(invalide!);
  const { data, error } = await getAdminClient().from("espace_annonces").insert({ genre: b.genre, ...champs, publiee_le: b.publier === true ? new Date().toISOString() : null }).select(CHAMPS).single();
  if (error) return erreur(error.code === "23505" ? "Le message de bienvenue existe déjà, modifie-le." : error.message, error.code === "23505" ? 409 : 500);
  return NextResponse.json({ annonce: data });
}

export async function PATCH(req: NextRequest) {
  try { await requireOwner(); } catch { return refus(); }
  const b = await req.json().catch(() => null);
  if (!estId(b?.id)) return erreur("Annonce inconnue");
  const maj: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (b.titre !== undefined) {
    const { champs, error } = lire(b);
    if (!champs) return erreur(error!);
    Object.assign(maj, champs);
  }
  const db = getAdminClient();
  if (b.publier === false) maj.publiee_le = null;
  if (b.publier === true) {
    const { data } = await db.from("espace_annonces").select("publiee_le").eq("id", b.id).maybeSingle();
    if (!data?.publiee_le) maj.publiee_le = new Date().toISOString();
  }
  const { data, error } = await db.from("espace_annonces").update(maj).eq("id", b.id).select(CHAMPS).maybeSingle();
  return error ? erreur(error.message, 500) : data ? NextResponse.json({ annonce: data }) : erreur("Annonce supprimée", 404);
}

export async function DELETE(req: NextRequest) {
  try { await requireOwner(); } catch { return refus(); }
  const id = req.nextUrl.searchParams.get("id");
  if (!estId(id)) return erreur("Annonce inconnue");
  const { error } = await getAdminClient().from("espace_annonces").delete().eq("id", id);
  return error ? erreur(error.message, 500) : NextResponse.json({ ok: true });
}
