import { NextRequest, NextResponse } from "next/server";
import { requireSaleAccess } from "@/lib/admin";
import { getSale, inviteSkoolNow } from "@/lib/ventes";
import { sendQuestionnaireForSale } from "@/lib/questionnaire";

// Invitation Skool forcée à la main (renvoi, ou cas particulier). Le mail
// « Avant de démarrer » part avec, s'il n'est pas encore parti : c'est lui qui
// donne l'accès à l'espace élève.
export async function POST(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (typeof id !== "string") return NextResponse.json({ error: "id manquant" }, { status: 400 });
    await requireSaleAccess(id);
    const r = await inviteSkoolNow(await getSale(id));
    if (!r.invited) return NextResponse.json({ error: r.error ?? "Invitation impossible" }, { status: 500 });
    const mail = await sendQuestionnaireForSale(id);
    if (mail.status === "failed") console.error(`Questionnaire non envoyé pour la vente ${id} : ${mail.error}`);
    return NextResponse.json({ sale: await getSale(id), mail: mail.status, mailError: mail.error });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur";
    if (message === "Accès non autorisé") return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
