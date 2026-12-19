// Demandes de retour, formats, documents et annonces de l'espace élève
// (site ../appmastery), traités depuis /admin/retours et la fiche de l'élève.
export type Lien = { label: string; url: string };
export type EleveCourt = { id: string; name: string; app: string | null };

export type Demande = {
  id: string; student_id: string; type: "app" | "contenu" | "question"; message: string; liens: Lien[]; chiffres: string | null; acces: string | null;
  format_id: string | null; statut: "recue" | "en_cours" | "envoyee"; brouillon: string | null; points: string[] | null; brouillon_le: string | null;
  reponse: string | null; document_id: string | null; repondu_par: string | null; reponse_le: string | null; lue_le: string | null; created_at: string;
};
export type PostSuivi = { id: string; format_id: string; url: string; plateforme: string; vues: number | null; likes: number | null; legende: string | null; publie_le: string | null; created_at: string };
export type FormatSuivi = {
  id: string; student_id: string; nom: string; reference_url: string | null; ajoute_par: string; statut: "en_cours" | "garde" | "a_changer" | "arrete";
  bilan: string | null; bilan_brouillon: string | null; bilan_le: string | null; bilan_posts: number | null; avis: string | null; avis_le: string | null; created_at: string; posts: PostSuivi[];
};
export type DocumentSuivi = { id: string; student_id: string; titre: string; url: string | null; fichier: string | null; origine: string; visible: boolean; envoye_le: string };
export type Annonce = {
  id: string; genre: "bienvenue" | "annonce"; titre: string; texte: string; video_url: string | null; lien_url: string | null; lien_label: string | null;
  publiee_le: string | null; created_at: string; vues?: number;
};

export const estId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
export const texte = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function lienHttps(v: unknown): string | null {
  const s = texte(v, 1000);
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    if (u.protocol === "http:") u.protocol = "https:";
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username ? u.href : null;
  } catch {
    return null;
  }
}
