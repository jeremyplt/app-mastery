// Bilan d'un format : même règle que dans l'espace élève
// (../appmastery/src/lib/posts.ts). Les deux doivent rester identiques.
export const POSTS_POUR_JUGER = 10;
export const VUES_QUI_MARCHENT = 10_000;
const DEUX_JOURS = 2 * 86_400_000;

export type PostVu = { id: string; vues: number | null; date: string };
export type Bilan = {
  total: number; lus: number; reste: number; meilleur: string | null; mediane: number | null; qui_marchent: number;
  etat: "en_cours" | "vues_manquantes" | "trop_tot" | "marche" | "ne_marche_pas";
};

export function bilan(posts: PostVu[], now = Date.now()): Bilan {
  const lus = posts.filter((p): p is PostVu & { vues: number } => p.vues !== null).sort((a, b) => b.vues - a.vues);
  const m = lus.length;
  const mediane = !m ? null : m % 2 ? lus[(m - 1) / 2].vues : Math.round((lus[m / 2 - 1].vues + lus[m / 2].vues) / 2);
  const qui_marchent = lus.filter((p) => p.vues >= VUES_QUI_MARCHENT).length;
  const murs = lus.filter((p) => now - Date.parse(p.date) >= DEUX_JOURS).length;
  const reste = Math.max(0, POSTS_POUR_JUGER - posts.length);
  const etat = reste ? "en_cours" : qui_marchent ? "marche" : m < POSTS_POUR_JUGER ? "vues_manquantes" : murs < POSTS_POUR_JUGER ? "trop_tot" : "ne_marche_pas";
  return { total: posts.length, lus: m, reste, meilleur: lus[0]?.id ?? null, mediane, qui_marchent, etat };
}
