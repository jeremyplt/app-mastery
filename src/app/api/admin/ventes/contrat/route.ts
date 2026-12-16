import { NextRequest, NextResponse } from "next/server";
import { requireSaleAccess } from "@/lib/admin";
import { getAdminClient } from "@/lib/supabase";
import { archiveContract, sendContract, signedDocumentUrl } from "@/lib/docuseal";
import { getSale } from "@/lib/ventes";
import { parisDay } from "@/lib/call-reminders";

export const maxDuration = 60;

// Contrat signé du client : redirige vers le PDF DocuSeal (?id=<vente>).
export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id manquant" }, { status: 400 });
    await requireSaleAccess(id);

    const sale = await getSale(id);
    if (!sale.contract_submission_id) return NextResponse.json({ error: "Aucun contrat envoyé pour cette vente" }, { status: 404 });
    const url = await signedDocumentUrl(sale.contract_submission_id);
    if (!url) return NextResponse.json({ error: "Le PDF du contrat n'est pas encore disponible" }, { status: 404 });
    return NextResponse.redirect(url);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur";
    if (message === "Accès non autorisé") return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Envoie le contrat DocuSeal du client (modèle 1x, 2x ou 3x selon l'échéancier).
export async function POST(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (typeof id !== "string") return NextResponse.json({ error: "id manquant" }, { status: 400 });
    await requireSaleAccess(id);

    const sale = await getSale(id);
    if (sale.contract_status === "completed") {
      return NextResponse.json({ error: "Le contrat est déjà signé" }, { status: 400 });
    }
    if (!sale.phone) {
      return NextResponse.json({ error: "Le téléphone est obligatoire dans le contrat" }, { status: 400 });
    }

    // Le contrat reprend l'échéancier exact de la vente (montants et dates).
    const payments = sale.sale_payments.map((p) => ({ amount: Number(p.amount), due_date: p.due_date }));
    const contract = await sendContract({
      payments,
      email: sale.email,
      fullName: [sale.first_name, sale.last_name].filter(Boolean).join(" "),
      phone: sale.phone,
      startDate: sale.start_date,
      today: parisDay(new Date()),
    });

    await getAdminClient()
      .from("sales")
      .update({
        contract_submission_id: contract.id,
        contract_link: contract.link,
        contract_reminders: {},
        contract_status: "sent",
        contract_sent_at: new Date().toISOString(),
        contract_signed_at: null,
        contract_schedule: payments,
      })
      .eq("id", id);

    // Renvoi (ex. échéancier modifié) : l'ancien contrat ne doit plus pouvoir
    // être signé, il porterait d'anciennes modalités de paiement.
    if (sale.contract_submission_id && sale.contract_submission_id !== contract.id) {
      await archiveContract(sale.contract_submission_id).catch((err) =>
        console.error(`Ancien contrat ${sale.contract_submission_id} non annulé chez DocuSeal :`, err),
      );
    }

    return NextResponse.json({ sale: await getSale(id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur";
    if (message === "Accès non autorisé") return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
