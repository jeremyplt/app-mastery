// Relevé des vues des posts des élèves (espace_posts), lancé par le serveur.
// TikTok : tikwm, puis yt-dlp. YouTube : API officielle. Instagram ne donne pas
// les vues : on lit seulement la légende et les likes, l'élève écrit ses vues.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";

const run = promisify(execFile);
const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
const JAMAIS = "9999-12-31T00:00:00Z";
export const MAX_ESSAIS = 5;

type Post = { id: string; cle: string; url: string; plateforme: "tiktok" | "instagram" | "youtube"; vues: number | null; source: string | null; publie_le: string | null; created_at: string; essais: number };
type Lu = { vues: number | null; likes: number | null; commentaires: number | null; partages: number | null; legende: string | null; publie_le: string | null; cle?: string; url?: string };

const nombre = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};
const court = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null);

// Un post récent bouge vite, un vieux post presque plus.
export function prochainReleve(p: Pick<Post, "plateforme" | "publie_le" | "created_at">, now: number): string {
  if (p.plateforme === "instagram") return JAMAIS;
  const age = now - Date.parse(p.publie_le ?? p.created_at);
  const dans = age < 7 * JOUR ? 12 * HEURE : age < 30 * JOUR ? JOUR : age < 90 * JOUR ? 7 * JOUR : null;
  return dans ? new Date(now + dans).toISOString() : JAMAIS;
}

// Après un échec : 1 h, 2 h, 4 h, 8 h, puis on laisse l'élève écrire ses vues.
export const apresEchec = (essais: number, now: number) => (essais >= MAX_ESSAIS ? JAMAIS : new Date(now + 2 ** (essais - 1) * HEURE).toISOString());

export function lireTikwm(raw: unknown): Lu | null {
  const r = raw as { code?: number; data?: Record<string, unknown> & { author?: { unique_id?: string } } } | null;
  const d = r?.data;
  const vues = nombre(d?.play_count);
  if (r?.code !== 0 || !d || vues === null) return null;
  const id = typeof d.id === "string" && /^\d{8,25}$/.test(d.id) ? d.id : null;
  const compte = d.author?.unique_id;
  const photo = Array.isArray(d.images) && d.images.length > 0;
  return {
    vues, likes: nombre(d.digg_count), commentaires: nombre(d.comment_count), partages: nombre(d.share_count), legende: court(d.title),
    publie_le: typeof d.create_time === "number" ? new Date(d.create_time * 1000).toISOString() : null,
    ...(id && compte && /^[\w.]+$/.test(compte) ? { cle: `tiktok:${id}`, url: `https://www.tiktok.com/@${compte}/${photo ? "photo" : "video"}/${id}` } : {}),
  };
}

export function lireYtdlp(raw: unknown): Lu {
  const d = raw as Record<string, unknown>;
  return {
    vues: nombre(d.view_count), likes: nombre(d.like_count), commentaires: nombre(d.comment_count), partages: nombre(d.repost_count), legende: court(d.description) ?? court(d.title),
    publie_le: typeof d.timestamp === "number" ? new Date(d.timestamp * 1000).toISOString() : null,
  };
}

async function ytdlp(url: string): Promise<Lu | null> {
  try {
    const { stdout } = await run("yt-dlp", ["-j", "--skip-download", "--no-warnings", "--no-playlist", "--", url], { timeout: 45_000, maxBuffer: 20 * 1024 * 1024 });
    return lireYtdlp(JSON.parse(stdout.split("\n")[0]));
  } catch {
    return null;
  }
}

async function tiktok(url: string): Promise<Lu | null> {
  try {
    const res = await fetch(`https://www.tikwm.com/api/?hd=0&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "Mozilla/5.0" } });
    const lu = lireTikwm(await res.json());
    if (lu) return lu;
  } catch {
    // On essaie l'autre lecture.
  }
  const lu = /\/photo\//.test(url) ? null : await ytdlp(url);
  return lu?.vues == null ? null : lu;
}

async function youtube(ids: string[], key: string): Promise<Map<string, Lu>> {
  const out = new Map<string, Lu>();
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: "statistics,snippet", id: ids.join(","), key })}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return out;
  const { items = [] } = (await res.json()) as { items?: { id: string; statistics?: Record<string, string>; snippet?: { title?: string; publishedAt?: string } }[] };
  for (const v of items) {
    out.set(v.id, { vues: nombre(v.statistics?.viewCount), likes: nombre(v.statistics?.likeCount), commentaires: nombre(v.statistics?.commentCount), partages: null, legende: court(v.snippet?.title), publie_le: v.snippet?.publishedAt ?? null });
  }
  return out;
}

export async function releverPosts(db: SupabaseClient, opts: { youtubeKey?: string; max?: number } = {}) {
  const { data, error } = await db.from("espace_posts")
    .select("id, cle, url, plateforme, vues, source, publie_le, created_at, essais")
    .lte("prochain_releve", new Date().toISOString()).order("prochain_releve").limit(opts.max ?? 40);
  if (error) throw new Error(error.message);
  const posts = (data ?? []) as Post[];
  const bilan = { lus: 0, echecs: 0 };

  const ecrire = async (p: Post, lu: Lu | null) => {
    const now = Date.now();
    if (!lu) {
      bilan.echecs++;
      const { error: e } = await db.from("espace_posts").update({ essais: p.essais + 1, prochain_releve: apresEchec(p.essais + 1, now) }).eq("id", p.id);
      if (e) throw new Error(e.message);
      return;
    }
    const { vues, cle, url, ...reste } = lu;
    const maj: Record<string, unknown> = { ...Object.fromEntries(Object.entries(reste).filter(([, v]) => v !== null)), essais: 0, prochain_releve: prochainReleve({ ...p, publie_le: lu.publie_le ?? p.publie_le }, now) };
    if (vues !== null) Object.assign(maj, { vues, source: "auto", releve_le: new Date(now).toISOString() });
    let { error: e } = await db.from("espace_posts").update({ ...maj, ...(cle && url ? { cle, url } : {}) }).eq("id", p.id);
    // Le même post est déjà dans la liste sous son lien complet : on garde les
    // deux lignes telles quelles plutôt que d'en supprimer une à sa place.
    if (e?.code === "23505") ({ error: e } = await db.from("espace_posts").update(maj).eq("id", p.id));
    if (e) throw new Error(e.message);
    bilan.lus++;
  };

  for (const p of posts.filter((x) => x.plateforme === "tiktok")) {
    await ecrire(p, await tiktok(p.url));
    await new Promise((r) => setTimeout(r, 1100));
  }
  const yt = posts.filter((x) => x.plateforme === "youtube");
  if (yt.length && opts.youtubeKey) {
    const lus = await youtube(yt.map((p) => p.cle.slice("youtube:".length)), opts.youtubeKey).catch(() => new Map<string, Lu>());
    for (const p of yt) await ecrire(p, lus.get(p.cle.slice("youtube:".length)) ?? null);
  }
  for (const p of posts.filter((x) => x.plateforme === "instagram")) await ecrire(p, await ytdlp(p.url));
  return bilan;
}
