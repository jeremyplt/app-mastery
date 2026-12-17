import { getAdminClient } from "@/lib/supabase";
import { NextRequest, NextResponse } from "next/server";
import { requireCoach } from "@/lib/admin";
import { fetchEspaceResumes } from "@/lib/espace";

// Résumé de l'espace élève (étape, leçons vues, points de la semaine, dernière
// visite) : d'un élève (?id=) ou de tous.
export async function GET(req: NextRequest) {
  try {
    await requireCoach();
  } catch {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  try {
    const id = req.nextUrl.searchParams.get("id") ?? undefined;
    return NextResponse.json({ resumes: await fetchEspaceResumes(id) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur" }, { status: 502 });
  }
}

// La réponse reste attachée au message signalé. Une demande annulée ou déjà
// traitée dans un autre onglet ne peut pas être écrasée.
export async function PATCH(req: NextRequest) {
  try {
    await requireCoach();
  } catch {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const b = await req.json().catch(() => null);
  const reply = typeof b?.reply === "string" ? b.reply.trim() : "";
  if (!reply || reply.length > 3000 || ![b?.id, b?.studentId].every((id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id))) {
    return NextResponse.json({ error: "Réponse invalide" }, { status: 400 });
  }
  const { data, error } = await getAdminClient().from("ia_messages")
    .update({ coach_reply: reply, reviewed_at: new Date().toISOString() })
    .match({ id: b.id, student_id: b.studentId, role: "assistant", feedback: "bloque" })
    .is("reviewed_at", null).select("reviewed_at").maybeSingle();
  if (error) return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Demande retirée ou déjà traitée. Recharge la fiche." }, { status: 409 });
  return NextResponse.json({ reviewedAt: data.reviewed_at });
}
