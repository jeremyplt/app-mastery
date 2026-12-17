import { SignJWT } from "jose";

// Espace des élèves (site appmastery, projet ../appmastery). L'admin lit le
// résumé de chaque élève et ouvre son espace avec un jeton de 2 minutes.
// Les deux sites partagent ADMIN_LINK_SECRET.
export const ESPACE_URL = process.env.ESPACE_URL ?? "https://appmastery.vercel.app";

export type EspaceCheckin = {
  week_start: string;
  revenue: number | null;
  downloads: number | null;
  contents_posted: number | null;
  best_views: number | null;
  win: string | null;
  blocker: string | null;
};

export type EspaceResume = {
  id: string;
  step: { n: number; title: string } | null;
  tasksDone: number;
  tasksTotal: number;
  iaQuestions: number;
  iaPending?: number;
  iaActions?: { id: string; text: string; done: boolean; at: string | null }[];
  iaLast: {
    content: string; created_at: string; id?: string | null; answer?: string | null;
    feedback?: "utile" | "bloque" | null; coachReply?: string | null; reviewedAt?: string | null;
  }[];
  lastSeen: string | null;
  checkins: EspaceCheckin[];
};

export async function fetchEspaceResumes(id?: string): Promise<EspaceResume[]> {
  const secret = process.env.ADMIN_LINK_SECRET;
  if (!secret) return [];
  const res = await fetch(`${ESPACE_URL}/api/equipe/resume${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
    headers: { authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Espace élève : ${res.status}`);
  return (await res.json()).resumes ?? [];
}

export async function espaceViewLink(email: string, studentId: string): Promise<string> {
  const token = await new SignJWT({ email, student: studentId, kind: "admin-view" })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("2m")
    .sign(new TextEncoder().encode(process.env.ADMIN_LINK_SECRET ?? ""));
  return `${ESPACE_URL}/api/auth/admin?t=${token}`;
}
