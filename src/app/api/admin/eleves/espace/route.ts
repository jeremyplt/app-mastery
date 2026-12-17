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
