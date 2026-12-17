// Texte du contrat "Pack Incubateur App Mastery", généré pour chaque vente.
//
// Le contrat suit exactement les modalités de la vente : prix total, nombre
// d'échéances, montant et date de chaque échéance. Plus de modèle DocuSeal
// figé par prix ou par nombre de paiements : le site envoie ce HTML à DocuSeal,
// qui en fait le PDF à signer.
//
// Le texte reprend mot pour mot les modèles 1x et 3x signés jusqu'en déc. 2026
// (balises de champs DocuSeal comprises : <text-field>, <select-field>...).
// Les infos de facturation gardent les mêmes noms de champs (BILLING_FIELDS),
// que le site relit une fois le contrat signé.

import { SIGNATURE_JEREMY } from "./signature-jeremy";

export type ContractPayment = { amount: number; due_date: string }; // "2027-01-05"

export type ContractDocInput = {
  fullName: string;
  payments: ContractPayment[]; // dans l'ordre des échéances
  startDate?: string | null;
  today: string; // jour d'envoi (heure de Paris), "2026-12-16"
};

// ---------- Nombres et dates en français ----------

const UNITS = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf",
];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

// 0 à 99. `invariable` : "quatre-vingt" sans s devant "mille".
function under100(n: number, invariable = false): string {
  if (n < 20) return UNITS[n];
  if (n < 70) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    if (u === 0) return TENS[t];
    return u === 1 ? `${TENS[t]} et un` : `${TENS[t]}-${UNITS[u]}`;
  }
  if (n < 80) return n === 71 ? "soixante et onze" : `soixante-${UNITS[n - 60]}`;
  if (n === 80) return invariable ? "quatre-vingt" : "quatre-vingts";
  return `quatre-vingt-${UNITS[n - 80]}`;
}

// 0 à 999.
function under1000(n: number, invariable = false): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h === 0) return under100(r, invariable);
  const cent = h === 1 ? "cent" : `${UNITS[h]} ${r === 0 && !invariable ? "cents" : "cent"}`;
  return r === 0 ? cent : `${cent} ${under100(r, invariable)}`;
}

// Entier en toutes lettres (orthographe traditionnelle), jusqu'à 999 999.
export function enLettres(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) throw new Error(`Nombre hors limites : ${n}`);
  const k = Math.floor(n / 1000);
  const r = n % 1000;
  if (k === 0) return under1000(r);
  const mille = k === 1 ? "mille" : `${under1000(k, true)} mille`;
  return r === 0 ? mille : `${mille} ${under1000(r)}`;
}

const NBSP = " ";

// 3000 → "3 000", 1333.33 → "1 333,33"
export function chiffres(amount: number): string {
  const cents = Math.round(amount * 100);
  const int = Math.floor(cents / 100);
  const dec = cents % 100;
  const grouped = String(int).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return dec ? `${grouped},${String(dec).padStart(2, "0")}` : grouped;
}

function lettresMontant(amount: number): string {
  const cents = Math.round(amount * 100);
  const int = Math.floor(cents / 100);
  const dec = cents % 100;
  const euros = `${enLettres(int)} euro${int > 1 ? "s" : ""}`;
  return dec ? `${euros} et ${enLettres(dec)} centime${dec > 1 ? "s" : ""}` : euros;
}

// "3 000 euros (trois mille euros)"
export function prixChiffresLettres(amount: number): string {
  return `${chiffres(amount)} euros (${lettresMontant(amount)})`;
}

// "mille (1 000) euros", ou avec centimes "mille euros et cinquante centimes (1 000,50 euros)"
export function prixLettresChiffres(amount: number): string {
  const cents = Math.round(amount * 100);
  if (cents % 100 === 0) return `${enLettres(cents / 100)} (${chiffres(amount)}) euros`;
  return `${lettresMontant(amount)} (${chiffres(amount)} euros)`;
}

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

// "2027-01-05" → "5 janvier 2027", "2027-02-01" → "1er février 2027"
export function dateLongue(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MONTHS[m - 1]} ${y}`;
}

const ORDINAUX = [
  "première", "deuxième", "troisième", "quatrième", "cinquième", "sixième",
  "septième", "huitième", "neuvième", "dixième", "onzième", "douzième",
];

// ---------- HTML ----------

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Espaces insécables de la typographie française (guillemets, deux-points...).
function typo(html: string): string {
  return html
    .replace(/« /g, `«${NBSP}`)
    .replace(/ »/g, `${NBSP}»`)
    .replace(/ ([:;?!%€])/g, `${NBSP}$1`);
}

const ROLE = "Client";

function field(tag: string, name: string, width: number, attrs = ""): string {
  return `<${tag} name="${esc(name)}" role="${ROLE}" ${attrs} style="width: ${width}px; height: 16px; display: inline-block; vertical-align: bottom;"></${tag}>`;
}

const SOCIETE = 'condition="Statut:Société"';

const BANK = `<p class="tight">Titulaire : SDG STUDIO SARL-S<br>
IBAN : LT60 3250 0416 6587 0585<br>
BIC : REVOLT21<br>
BIC intermédiaire (virements émis hors Espace Économique Européen) : CHASDEFX</p>`;

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Carlito:ital,wght@0,400;0,700;1,400&display=swap');
body { font-family: Carlito, Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.3; color: #000; }
h1 { font-size: 14pt; text-align: center; margin: 0 0 4px; }
.sub { text-align: center; font-style: italic; margin: 0 0 18px; }
h2 { font-size: 12pt; text-align: center; margin: 26px 0 12px; break-after: avoid; page-break-after: avoid; }
h3 { font-size: 12pt; margin: 16px 0 6px; break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 7px; text-align: justify; }
p.tight { margin: 0 0 4px; text-align: left; }
p.line { margin: 0 0 8px; text-align: left; }
ul, ol { margin: 0 0 7px; padding-left: 28px; }
li { margin: 0 0 4px; text-align: justify; }
table.ech { width: 100%; border-collapse: collapse; margin: 4px 0 12px; break-inside: avoid; page-break-inside: avoid; }
table.ech th, table.ech td { border: 1px solid #000; padding: 4px 6px; text-align: left; vertical-align: top; font-size: 10.5pt; }
table.ech th { background: #e8e8e8; }
table.sign { width: 100%; margin-top: 26px; break-inside: avoid; page-break-inside: avoid; }
table.sign td { width: 50%; vertical-align: top; padding: 0 8px; }
table.sign p { text-align: left; margin: 0 0 6px; }
table.sign img.sig { display: block; width: 140px; height: auto; margin: 2px 0 0 10px; }
`;

