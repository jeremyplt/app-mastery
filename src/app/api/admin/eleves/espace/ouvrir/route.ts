import { NextRequest, NextResponse } from "next/server";
import { requireCoach } from "@/lib/admin";
import { getSessionEmail } from "@/lib/auth";
import { espaceViewLink } from "@/lib/espace";

// « Voir son espace » : ouvre l'espace de l'élève tel qu'il le voit.
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  try {
    await requireCoach();
    const email = await getSessionEmail();
    if (!email || !/^[0-9a-f-]{36}$/.test(id)) throw new Error();
    return NextResponse.redirect(await espaceViewLink(email, id));
  } catch {
    return NextResponse.redirect(new URL("/admin/eleves", req.url));
  }
}
