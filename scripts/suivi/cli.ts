// Espace élèves : un brouillon pour chaque demande de retour. Rien n'est jamais
// envoyé à un élève.
//   run    prépare les brouillons
//   essai  prépare sans rien enregistrer et affiche le résultat
//          (--mac : avec la session Claude Code du Mac)
import { createClient } from "@supabase/supabase-js";
import { preparer } from "@/lib/suivi/brouillons";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });

async function main() {
  const cmd = process.argv[2];
  if (cmd === "essai") return preparer(db, { simulation: true, max: 2, localLogin: process.argv.includes("--mac") });
  if (cmd !== "run") throw new Error("Commandes : run, essai");
  const { demandes, echecs } = await preparer(db);
  return { demandes, echecs };
}

main().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