export function contractHtml(input: ContractDocInput): { title: string; html: string } {
  const payments = input.payments;
  const n = payments.length;
  if (n < 1) throw new Error("Aucune échéance dans la vente");
  if (payments.some((p) => !(p.amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(p.due_date))) {
    throw new Error("Chaque échéance doit avoir un montant et une date");
  }
  const total = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const multi = n > 1;
  const nLettres = enLettres(n);
  const atSignature = (p: ContractPayment) => p.due_date <= input.today;

  const title = multi
    ? `Contrat App Mastery – ${chiffres(total)} € en ${n} fois`
    : `Contrat App Mastery – ${chiffres(total)} € en 1 fois`;

  // Article 8, phrase sur les modalités.
  let modalites: string;
  if (!multi) {
    const quand = atSignature(payments[0])
      ? "comptant, en une seule fois, à la signature du présent contrat"
      : `en une seule fois, au plus tard le ${dateLongue(payments[0].due_date)}`;
    modalites = `<p>Le prix est payable ${quand}, par virement bancaire sur le compte suivant, en indiquant en référence : « App Mastery – (nom et prénom du Client) » :</p>
${BANK}`;
  } else {
    const equal = payments.every((p) => Math.round(p.amount * 100) === Math.round(payments[0].amount * 100));
    let detail: string;
    if (equal) {
      detail = `en ${nLettres} (${n}) échéances de ${prixLettresChiffres(payments[0].amount)} chacune`;
    } else {
      const parts = payments.map((p, i) => {
        const rang = n === 2 && i === 1 ? "seconde" : ORDINAUX[i];
        return `la ${rang} de ${prixLettresChiffres(p.amount)}`;
      });
      const list = parts.length === 2 ? parts.join(" et ") : `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`;
      detail = `en ${nLettres} (${n}) échéances, ${list}`;
    }
    modalites = `<p>Le prix est payable ${detail}, selon l'échéancier détaillé à la Partie III du présent document, laquelle définit les modalités de règlement (coordonnées bancaires, dates d'exigibilité, conséquences d'un impayé).</p>`;
  }

  const dateDebut = input.startDate
    ? field("text-field", "Date de début", 200, 'readonly="true"')
    : "à la date de signature du présent contrat";

  const rows = payments
    .map((p, i) => {
      const quand = i === 0 && atSignature(p) ? "À la signature" : dateLongue(p.due_date);
      return `<tr><td>${i + 1}${i === 0 ? "ère" : "ème"} échéance</td><td>${quand}</td><td>${chiffres(p.amount)} €</td><td></td></tr>`;
    })
    .join("\n");

  const partie3 = multi
    ? `
<h2>PARTIE III – RECONNAISSANCE DE DETTE ET ÉCHÉANCIER DE PAIEMENT</h2>
<h3>Article 29 – Objet</h3>
<p>Le présent document a pour objet de formaliser l'engagement de paiement du Client au titre de la prestation de conseil et d'audit « App Mastery » objet de la Partie I du présent document.</p>
<p>Le prix est réglé en ${nLettres} (${n}) échéances, selon les modalités définies ci-après. Ce règlement est consenti à titre commercial et ne constitue en aucun cas une opération de crédit.</p>
<h3>Article 30 – Montant total dû</h3>
<p>Le Client reconnaît devoir au Prestataire la somme totale de ${prixChiffresLettres(total)}, correspondant au prix de l'offre « Prestation de conseil et d'audit, Incubateur App Mastery ».</p>
<p>Aucune majoration, aucun intérêt ni aucun frais ne s'ajoute au prix de ${chiffres(total)} euros.</p>
<h3>Article 31 – Échéancier de paiement</h3>
<p>Le Client s'engage irrévocablement à régler la somme visée à l'article 30 selon l'échéancier suivant :</p>
<table class="ech">
<tr><th>Échéance</th><th>Date d'exigibilité</th><th>Montant</th><th>Statut</th></tr>
${rows}
</table>
<p>Chaque échéance est exigible de plein droit à la date indiquée, sans qu'aucune mise en demeure préalable ne soit nécessaire.</p>
<h3>Article 32 – Moyens de paiement</h3>
<p>Les règlements s'effectuent par virement bancaire sur le compte suivant, en indiquant en référence : « App Mastery – (nom et prénom du Client) » :</p>
${BANK}
<p>La date de paiement s'entend de la date de réception effective des fonds par le Prestataire.</p>
<h3>Article 33 – Déchéance du terme</h3>
<p>À défaut de paiement d'une seule échéance à sa date d'exigibilité, et huit (8) jours calendaires après l'envoi d'une mise en demeure par courrier électronique avec accusé de réception demeurée infructueuse, la totalité des sommes restant dues deviendra immédiatement exigible de plein droit, sans autre formalité.</p>
<h3>Article 34 – Pénalités de retard</h3>
<p>Toute somme non réglée à son échéance porte intérêt de plein droit au taux d'intérêt légal en vigueur, majoré des frais bancaires éventuels occasionnés par le rejet du paiement. En outre, une indemnité forfaitaire de dix pour cent (10 %) des sommes restant dues pourra être appliquée à titre de clause pénale, sans préjudice de tous dommages et intérêts complémentaires.</p>
<h3>Article 35 – Suspension de l'accès au programme</h3>
<p>En cas d'échéance impayée, le Prestataire se réserve le droit de suspendre l'accès du Client à la prestation de conseil (sessions et suivi de conseil, ressources en ligne, communauté et supports associés) jusqu'à complète régularisation. Cette suspension ne libère pas le Client de son obligation de paiement et ne prolonge pas la durée de la mission.</p>
<h3>Article 36 – Reconnaissance de dette</h3>
<p>Le Client reconnaît expressément que le présent document vaut reconnaissance de dette au sens des dispositions légales applicables. Il reconnaît que son engagement de paiement est ferme, définitif et irrévocable, et qu'il ne saurait être suspendu ou réduit au motif d'une utilisation partielle ou d'un abandon volontaire du programme de sa part.</p>
<h3>Article 37 – Articulation avec la Partie I</h3>
<p>Le présent échéancier complète la Partie I du présent document, laquelle demeure pleinement applicable, notamment en ce qui concerne les modalités d'exécution des prestations, le droit de rétractation éventuel et les garanties. En cas de contradiction, les stipulations de la présente Partie III prévalent pour ce qui concerne les modalités de paiement.</p>`
    : "";

  const body = `
<h1>${multi ? "CONTRAT DE CONSEIL ET D'AUDIT, GARANTIE COMMERCIALE ET ÉCHÉANCIER DE PAIEMENT" : "CONTRAT DE CONSEIL, D'AUDIT ET GARANTIE COMMERCIALE"}</h1>
<p class="sub">Incubateur App Mastery – ${multi ? `Paiement en ${nLettres} échéances` : "Paiement comptant"}</p>

<p class="tight"><b>ENTRE LES SOUSSIGNÉS :</b></p>
<p class="tight"><b>SDG STUDIO SARL-S</b><br>
Société à responsabilité limitée simplifiée de droit luxembourgeois, au capital de 3 000 euros<br>
RCS Luxembourg : B310735 – Autorisation d'établissement n° 10198095<br>
Siège social : 44 Rue de l'Industrie, L-8069 Strassen, Luxembourg<br>
Représentée par : Monsieur Jeremy PITAULT, gérant</p>
<p><i>Ci-après dénommée « le Prestataire »,</i></p>
<p class="tight"><b>ET :</b></p>
<p><i>Les informations ci-dessous sont remplies par le Client. Elles servent à établir ses factures : il s'engage à ce qu'elles soient exactes et complètes.</i></p>
<p class="line"><b>Nom et prénom :</b> ${field("text-field", "Nom et prénom", 300, 'readonly="true"')}</p>
<p class="line">Email : ${field("text-field", "Email", 300, 'readonly="true"')}</p>
<p class="line">Téléphone : ${field("text-field", "Téléphone", 260)}</p>
<p class="line">Adresse postale : ${field("text-field", "Adresse postale", 320)}</p>
<p class="line">Code postal : ${field("text-field", "Code postal", 200)}</p>
<p class="line">Ville : ${field("text-field", "Ville", 260)}</p>
<p class="line">Pays : ${field("text-field", "Pays", 260)}</p>
<p class="line">Le Client signe en tant que : ${field("select-field", "Statut", 240, 'options="Particulier,Société"')}</p>
<p><i>Uniquement si le Client agit pour le compte d'une société (les factures sont alors établies au nom de la société) :</i></p>
<p class="line">Dénomination sociale : ${field("text-field", "Dénomination sociale", 320, SOCIETE)}</p>
<p class="line">Forme juridique : ${field("text-field", "Forme juridique", 300, SOCIETE)}</p>
<p class="line">Numéro d'immatriculation (SIREN/RCS) : ${field("text-field", "Immatriculation", 280, SOCIETE)}</p>
<p class="line">Adresse du siège social : ${field("text-field", "Adresse du siège", 320, SOCIETE)}</p>
<p class="line">Numéro de TVA intracommunautaire : ${field("text-field", "N° de TVA", 260, `required="false" ${SOCIETE}`)}</p>
<p class="line">Qualité du signataire : ${field("text-field", "Qualité du signataire", 300, SOCIETE)}</p>
<p><i>Ci-après dénommé(e) « le Client »,</i></p>
<p><b>Il a été convenu ce qui suit :</b></p>

<h2>PARTIE I – CONTRAT DE CONSEIL ET D'AUDIT</h2>
<h3>Article 1 – Objet</h3>
<p>Le présent contrat a pour objet une prestation de conseil et d'audit personnalisés, dénommée « App Mastery » (ci-après « la mission » ou « le programme »), fournie par le Prestataire au Client sur son projet d'application mobile, dans les conditions définies ci-après.</p>
<p>Si le Client dispose déjà d'une application, le Prestataire en réalise l'audit (fiche store, parcours d'inscription, paywall, monétisation, acquisition) et lui remet des recommandations et un plan d'action pour l'améliorer et la développer.</p>
<p>Si le Client n'a pas encore d'application, le Prestataire le conseille sur la création de son projet : étude de marché, choix et validation de l'idée, analyse de la concurrence, positionnement, direction à prendre, modèle de monétisation et stratégie de lancement. Il lui remet un plan d'action, puis audite l'application au fil de sa construction et de sa publication.</p>
<p>Les ressources en ligne mises à la disposition du Client (vidéos, modèles, documents de référence et communauté) sont un support accessoire de cette prestation de conseil. Elles n'en constituent pas l'objet principal.</p>
<p>La prestation est une mission de conseil : le Client demeure seul maître d'œuvre et seul responsable de son projet, de son application et de ses décisions.</p>

<h3>Article 2 – Durée et calendrier</h3>
<p>La mission de conseil est conclue pour une durée ferme de trois (3) mois consécutifs, courant à compter de la Date de Début définie ci-dessous. À défaut de Date de Début indiquée, celle-ci correspond à la date de signature du présent contrat.</p>
<p class="line"><b>Date de Début de la mission :</b> ${dateDebut}</p>
<p>La durée de la mission est continue et insécable. Elle ne peut être ni suspendue, ni mise en pause, ni interrompue, ni reportée, ni prolongée, pour quelque motif que ce soit imputable au Client, en ce compris notamment : indisponibilité, congés, maladie, surcharge professionnelle, difficultés personnelles ou retard dans l'avancement du projet. Toute période non utilisée par le Client est définitivement perdue et ne donne droit à aucun remboursement, avoir ou compensation.</p>
<p>Le Client déclare avoir vérifié, avant la signature, sa disponibilité pour s'investir activement pendant toute la durée de la mission.</p>

<h3>Article 3 – Contenu des prestations</h3>
<p>La prestation comprend, pendant la durée définie à l'article 2 :</p>
<ul>
<li>Un audit personnalisé de l'application du Client ou, si le Client n'a pas encore d'application, une étude de son marché et de son projet (idée, cible, concurrence, positionnement, monétisation), restitués par écrit, en vidéo ou lors d'un appel ;</li>
<li>Un plan d'action personnalisé, mis à jour au fil de l'avancement du projet ;</li>
<li>Des sessions de conseil individuelles dont le format (appel visio, appel audio, vidéo enregistrée, message vocal ou réponse écrite) et la fréquence sont déterminés par le Prestataire en fonction des besoins réels du projet, l'objectif étant l'efficacité et non le volume d'appels. Le programme inclut au minimum un appel de démarrage (kick-off) et un appel de clôture ;</li>
<li>Un suivi de conseil individuel à distance par messagerie (WhatsApp ou canal équivalent), assuré six (6) jours sur sept, hors dimanches et jours fériés, avec réponse dans un délai raisonnable ;</li>
<li>Des recommandations personnalisées portant sur la création, le développement, la publication, la monétisation et la promotion de l'application du Client ;</li>
<li>À titre accessoire, un accès individuel aux ressources en ligne du Prestataire (vidéos, modèles et documents de référence), consenti sans limitation de durée dans les conditions de l'article 4, ainsi qu'un accès à la communauté privée en ligne du programme.</li>
</ul>
<p>Le choix du format de réponse et de suivi relève de la seule appréciation du Prestataire. Le Client ne saurait exiger un appel visio lorsque le Prestataire estime qu'une vidéo, un message vocal ou une réponse écrite permet de traiter le sujet.</p>

<h3>Article 4 – Accès aux ressources en ligne (accessoire)</h3>
<p>L'accès à la plateforme de ressources en ligne est consenti au Client à titre personnel, sans limitation de durée. Cet accès s'entend de la durée d'exploitation de la plateforme par le Prestataire, lequel se réserve le droit de faire évoluer, mettre à jour, réorganiser ou migrer les contenus et la plateforme, sous réserve de maintenir un accès à des contenus substantiellement équivalents.</p>
<p>En cas d'arrêt définitif de l'exploitation de la plateforme, le Prestataire s'efforcera, dans la mesure du raisonnable, de proposer au Client un moyen d'accès alternatif aux contenus. L'arrêt de la plateforme ne saurait ouvrir droit à remboursement des sommes versées au titre du présent contrat.</p>
<p>L'accès à la plateforme et à la communauté peut être suspendu ou résilié dans les conditions des articles 13 et 14, notamment en cas d'impayé ou de violation des règles d'utilisation.</p>

<h3>Article 5 – Prestations exclues</h3>
<p>Ne sont PAS compris dans le programme, sauf accord écrit séparé et facturation distincte :</p>
<ul>
<li>Le développement, le codage, le design ou la maintenance de l'application à la place du Client ;</li>
<li>La création de contenus (vidéos, visuels, textes publicitaires) à la place du Client ;</li>
<li>La gestion opérationnelle des campagnes publicitaires du Client sur les régies ;</li>
<li>Le budget publicitaire, les frais d'inscription aux programmes développeurs (notamment Apple Developer Program et Google Play Console), les abonnements aux outils et services tiers (hébergement, SDK, logiciels, intelligence artificielle, etc.), le matériel informatique et tout autre frais engagé par le Client pour son projet, lesquels demeurent intégralement à sa charge ;</li>
<li>Toute prestation de conseil juridique, comptable, fiscal ou réglementaire ;</li>
<li>Tout support technique d'urgence, d'astreinte ou de disponibilité 24h/24.</li>
</ul>

<h3>Article 6 – Obligations du Client</h3>
<p>Le Client s'engage à :</p>
<ul>
<li>S'investir activement et personnellement dans le programme et dans son projet pendant toute la durée de la mission ;</li>
<li>Fournir au Prestataire, de bonne foi, les informations exactes et complètes nécessaires au suivi de son projet ;</li>
<li>Mettre en œuvre les recommandations du Prestataire avec diligence ;</li>
<li>Disposer du matériel, des logiciels et de la connexion internet nécessaires au suivi du programme ;</li>
<li>Respecter les conditions d'utilisation des plateformes tierces (App Store, Google Play, régies publicitaires, réseaux sociaux) ;</li>
<li>Adopter un comportement respectueux envers le Prestataire et les autres membres de la communauté ;</li>
<li>Régler le prix du programme selon les modalités convenues.</li>
</ul>

<h3>Article 7 – Nature des obligations du Prestataire</h3>
<p>Le Prestataire est tenu à une obligation de moyens. Il s'engage à fournir les prestations décrites à l'article 3 avec sérieux, diligence et professionnalisme, conformément aux règles de l'art.</p>
<p>Le Prestataire ne garantit aucun résultat commercial, financier ou technique, en ce compris tout niveau de revenus, de téléchargements, de visibilité ou de rentabilité de l'application du Client. La réussite du projet dépend de nombreux facteurs indépendants de la volonté du Prestataire, notamment du travail du Client, de la qualité de son exécution, de son marché et de ses décisions. Les résultats présentés par le Prestataire dans sa communication (études de cas, témoignages, revenus d'applications) ne constituent pas une promesse de résultats équivalents pour le Client.</p>
<p>Seule la garantie commerciale visée à l'article 15, si elle a été souscrite, engage le Prestataire dans les conditions strictes qui y sont définies.</p>

<h3>Article 8 – Prix et modalités de paiement</h3>
<p>Offre souscrite : Prestation de conseil et d'audit, Incubateur App Mastery</p>
<p>Le prix de la prestation est de ${prixChiffresLettres(total)} toutes taxes comprises. La TVA éventuellement due, selon le statut et le pays du Client, est incluse dans ce montant.</p>
${modalites}
<p>Le prix est ferme, définitif et non remboursable, sous les seules réserves du droit de rétractation éventuellement applicable dans les conditions de l'article 9 et de la garantie commerciale visée à l'article 15.</p>
<p>L'abandon du programme par le Client, sa non-participation, son inactivité ou sa non-utilisation des prestations ne donnent droit à aucun remboursement, total ou partiel, ni à aucun avoir.${multi ? " Les échéances restent intégralement dues nonobstant tout abandon." : ""}</p>

<h3>Article 9 – Droit de rétractation</h3>
<p>Si le Client est un consommateur au sens du droit de la consommation applicable et que le contrat est conclu à distance, il dispose en principe d'un délai de rétractation de quatorze (14) jours à compter de la conclusion du contrat.</p>
<p>Le Client demande expressément que l'exécution du programme (accès à la plateforme, à la communauté et début du suivi) commence immédiatement, avant l'expiration du délai de rétractation.</p>
<p>Le Client reconnaît et accepte expressément que : (i) s'agissant de l'accès aux contenus numériques de la plateforme, il renonce à son droit de rétractation dès l'accès auxdits contenus, conformément aux dispositions applicables aux contenus numériques fournis immédiatement avec son accord ; (ii) s'agissant des prestations de services, s'il exerce son droit de rétractation après avoir demandé l'exécution immédiate, il devra payer le prix au prorata des prestations déjà fournies jusqu'à la communication de sa décision de rétractation.</p>
<p><checkbox-field name="Exécution immédiate" role="${ROLE}" required="true" style="width: 14px; height: 14px; display: inline-block; vertical-align: middle;"></checkbox-field> En cochant cette case et en signant le présent contrat, le Client demande l'exécution immédiate du programme et reconnaît que sa rétractation sera exclue pour les contenus numériques auxquels il aura accédé, et limitée au prorata pour les services déjà exécutés.</p>
<p>Si le Client contracte à titre professionnel, en lien direct avec son activité professionnelle, le droit de rétractation n'est pas applicable.</p>

<h3>Article 10 – Propriété intellectuelle</h3>
<p>L'ensemble des contenus du programme (vidéos, documents, méthodes, scripts, modèles, supports, enregistrements, contenus de la plateforme et de la communauté) est et demeure la propriété exclusive du Prestataire ou de ses concédants. Le Client bénéficie d'une licence d'utilisation strictement personnelle, non exclusive, non cessible et non transférable, aux seules fins du suivi du programme et de son projet.</p>
<p>Il est strictement interdit au Client de copier, reproduire, diffuser, publier, partager, revendre, prêter, louer ou communiquer à quelque tiers que ce soit, à titre gratuit ou onéreux, tout ou partie des contenus du programme, y compris ses identifiants d'accès. Toute violation du présent article entraîne la résiliation immédiate de l'accès dans les conditions de l'article 14 et expose le Client au paiement d'une indemnité forfaitaire de dix mille (10 000) euros par infraction constatée, à titre de clause pénale, sans préjudice de tous dommages et intérêts complémentaires et de toute action au titre de la contrefaçon.</p>
<p>L'application développée par le Client, son code, sa marque et ses contenus propres demeurent la propriété exclusive du Client.</p>

<h3>Article 11 – Enregistrement des échanges</h3>
<p>Le Client consent expressément à l'enregistrement des appels audio et visio réalisés dans le cadre du programme, ainsi qu'à la conservation des messages écrits et vocaux échangés, à des fins de suivi de la mission, d'amélioration des prestations et de preuve. Ces enregistrements et messages font foi entre les parties de la date et du contenu des échanges et des recommandations transmises.</p>

<h3>Article 12 – Témoignages et communication</h3>
<p>Le Client autorise le Prestataire à mentionner, à des fins de communication et de promotion du programme, son prénom, son témoignage et les résultats de son application (captures d'écran de revenus, évolution du projet), sur tout support. Cette autorisation est consentie à titre gratuit et pour le monde entier. Le Client peut la révoquer pour l'avenir à tout moment par email à l'adresse contact@jeremypitault.com, la révocation étant sans effet sur les utilisations déjà réalisées et les supports déjà produits ou publiés.</p>

<h3>Article 13 – Communauté et règles de conduite</h3>
<p>L'accès à la communauté privée est soumis au respect de règles de conduite élémentaires : respect des autres membres et du Prestataire, absence de dénigrement, de harcèlement, de spam, de promotion non autorisée de produits ou services tiers, et absence de partage des contenus du programme à l'extérieur.</p>
<p>En cas de manquement, le Prestataire peut, après avertissement (sauf manquement grave justifiant une mesure immédiate), suspendre ou exclure définitivement le Client de la communauté et/ou de la plateforme, sans remboursement ni indemnité, et sans que cela ne libère le Client de ses obligations de paiement.</p>

<h3>Article 14 – Résiliation</h3>
<p>Le Client ne peut résilier le contrat de manière anticipée qu'en cas de manquement grave du Prestataire à ses obligations, non réparé dans un délai de trente (30) jours suivant une mise en demeure écrite et circonstanciée.</p>
<p>Le Prestataire peut résilier le contrat de plein droit, sans remboursement des sommes déjà versées et avec exigibilité immédiate des sommes restant dues, en cas de : (i) ${multi ? "impayé non régularisé dans les conditions de l'échéancier de paiement" : "défaut de paiement du prix"} ; (ii) violation de l'article 10 (propriété intellectuelle) ; (iii) manquement grave ou répété aux règles de conduite de l'article 13 ; (iv) comportement agressif, injurieux ou déloyal envers le Prestataire ou les membres de la communauté ; (v) fraude ou fausses déclarations du Client.</p>

<h3>Article 15 – Garantie commerciale</h3>
<p>Le Client bénéficie de la garantie commerciale « 10 000 € de chiffre d'affaires en 6 mois », dont les conditions, exclusions et modalités sont définies à la Partie II du présent document, laquelle définit seule les engagements du Prestataire au titre de ladite garantie.</p>

<h3>Article 16 – Responsabilité</h3>
<p>La responsabilité du Prestataire, toutes causes confondues, est expressément limitée au montant effectivement payé par le Client au titre du présent contrat. Le Prestataire ne saurait en aucun cas être tenu responsable :</p>
<ul>
<li>Des décisions commerciales, techniques, juridiques ou financières prises par le Client, y compris sur recommandation du Prestataire, le Client demeurant seul décisionnaire ;</li>
<li>Du rejet, de la suspension ou du retrait de l'application du Client par les plateformes de distribution, ou de la suspension de ses comptes publicitaires ou de réseaux sociaux ;</li>
<li>Des pertes de revenus, pertes de données, pertes de chance, préjudices indirects ou immatériels subis par le Client ;</li>
<li>Des dysfonctionnements des outils, services et plateformes tiers utilisés par le Client ;</li>
<li>Des investissements réalisés par le Client (publicité, outils, matériel, prestataires), qui relèvent de sa seule décision et de son seul risque.</li>
</ul>

<h3>Article 17 – Force majeure</h3>
<p>Aucune partie ne saurait être tenue responsable d'un manquement à ses obligations résultant d'un cas de force majeure au sens du droit applicable. Si un cas de force majeure affectant le Prestataire dure plus de soixante (60) jours, chaque partie peut résilier le contrat, les prestations déjà fournies restant dues.</p>

<h3>Article 18 – Données personnelles</h3>
<p>Le Prestataire collecte et traite les données personnelles du Client (identité, coordonnées, échanges, enregistrements) aux fins d'exécution du présent contrat, de gestion de la relation client, de facturation et de preuve. Les données sont conservées pour la durée nécessaire à ces finalités et aux délais de prescription applicables. Conformément à la réglementation applicable, notamment le RGPD, le Client dispose d'un droit d'accès, de rectification, d'effacement, d'opposition et de portabilité, qu'il peut exercer par email à l'adresse contact@jeremypitault.com.</p>

<h3>Article 19 – Dispositions générales</h3>
<p>Le présent document, en ce compris l'ensemble de ses Parties, constitue l'intégralité de l'accord entre les parties et remplace tout échange, promesse ou déclaration antérieurs, y compris les propos tenus lors des appels de vente, qui ne sauraient engager le Prestataire au-delà des présentes.</p>
<p>Le contrat est conclu intuitu personae : le Client ne peut céder ou transférer le bénéfice du programme à un tiers sans l'accord écrit et préalable du Prestataire.</p>
<p>Si l'une quelconque des stipulations du présent contrat était déclarée nulle ou inapplicable, les autres stipulations conserveraient leur pleine validité. Le fait pour une partie de ne pas se prévaloir d'un manquement de l'autre partie ne saurait valoir renonciation à s'en prévaloir ultérieurement.</p>

<h2>PARTIE II – GARANTIE COMMERCIALE « 10 000 € DE CHIFFRE D'AFFAIRES EN 6 MOIS »</h2>
<h3>Article 20 – Objet et nature de la garantie</h3>
<p>Le présent document définit les conditions, exclusions et modalités de mise en œuvre de la garantie commerciale dite « 10 000 € de chiffre d'affaires en 6 mois » (ci-après « la Garantie »), consentie par le Prestataire au Client dans le cadre de la prestation de conseil objet de la Partie I du présent document.</p>
<p>Au titre de la Garantie, le Prestataire s'engage, si le Client n'a pas réalisé un Chiffre d'Affaires Brut d'au moins dix mille (10 000) euros avec l'Application Désignée au cours de la Période de Garantie, et sous réserve du strict respect par le Client de l'intégralité des conditions cumulatives énoncées à l'article 23, à mettre en œuvre le remède prévu à l'article 26.</p>
<p>La Garantie constitue une garantie commerciale volontaire. Elle ne constitue ni une promesse de résultat inconditionnelle, ni une garantie de revenus, ni un engagement d'investissement du Prestataire.</p>

<h3>Article 21 – Définitions</h3>
<p>« Chiffre d'Affaires Brut » : montant total des transactions générées par l'Application Désignée, avant déduction des commissions des plateformes de distribution (App Store, Google Play ou autres), des commissions des prestataires de paiement et avant remboursements clients, toutes plateformes confondues (stores d'applications et paiements web), constaté au cours de la Période de Garantie.</p>
<p>« Application Désignée » : l'application mobile unique couverte par la Garantie, à savoir la première application présentée par le Client au Prestataire dans le cadre de la mission et sur laquelle porte le travail des parties. Si le Client ne dispose d'aucune application ni d'aucun projet d'application au début de la mission, l'Application Désignée est la première application choisie d'un commun accord entre les parties au cours de la première semaine de la mission. La désignation résulte des échanges entre les parties (écrits, appels enregistrés ou messages vocaux), lesquels en font foi. La Garantie ne couvre aucun autre projet, application ou activité du Client.</p>
<p>« Période de Garantie » : période de six (6) mois calendaires courant à compter de la Date de Début définie à l'article 2. La Période de Garantie n'est ni suspendue, ni interrompue, ni prolongée, notamment en cas d'indisponibilité, de pause ou d'inactivité du Client, quelle qu'en soit la cause.</p>
<p>« Créateur de Contenu Qualifié » : créateur de contenu disposant de moins de cinquante mille (50 000) abonnés sur la plateforme concernée, dont le compte est actif (au moins une publication au cours des trente (30) derniers jours au moment de la prise de contact) et dont l'audience présente une cohérence manifeste avec la cible de l'Application Désignée, contacté selon les modalités recommandées dans le cadre du programme.</p>
<p>« Collaboration » : publication effective par un Créateur de Contenu Qualifié d'au moins un contenu présentant ou mentionnant l'Application Désignée, à la suite d'une prise de contact du Client.</p>
<p>« Contenu Organique » : publication non sponsorisée réalisée par le Client sur les réseaux sociaux à formats verticaux (Instagram/Facebook, TikTok, YouTube Shorts) faisant la promotion de l'Application Désignée.</p>
<p>« Recommandation » : toute recommandation, consigne ou correction transmise par le Prestataire au Client : (i) par écrit (email, WhatsApp, plateforme communautaire ou tout autre canal écrit convenu entre les parties) ; (ii) oralement au cours d'un appel audio ou visio faisant l'objet d'un enregistrement ; ou (iii) par message vocal accessible dans la conversation entre les parties. Le Client consent expressément à l'enregistrement des appels à des fins de preuve et de suivi de la mission. Les enregistrements d'appels et les messages vocaux conservés dans la conversation font foi, entre les parties, de la transmission, de la date et du contenu des Recommandations.</p>

<h3>Article 22 – Point de départ et durée</h3>
<p>La Période de Garantie court à compter de la Date de Début définie à l'article 2. Elle expire de plein droit six (6) mois calendaires après son point de départ, sans qu'aucune formalité ne soit nécessaire.</p>

<h3>Article 23 – Conditions cumulatives d'éligibilité</h3>
<p>Le bénéfice de la Garantie est strictement subordonné au respect par le Client de l'INTÉGRALITÉ des conditions suivantes, qui sont CUMULATIVES. Le non-respect d'une seule de ces conditions, quelle qu'elle soit, rend la Garantie caduque de plein droit, dans son intégralité, sans indemnité ni formalité :</p>
<ol>
<li>Être à jour du paiement intégral du prix de la prestation de conseil${multi ? ", en ce compris la totalité des échéances prévues à la Partie III," : ""} à la date de la demande de mise en œuvre de la Garantie.</li>
<li>Disposer d'une application fonctionnelle, intégrant un système de paiement opérationnel, pendant au moins cinq (5) mois sur les six (6) mois de la Période de Garantie.</li>
<li>Avoir publié l'Application Désignée sur au moins une plateforme de distribution (App Store ou Google Play), prête à recevoir des paiements, dans les trente (30) jours calendaires suivant le début de la Période de Garantie.</li>
<li>Avoir appliqué chaque Recommandation du Prestataire dans un délai maximum de quatorze (14) jours calendaires suivant sa transmission.</li>
<li>Avoir corrigé tout bug ou dysfonctionnement signalé, que ce soit par le Prestataire (par écrit, lors d'un appel enregistré ou par message vocal) ou par les utilisateurs de l'application, dans un délai maximum de quatorze (14) jours calendaires suivant le signalement.</li>
<li>À compter de la publication de l'Application Désignée et pour chaque mois entamé jusqu'à la fin de la Période de Garantie : avoir publié au moins quinze (15) Contenus Organiques par mois et avoir contacté au moins quinze (15) Créateurs de Contenu Qualifiés par mois.</li>
<li>Avoir répondu aux messages et sollicitations du Prestataire dans un délai maximum de soixante-douze (72) heures ouvrées pendant toute la Période de Garantie.</li>
<li>Avoir participé à au moins deux (2) appels visio au cours de la mission, dont l'appel de démarrage (kick-off) et l'appel de clôture.</li>
<li>Avoir participé à au moins trois (3) appels collectifs de conseil.</li>
<li>Avoir testé au moins deux (2) systèmes de monétisation distincts sur l'Application Désignée.</li>
<li>Avoir testé au moins deux (2) offres distinctes sur l'Application Désignée.</li>
<li>Avoir contacté au moins cent (100) Créateurs de Contenu Qualifiés au total selon les modalités recommandées dans le cadre du programme, et avoir conclu au moins dix (10) Collaborations effectives.</li>
<li>Avoir publié au moins cent (100) Contenus Organiques au total au cours de la Période de Garantie, dont au moins trente (30) vidéos montées conformément aux standards recommandés dans le programme (plusieurs plans, musique, texte à l'écran).</li>
<li>Avoir dépensé au moins trois mille (3 000) euros en publicité payante, toutes régies publicitaires confondues (notamment Meta, TikTok), répartis sur au moins quatre (4) mois distincts de la Période de Garantie, sur des campagnes conformes aux Recommandations du Prestataire, factures à l'appui.</li>
<li>Avoir correctement intégré un outil de mesure d'attribution (MMP) ou les SDK des régies publicitaires utilisées, de sorte que l'attribution des installations et des revenus soit fonctionnelle pendant toute la durée des campagnes publicitaires.</li>
<li>Avoir consacré la Période de Garantie exclusivement à l'Application Désignée : tout changement de projet, pivot substantiel ou abandon de l'Application Désignée sans accord écrit et préalable du Prestataire rend la Garantie caduque.</li>
</ol>

<h3>Article 24 – Charge de la preuve</h3>
<p>La charge de la preuve du respect de chacune des conditions énoncées à l'article 23 pèse exclusivement sur le Client. À l'appui de sa demande de mise en œuvre de la Garantie, le Client fournit un dossier complet comprenant notamment :</p>
<ul>
<li>Un accès en lecture aux consoles de distribution (App Store Connect, Google Play Console) et aux outils de suivi des revenus (notamment RevenueCat) de l'Application Désignée ;</li>
<li>Un accès en lecture à l'ensemble des comptes des régies publicitaires utilisées (Meta Ads, TikTok Ads ou autres), ainsi que les factures correspondantes ;</li>
<li>Les liens vers l'ensemble des comptes de réseaux sociaux utilisés et vers chacun des Contenus Organiques publiés ;</li>
<li>Les preuves horodatées de la totalité des prises de contact avec les Créateurs de Contenu Qualifiés (captures d'écran des messages envoyés) et des Collaborations conclues (liens vers les contenus publiés par les créateurs) ;</li>
<li>Tout autre élément raisonnablement demandé par le Prestataire pour vérifier le respect des conditions.</li>
</ul>
<p>Toute condition dont le respect n'est pas démontré par des preuves vérifiables est réputée non remplie. Le refus de fournir l'un des accès ou éléments ci-dessus rend la Garantie caduque.</p>

<h3>Article 25 – Procédure de réclamation et forclusion</h3>
<p>Sous peine de FORCLUSION, toute demande de mise en œuvre de la Garantie doit être adressée au Prestataire par email à l'adresse contact@jeremypitault.com, accompagnée du dossier de preuves complet visé à l'article 24, dans un délai de sept (7) jours calendaires suivant l'expiration de la Période de Garantie. La date de réception de l'email complet par le Prestataire fait foi.</p>
<p>Passé ce délai, la Garantie est définitivement éteinte et aucune demande ne pourra plus être formulée à ce titre.</p>
<p>Le Prestataire dispose d'un délai de trente (30) jours calendaires à compter de la réception du dossier complet pour vérifier le respect des conditions et notifier sa décision au Client par écrit. Toute demande incomplète est rejetée, le Client pouvant la compléter uniquement à l'intérieur du délai de forclusion de sept (7) jours.</p>

<h3>Article 26 – Remède</h3>
<p>Si l'ensemble des conditions de l'article 23 sont remplies et que le Chiffre d'Affaires Brut de l'Application Désignée est inférieur à dix mille (10 000) euros à l'expiration de la Période de Garantie, le Prestataire met en œuvre le remède suivant, dans cet ordre :</p>
<p>a) Prolongation gratuite de la mission pour une durée de trois (3) mois supplémentaires, aux mêmes conditions d'engagement du Client (les conditions de l'article 23 continuant de s'appliquer proportionnellement pendant cette période) ;</p>
<p>b) Si, à l'issue de cette prolongation, le Chiffre d'Affaires Brut cumulé demeure inférieur à dix mille (10 000) euros et que le Client a respecté l'ensemble de ses engagements pendant la prolongation, remboursement du montant effectivement payé par le Client au titre de la prestation de conseil, à l'exclusion de toute autre somme.</p>
<p>Le remboursement visé au b) est effectué dans un délai de soixante (60) jours calendaires suivant la constatation par le Prestataire du droit du Client à ce remboursement. Il est expressément convenu que le remède est strictement plafonné au montant effectivement payé par le Client au Prestataire : sont exclus tous intérêts, toute indemnité, tout remboursement des dépenses publicitaires, des frais d'outils, d'abonnements, de matériel ou de tout autre frais engagé par le Client, ainsi que tous dommages et intérêts, y compris au titre d'un quelconque manque à gagner.</p>

<h3>Article 27 – Exclusions</h3>
<p>La Garantie est caduque de plein droit dans les cas suivants, sans que cette liste soit limitative :</p>
<ol>
<li>Rejet, suspension ou retrait de l'Application Désignée d'une plateforme de distribution pour violation des règles de ladite plateforme imputable au Client ;</li>
<li>Suspension ou bannissement des comptes publicitaires du Client imputable à ses pratiques ;</li>
<li>Vente, cession ou transfert de l'Application Désignée, en tout ou partie, au cours de la Période de Garantie ;</li>
<li>Fraude, fausse déclaration, manipulation ou falsification des chiffres, preuves ou accès fournis par le Client ;</li>
<li>Empêchement du Client d'exécuter ses engagements pour quelque cause que ce soit, y compris en cas de force majeure l'affectant ;</li>
<li>Résiliation anticipée du contrat de conseil, quelle qu'en soit la cause, ou exercice par le Client de son droit de rétractation.</li>
</ol>

<h3>Article 28 – Caractère personnel</h3>
<p>La Garantie est strictement personnelle au Client et attachée à l'Application Désignée. Elle est incessible et intransmissible. Elle n'est pas cumulable avec toute autre garantie, remise, geste commercial ou avantage consenti par le Prestataire.</p>
${partie3}

<h2>DISPOSITIONS FINALES</h2>
<h3>Article ${multi ? 38 : 29} – Droit applicable et juridiction compétente</h3>
<p>Le présent document est régi par le droit luxembourgeois. Tout litige relatif à sa validité, son interprétation ou son exécution sera soumis, à défaut de résolution amiable, aux juridictions compétentes du Grand-Duché de Luxembourg, sous réserve des dispositions impératives protectrices du consommateur applicables dans le pays de résidence du Client.</p>

<div style="break-inside: avoid; page-break-inside: avoid;">
<p class="line" style="margin-top: 22px;">Fait en deux exemplaires originaux, à Luxembourg (LUXEMBOURG), le <date-field name="Date" role="${ROLE}" readonly="true" default="{{date}}" format="DD/MM/YYYY" style="width: 120px; height: 16px; display: inline-block; vertical-align: bottom;"></date-field></p>
<table class="sign"><tr>
<td><p><b>Le Prestataire</b></p><p>SDG STUDIO SARL-S</p><p>Représentée par Jeremy PITAULT, gérant</p><p><i>Signature :</i></p><img class="sig" src="${SIGNATURE_JEREMY}" alt="Signature de Jeremy PITAULT"></td>
<td><p><b>Le Client</b></p><p>Nom et prénom : ${esc(input.fullName)}</p><p><i>Signature :</i></p><signature-field name="Signature" role="${ROLE}" style="width: 240px; height: 70px; display: inline-block;"></signature-field></td>
</tr></table>
</div>
`;

  return {
    title,
    html: `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${typo(body)}</body></html>`,
  };
}
