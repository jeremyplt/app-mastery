// Espace élèves : vues des posts, brouillons des demandes de retour et analyses
// des formats. Rien n'est jamais envoyé à un élève.
//   run      relève les vues dues puis prépare brouillons et analyses
//   releves  relève seulement les vues
//   essai    prépare sans rien enregistrer et affiche le résultat
//            (--mac : avec la session Claude Code du Mac)
import { createClient } from "@supabase/supabase-js";
import { preparer } from "@/lib/suivi/brouillons";
import { releverPosts } from "@/lib/suivi/releves";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });
const youtubeKey = process.env.YOUTUBE_API_KEY;

async function main() {
  const cmd = process.argv[2];
  if (cmd === "releves") return releverPosts(db, { youtubeKey });
  if (cmd === "essai") return preparer(db, { simulation: true, max: 2, localLogin: process.argv.includes("--mac") });
  if (cmd !== "run") throw new Error("Commandes : run, releves, essai");
  const vues = await releverPosts(db, { youtubeKey });
  const { demandes, formats, echecs } = await preparer(db);
  return { vues, prepares: { demandes, formats, echecs } };
}

main().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
