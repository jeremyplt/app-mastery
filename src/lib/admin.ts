import { getSessionEmail } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase";

export const ADMIN_EMAIL = "jeremypltpro@gmail.com";

// closer : comme un membre, avec en plus ses ventes et ses commissions.
// coach : un closer qui suit aussi les élèves (fiches, planning, WhatsApp en
// lecture, questions). L'argent (factures, compta, chiffre d'affaires,
// commissions des autres) et les ressentis restent au propriétaire.
export type AdminRole = "owner" | "member" | "closer" | "coach";
const ROLES: AdminRole[] = ["owner", "member", "closer", "coach"];

// Ses propres ventes et commissions : closer et coach.
export const hasOwnSales = (role: AdminRole | null) => role === "closer" || role === "coach";
// Fiches élèves, planning, WhatsApp, questions : propriétaire et coach.
export const canCoach = (role: AdminRole | null) => role === "owner" || role === "coach";

// Vérifie si un email fait partie de l'équipe admin (table admin_users).
export async function getRoleForEmail(
  email: string | null
): Promise<AdminRole | null> {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  // L'owner historique garde toujours son accès, même si la table est vide.
  if (normalized === ADMIN_EMAIL) return "owner";

  try {
    const supabase = getAdminClient();
    const { data } = await supabase
      .from("admin_users")
      .select("role")
      .eq("email", normalized)
      .maybeSingle();
    if (ROLES.includes(data?.role)) return data!.role as AdminRole;
    return null;
  } catch {
    return null;
  }
}

export async function getAdminRole(): Promise<AdminRole | null> {
  const email = await getSessionEmail();
  return getRoleForEmail(email);
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdminRole()) !== null;
}

export async function requireAdmin(): Promise<void> {
  const role = await getAdminRole();
  if (!role) throw new Error("Accès non autorisé");
}

export async function requireOwner(): Promise<void> {
  const role = await getAdminRole();
  if (role !== "owner") throw new Error("Accès non autorisé");
}

export async function requireCoach(): Promise<AdminRole> {
  const role = await getAdminRole();
  if (!canCoach(role)) throw new Error("Accès non autorisé");
  return role!;
}

// Une vente : le propriétaire a accès à toutes, le reste de l'équipe (closers)
// seulement aux siennes. Les montants des autres ventes, c'est le chiffre
// d'affaires : réservé au propriétaire.
export async function requireSaleAccess(saleId: string): Promise<AdminRole> {
  const role = await getAdminRole();
  if (!role) throw new Error("Accès non autorisé");
  if (role !== "owner") {
    const me = (await getSessionEmail())?.trim().toLowerCase() ?? "";
    const { data } = await getAdminClient().from("sales").select("id").eq("id", saleId).eq("closer_email", me).maybeSingle();
    if (!me || !data) throw new Error("Accès non autorisé");
  }
  return role;
}
