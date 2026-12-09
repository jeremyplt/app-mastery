import type { ScriptSection, VideoScript } from "./types";

// Fichier lu seulement côté serveur (via scripts-data.ts), comme le reste des scripts.
//
// Scripts en attente au 9 déc. 2026 :
// - F « Si je devais créer une app qui rapporte en 2027 » (écrit le 4/12, retenu par
//   Jeremy le 6/12 ; E et G écartées). Source : ~/Projects/reports/2026-12-04-cours/scripts-youtube.md
// - 30k « Mes apps font 30 000 $ d'abonnements par mois » (écrit le 6/12), à tourner
//   seulement le jour où RevenueCat montre le palier. Source : ~/Projects/reports/2026-12-06-video-30k/script.md

const sansVisage = (sections: ScriptSection[]): ScriptSection[] =>
  sections.map((s) => ({ mode: "sans-visage", ...s }));

const APPEL_MILIEU = `Et d'ailleurs, j'accompagne personnellement des gens qui créent leur app. Si tu en as déjà une, ou si tu aimerais que je t'aide à trouver ton idée, il y a aussi un lien dans la description pour réserver un appel avec mon équipe. On regarde ensemble où tu en es, comment je peux t'aider, et si ton profil correspond aux personnes que j'accompagne.`;

// ---------------------------------------------------------------------------
// Vidéo F
// ---------------------------------------------------------------------------
const UTM_F = "utm_source=youtube&utm_medium=video&utm_campaign=app-2027";

export const SCRIPT_F: VideoScript = {
  slug: "app-2027",
  label: "Vidéo F · Si je recommençais en 2027",
  status: "Prêt à tourner (cadeau à créer)",
  updatedAt: "9 déc. 2026",
  title: "Si je devais créer une app qui rapporte en 2027, je ferais exactement ça",
  why: `Le format « Si je faisais X en [année], je ferais exactement ça » (raccourci d'expert). L'année crée l'urgence et tombe pile au moment où ton public prend ses résolutions : publication entre le 28/12 et le 2/01. Différent de la vidéo triche (de l'idée à la première vente) : ici l'année entière, ce qui a changé en 2026, l'ordre des décisions et les étapes pour aller vite de l'idée à la première vente (pas de calendrier en semaines, demande de Jeremy le 9/12). Ne pas reprendre les exemples FocusFlight, Haven, Unrot.`,
  facts: [
    { label: "Durée", value: "10 à 12 min (environ 1 700 mots)" },
    { label: "Montage", value: "Face caméra scripté mot à mot pour l'ouverture, le cadeau et la fin (format « thèse »), le reste en voix sur écrans. Une feuille de route qui se remplit tout au long de la vidéo" },
    { label: "Demande", value: "Matthieu Louvet « Si je commençais à investir en 2026, je ferais exactement ça » 676 700 vues, MrDreamax « Si je voulais faire 5 000 € par mois à côté de mes études, je ferais ça » 372 400, Mikey No Code « How To Start an App Business & Make Money From Day 1 » 118 500" },
    { label: "Sortie", value: "Lundi 28/12 (ou jeudi 1/01)" },
    { label: "UTM", value: "app-2027" },
  ],
  altTitles: [
    { title: "Si je devais créer une app qui rapporte en 2027, je ferais exactement ça", why: "Recommandé. Format prouvé à 676 000 vues en français, l'année crée l'urgence au moment des résolutions." },
    { title: "Créer une app qui rapporte en 2027 : les nouvelles règles", why: "Plus court, angle « ce qui a changé »." },
    { title: "J'ai appris ces 7 choses en 2026. Voici comment je créerais une app en 2027", why: "Plus personnel, pour un test A/B." },
  ],
  thumbnail: {
    text: "2027",
    layout: `Fond sombre, gros « 2027 » blanc en haut à gauche, en dessous un petit bloc rouge « JE FERAIS ÇA ». À droite, toi, calme, bras croisés. Au centre, une feuille de route en 4 cases (Idée, App, Contenu, Argent) avec une coche verte sur chaque. Vraie composition Remotion (Thumb.tsx), pas d'image générée.`,
    variant: "Variante B : bloc rouge « DE ZÉRO EN 2027 », un iPhone qui affiche l'écran « Nouvelle app » vide d'App Store Connect.",
    prompt: "Composition Remotion (Thumb.tsx) à partir d'une photo de toi bras croisés, même fond et même lumière que les miniatures validées. Pas d'image générée.",
  },
  cta: [
    "Milieu (5:15, face caméra) : la feuille de route 2027 gratuite, puis l'accompagnement et l'appel avec l'équipe.",
    "Fin : la feuille de route rappelée, l'appel en une phrase, commentaire et abonnement en tout dernier.",
  ],
  gift: {
    name: "La feuille de route 2027 : les étapes, de l'idée à la première vente",
    url: `https://www.jeremypitault.com/guide/feuille-de-route-2027?${UTM_F}`,
    note: "Page à créer avant de publier : les 5 étapes de la partie 3 en cases à cocher, sur le modèle de /guide/niches-ennuyeuses. Option sans rien créer : le prompt contenu viral (existant), moins lié au sujet.",
  },
  plan: [
    "Le spectateur sait ce qui a changé en 2026 : créer une app prend quelques heures avec l'IA, donc il y a beaucoup plus d'apps, et ce qui fait la différence, c'est l'idée et la façon de la faire connaître.",
    "Il connaît l'ordre des décisions : qui paie, ce qu'on montre, l'app, le prix.",
    "Il a les étapes, dans l'ordre, pour aller vite de l'idée à la première vente.",
    "Il connaît les 3 erreurs à ne pas faire en 2027.",
    "Il sait quels chiffres suivre pour savoir si ça marche.",
  ],
  sections: sansVisage([
    {
      time: "0:00",
      title: "Ouverture : promesse, preuve, plan, public",
      mode: "visage",
      beats: [
        { show: "Face caméra, plan poitrine, lumière chaude." },
        { say: `Si je devais créer une app qui rapporte en partant de zéro en 2027, je ne ferais pas du tout comme il y a deux ans. Aujourd'hui, avec l'IA, n'importe qui peut créer une app en quelques heures. C'est une super nouvelle, mais ça veut aussi dire qu'il y a beaucoup plus d'apps qu'avant. Et ce qui fait gagner de l'argent a changé.` },
        { say: `Moi, c'est Jeremy, j'ai créé Shinobi, une app pour apprendre le japonais. Dans cette vidéo, je te donne le plan exact que je suivrais en 2027 : ce qui a changé, l'ordre dans lequel je prendrais mes décisions, et les étapes pour aller le plus vite possible de l'idée à la première vente. Et je te dirai aussi les trois erreurs que je ne referais jamais.` },
        { say: `C'est pour toi si tu veux te lancer cette année sans être développeur. Pas besoin de savoir coder, ni d'avoir un budget pour la publicité.` },
      ],
    },
    {
      time: "1:00",
      title: "Partie 1 : ce qui a changé en 2026",
      beats: [
        { show: "Carte « CE QUI A CHANGÉ ». Trois colonnes « Avant » / « Maintenant ».", say: `Trois choses ont changé. Un : construire l'app n'est plus le problème. Ce qui prenait trois mois à un développeur se fait maintenant en un week-end avec l'IA. Donc ce n'est plus là que tu vas faire la différence.` },
        { show: "Recherche App Store d'un mot-clé populaire : des dizaines d'apps récentes avec très peu de notes.", say: `Deux : comme tout le monde peut créer une app, chaque niche se remplit. Tape n'importe quel mot-clé dans l'App Store, tu verras des dizaines d'apps sorties cette année, avec presque aucune note. Elles sont bien faites, mais personne ne les connaît.` },
        { show: "Un téléphone qui fait défiler TikTok, puis un graphique « téléchargements » qui monte après une vidéo.", say: `Et trois : ce qui fait la différence maintenant, c'est l'idée et le marketing. Une app que l'on comprend en trois secondes dans une vidéo, et quelqu'un qui publie tous les jours. C'est là que se gagne l'argent en 2027.` },
      ],
    },
    {
      time: "2:45",
      title: "Partie 2 : l'ordre des décisions",
      beats: [
        { show: "La feuille de route apparaît, 4 cases vides : « 1. Qui paie », « 2. Ce qu'on montre », « 3. L'app », « 4. Le prix ».", say: `Du coup, voici l'ordre dans lequel je prendrais mes décisions. Et l'ordre compte plus que tout le reste.` },
        { say: `Un : qui paie. Je choisirais un public qui dépense déjà pour son problème. Des parents. Des passionnés. Des professionnels. Ou des gens qui ont un vrai problème dans leur vie : une addiction, un TDAH, du mal à se concentrer.` },
        { show: "Quatre grandes cases s'allument une par une : « Argent », « Beauté », « Santé », « Productivité ». Une cinquième, « Amour », apparaît puis se grise.", say: `Et je resterais dans les domaines qui ont toujours marché sur internet : l'argent, la beauté, la santé et la productivité. Il y en a un cinquième qui marche aussi depuis toujours : l'amour et les rencontres. Mais lancer une nouvelle app de rencontre aujourd'hui, c'est très compliqué, parce qu'elle ne sert à rien tant qu'il n'y a pas déjà des milliers de personnes dedans. Donc c'est le seul que je mettrais de côté.` },
        { say: `Si personne ne paie déjà pour ce problème, je ne m'y lance pas.` },
        { show: "Case 1 cochée. Exemple à l'écran : le classement des apps qui rapportent le plus, une catégorie.", say: `Pour le vérifier, je regarde le classement des apps qui rapportent le plus. Si je vois au moins trois apps qui règlent le même problème dans le top, la demande est prouvée.` },
        { say: `Deux : ce qu'on montre. Avant d'écrire une ligne de l'app, je me demande quelle vidéo je vais publier. Quelle est la seule fonctionnalité qu'on comprend en trois secondes, sans le son ? C'est elle que je construis en premier.` },
        { show: "Case 2 cochée.", say: `Trois : l'app. Seulement maintenant. Une seule fonctionnalité, très bien faite. Pas dix. Avec l'IA, ça prend quelques jours, pas des mois.` },
        { show: "Case 3 cochée. Écran d'un paywall avec essai gratuit.", say: `Et quatre : le prix. En 2027, je mettrais un paywall dès l'onboarding, avec un essai gratuit. Pas de version gratuite illimitée. Les gens qui ne paient jamais te coûtent de l'argent et ne t'apprennent rien.` },
        { show: "Case 4 cochée." },
      ],
    },
    {
      time: "5:15",
      title: "Face caméra : le cadeau et l'accompagnement",
      mode: "visage",
      beats: [
        { say: `J'ai mis tout ce plan dans une feuille de route, avec chaque étape à cocher. Elle est gratuite, le lien est en premier dans la description.`, show: "À côté de toi, la couverture de la feuille de route et « lien en description », 4 secondes." },
        { say: APPEL_MILIEU, show: "La vraie page de réservation (jeremypitault.com/rdv) glisse à côté de toi, 4 secondes." },
      ],
    },
    {
      time: "6:00",
      title: "Partie 3 : les étapes, dans l'ordre",
      beats: [
        { show: "Une feuille de route en 5 étapes, chacune se coche quand elle est dite.", say: `Et maintenant, les étapes, pour aller le plus vite possible de l'idée à la première vente.` },
        { say: `Étape un : l'idée, en quelques heures. Je regarde les classements, je repère trois apps qui règlent le même problème, je lis les avis négatifs de la première, et je garde l'idée dont je vois déjà la vidéo dans ma tête.` },
        { say: `Étape deux : l'app, en quelques jours. Je la construis avec l'IA. Une seule fonctionnalité, l'onboarding, et le paywall. Rien d'autre.` },
        { show: "Les logos de Google Play puis de l'App Store, dans cet ordre. Sous Google Play : « 12 testeurs · 14 jours ».", say: `Étape trois : j'envoie l'app sur les deux stores. Et je commence par Google Play, pas par Apple. Pourquoi ? Parce que si tu publies avec un compte personnel, et pas un compte d'entreprise, Google t'oblige d'abord à faire tester ton app par 12 personnes pendant 14 jours.` },
        { show: "Une page Fiverr de recherche « beta testers Google Play » (vraie capture).", say: `Ces 12 testeurs, pas besoin de les chercher autour de toi : sur des sites de freelances comme Fiverr, plein de gens proposent exactement ce service. Et ensuite, j'envoie l'app à Apple.` },
        { show: "Un public de silhouettes, moitié avec un iPhone, moitié avec un Android. La moitié Android se grise quand l'app n'est que sur l'App Store.", say: `Et oui, je la mets sur les deux. Parce qu'avec des vidéos gratuites, tu ne choisis pas qui les regarde. Si ton app n'est que sur iPhone, tous ceux qui ont un Android repartent sans rien, et c'est souvent la moitié de ton audience.` },
        { say: `Et en 2027, c'est devenu très simple : l'IA crée en général ton app avec un code qui marche à la fois sur iPhone et sur Android. Ça ne coûte presque rien de plus, donc autant le faire dès le début.` },
        { say: `Et pendant que les stores vérifient l'app, je ne reste pas à attendre : j'ouvre un compte TikTok et un compte Instagram pour la niche, et je prépare mes premières vidéos à l'avance.` },
        { say: `Étape quatre : dès que l'app est en ligne, je publie tous les jours. Je copie les formats qui ont déjà marché dans ma niche, et quand une vidéo marche, j'en fais dix variantes.` },
        { say: `Étape cinq : chaque semaine, je regarde mes chiffres, et je corrige ce qui bloque.` },
        { show: "Au bout de la feuille de route : « 1re vente », puis « 1 000 € / mois ».", say: `L'objectif, ce n'est pas d'être riche tout de suite. C'est d'avoir tes premières ventes le plus vite possible, et de savoir exactement ce qui les a déclenchées.` },
      ],
    },
    {
      time: "8:20",
      title: "Partie 4 : les 3 erreurs que je ne referais jamais",
      beats: [
        { show: "Trois cartes qui se retournent une par une.", say: `Erreur numéro un : construire pendant des mois avant de montrer quoi que ce soit. Tu perds du temps sur des fonctionnalités que personne ne voulait.` },
        { say: `Erreur numéro deux : faire des vidéos qui ressemblent à des pubs. Les gens ne veulent pas voir ton app. Ils veulent voir ce qu'elle change pour eux.` },
        { say: `Erreur numéro trois : abandonner au bout de deux semaines. La plupart des vidéos font peu de vues au début. Celles qui marchent arrivent après des dizaines de publications.` },
      ],
    },
    {
      time: "9:45",
      title: "Partie 5 : les chiffres à suivre",
      beats: [
        { show: "Un petit tableau de bord avec 4 lignes.", say: `Et pour savoir si ça marche, je ne regarderais que quatre chiffres. Les vues de mes vidéos. Les téléchargements. Le pourcentage de gens qui commencent l'essai. Et le pourcentage qui paient à la fin de l'essai. Si un chiffre est bas, je sais exactement quoi corriger.` },
      ],
    },
    {
      time: "10:30",
      title: "Fin",
      mode: "visage",
      beats: [
        { say: `Voilà le plan. Ce qui a changé, c'est que construire l'app est devenu facile. Ce qui fait gagner de l'argent maintenant, c'est l'idée, ce que tu montres et ta régularité. La feuille de route est en premier dans la description.` },
        { say: `Et si tu veux qu'on regarde ton idée ou ton app ensemble cette année, tu peux réserver un appel avec mon équipe, le lien est juste en dessous.` },
        { say: `Dis-moi en commentaire quelle app tu veux créer en 2027. Je les lirai toutes. Et abonne-toi pour la suite.` },
      ],
    },
  ]),
  description: `🎁 GRATUIT : la feuille de route 2027, les étapes de l'idée à la première vente : https://www.jeremypitault.com/guide/feuille-de-route-2027?${UTM_F}

🎯 Mon Plan d'Action gratuit pour créer une app mobile qui génère 30K$/mois : https://www.jeremypitault.com/plan-action?${UTM_F}

📞 BESOIN D'UN ACCOMPAGNEMENT ?
Réserve ton appel stratégique personnalisé de 30 mins avec un expert APP MASTERY : https://www.jeremypitault.com/rdv?${UTM_F}

Créer une app n'a jamais été aussi facile, et c'est justement pour ça que les règles ont changé. Dans cette vidéo, je te donne le plan exact que je suivrais pour créer une app qui rapporte en 2027 : ce qui a changé en 2026, l'ordre des décisions, les étapes pour aller vite de l'idée à la première vente, les 3 erreurs à éviter et les 4 chiffres à suivre.

👉 Dis-moi en commentaire quelle app tu veux créer en 2027.

(Chapitres à remplir après le montage.)

#applicationmobile #créeruneapp #appmobile #2027 #entrepreneur #businessenligne`,
  prepare: [
    "Tournage face caméra : l'ouverture, le cadeau et la fin, 2 ou 3 prises de chaque, en 4K, mise au point et exposition verrouillées.",
    "Tout le reste : ta voix seule au micro, un fichier par partie, nom de la partie au début, 10 secondes de silence.",
    "Avant de publier : créer /guide/feuille-de-route-2027 et son email de livraison.",
    "Aucun élève, rien qui ressemble à une page de vente.",
  ],
  checklist: [
    { point: "Un seul public : app qui rapporte, pas développeurs", state: "OK" },
    { point: "3 vidéos à plus de 50 000 vues sur le format", state: "OK (676 700, 372 400, 118 500)" },
    { point: "Différente de la vidéo triche", state: "OK (l'année entière, pas la première vente)" },
    { point: "Pure valeur : aucun élève", state: "OK" },
    { point: "Ce qui marche ET ce qui floppe", state: "À renforcer : seulement les 3 erreurs, sans exemple réel de flop" },
    { point: "Accompagnement et appel au milieu, juste après le cadeau", state: "OK (ajouté le 9/12)" },
    { point: "Cadeau lié au sujet", state: "À créer (feuille de route 2027)" },
  ],
};

// ---------------------------------------------------------------------------
// Vidéo 30k
// ---------------------------------------------------------------------------
const UTM_30K = "utm_source=youtube&utm_medium=video&utm_campaign=30k-abonnements";

export const SCRIPT_30K: VideoScript = {
  slug: "30k-abonnements",
  label: "Vidéo 30k · Abonnements",
  status: "Premier jet, à tourner le jour du palier",
  updatedAt: "6 déc. 2026",
  title: "Mes apps font 30 000 $ d'abonnements par mois : ce qui a marché, et ce qui a floppé",
  why: `Format « Comment j'ai construit une app à [X $/mois] » : argent par mois, puis chronologie, décisions et chiffres. La moitié « ce qui a floppé » garde la vidéo du côté de la valeur pure. À tourner SEULEMENT le jour où RevenueCat montre le palier, capture à l'écran. Deux points à trancher : (1) le 01/12 tu as dit qu'on ne parlait pas de Shinobi « comme ça », donc Shinobi est nommé une fois et jamais montré écran par écran, seulement des courbes et des schémas ; (2) « d'abonnements » dans le titre, parce que tu dis déjà « plus de 30 000 $ par mois » (chiffre d'affaires) alors que le MRR était à 27 611 $ le 24/11.`,
  facts: [
    { label: "Durée", value: "12 à 14 min (environ 1 900 mots de voix)" },
    { label: "Montage", value: "Intro en montage sans visage, une seule partie face caméra (qui je suis, le cadeau, l'appel), le reste en voix sur les courbes et des schémas Excalidraw" },
    { label: "Demande", value: "Starter Story « Comment j'ai créé une application mobile à 30 000 $ par mois » 88 000 vues, Harry Jmg « J'ai essayé d'atteindre 30k/mois avec une app mobile » 59 000, Starter Story « application mobile à 15 000 $/mois » 283 000" },
    { label: "Chiffres", value: "Tout ce qui est entre [crochets] est à revérifier dans RevenueCat, Meta et Play Console le jour du tournage" },
    { label: "UTM", value: "30k-abonnements" },
  ],
  altTitles: [
    { title: "Mes apps font 30 000 $ d'abonnements par mois : ce qui a marché, et ce qui a floppé", why: "Recommandé. L'argent d'abord, « abonnements » le distingue du « 30 000 $ par mois » déjà dit, et la moitié flop tient la promesse de valeur pure." },
    { title: "De 8 000 à 30 000 $ par mois avec mes apps : les 5 décisions qui ont tout changé", why: "Met la progression en avant." },
    { title: "J'ai atteint 30 000 $ par mois avec mes apps. Voici ce que je ne referais jamais", why: "Angle négatif, pour un test A/B." },
  ],
  thumbnail: {
    text: "EN 14 MOIS",
    layout: `La courbe RevenueCat qui monte, en grand, avec seulement deux étiquettes : « 8 000 $ » en bas à gauche, « 30 000 $ » en haut à droite. Bloc rouge « EN 14 MOIS ». Toi à droite, calme. Une vraie capture, pas une image générée.`,
    variant: "Variante B : bloc rouge « CE QUI A FLOPPÉ », la même courbe avec un creux entouré en rouge (novembre).",
    prompt: "Composition Remotion (Thumb.tsx) avec la vraie capture RevenueCat du jour du palier. Pas d'image générée.",
  },
  cta: [
    "Milieu (5:15, face caméra) : le Plan d'Action 30K$/mois (existant), puis l'accompagnement et l'appel avec l'équipe.",
    "Fin : le plan d'action rappelé, l'appel en une phrase, commentaire et abonnement en tout dernier.",
  ],
  gift: {
    name: "Mon Plan d'Action gratuit pour créer une app mobile qui génère 30K$/mois",
    url: `https://www.jeremypitault.com/plan-action?${UTM_30K}`,
    note: "Existe déjà et colle exactement au sujet. Rien à créer.",
  },
  plan: [
    "Le spectateur a vu la vraie courbe et les vrais paliers (8 000, 15 000, 30 000).",
    "Il connaît les décisions qui ont fait monter la courbe, avec le chiffre avant et après pour chacune.",
    "Il a vu ce qui n'a pas marché, chiffres compris.",
    "Il sait ce qu'il peut reprendre pour sa propre app, même à zéro.",
  ],
  sections: sansVisage([
    {
      time: "0:00",
      title: "Intro en montage : la promesse",
      beats: [
        { show: "Écran noir. La courbe des abonnements apparaît, plate au début. Compteur en haut à droite : « 8 000 $ / mois », octobre 2025.", say: `Il y a un peu plus d'un an, mes apps faisaient 8 000 dollars d'abonnements par mois.` },
        { show: "La courbe monte. Compteur « 15 000 $ », juin 2026. Un drapeau « objectif : 30 000 $ fin 2026 » se plante en haut à droite.", say: `En juin, on était à 15 000. Et je me suis fixé un objectif un peu fou : doubler avant la fin de l'année.` },
        { show: "La courbe continue, plonge légèrement en novembre (creux entouré en rouge), puis atteint le drapeau. Compteur « [30 000 $] », [date].", say: `Aujourd'hui, on y est : [30 000] dollars d'abonnements, chaque mois. Et entre les deux, il y a eu des décisions qui ont tout changé, des tests qui n'ont rien donné, et une erreur en novembre qui a failli tout arrêter.` },
        { say: `Dans cette vidéo, je te montre tout : les décisions, les chiffres avant et après, et ce qui a floppé. Pour que tu puisses reprendre ce qui marche, et sauter les erreurs.` },
      ],
    },
    {
      time: "0:50",
      title: "Face caméra : qui je suis, pour qui, le plan",
      mode: "visage",
      beats: [
        { show: "Plan poitrine, regard caméra.", say: `Moi, c'est Jeremy. J'ai créé Shinobi, une app pour apprendre le japonais, puis trois autres apps de langue.` },
        { say: `Cette vidéo est pour toi si tu veux créer une app qui rapporte, sans être développeur. Rien de ce que je vais te montrer ne demande de savoir coder : ce sont des décisions, pas du code.` },
        { say: `Un mot sur le chiffre. 30 000 dollars d'abonnements par mois, ça veut dire que si plus personne ne s'abonnait demain, les abonnements déjà en cours rapporteraient ça chaque mois. C'est le chiffre le plus dur à faire monter, et c'est celui qui dit vraiment si une app tient debout.` },
        { say: `On va voir cinq décisions qui ont marché, puis trois choses qui ont floppé, et à la fin, ce que je ferais si je recommençais à zéro.` },
      ],
    },
    {
      time: "1:50",
      title: "Décision 1 : faire payer avant d'ouvrir l'app",
      beats: [
        { show: "Carte « 1. ON PAIE AVANT D'ENTRER ». Schéma Excalidraw : téléchargement → quelques questions → écran de prix avec essai gratuit → l'app. Pas de capture de Shinobi.", say: `La première décision, c'est la plus importante. Au début, on pouvait utiliser l'app gratuitement, et on proposait l'abonnement plus tard. Résultat : presque personne ne payait. [À confirmer par Jeremy.]` },
        { say: `Maintenant, quand quelqu'un télécharge l'app, il répond à quelques questions, puis il voit l'écran de prix, avec sept jours d'essai gratuit. Sans compte à créer d'abord. Il commence l'essai, ou il ne rentre pas.` },
        { show: "Chiffre à l'écran : « [29 à 32 %] des essais deviennent des abonnements ».", say: `Pourquoi ça marche ? Parce que le moment où quelqu'un a le plus envie de ton app, c'est la minute où il vient de la télécharger. Pas trois jours après. Et aujourd'hui, environ [trois essais sur dix] deviennent des abonnements payants.` },
        { say: `La leçon : demande l'argent au moment où l'envie est la plus forte, c'est-à-dire tout de suite.` },
      ],
    },
    {
      time: "3:30",
      title: "Décision 2 : tester au lieu de deviner",
      beats: [
        { show: "Carte « 2. TESTER, PAS DEVINER ». Deux colonnes : « A : des clés » / « B : des crédits ».", say: `Deuxième décision : arrêter de deviner. Fin 2025, dans l'app, on débloquait les leçons avec des clés. J'ai voulu essayer des crédits à la place. Au lieu de changer pour tout le monde, j'ai fait un test : la moitié des nouveaux utilisateurs avaient les clés, l'autre moitié les crédits.` },
        { show: "Résultat : « Conversion : +8,9 % », « Revenu par utilisateur : +9 à +20 % ».", say: `Résultat : avec les crédits, 8,9 % de gens en plus ont payé, et chaque utilisateur rapportait entre 9 et 20 % de plus. On a gardé les crédits.` },
        { show: "Deuxième test, « Limite de crédits » : un grand « pas de différence » barré en gris.", say: `Mais je vais être honnête : la plupart de mes tests n'ont rien donné. En février, j'en ai lancé un autre sur les crédits, persuadé qu'il allait marcher. Aucune différence. On est revenus en arrière.` },
        { say: `La leçon : la plupart des idées ne changent rien. Teste-les sur la moitié des gens avant de les donner à tout le monde, et garde seulement celles qui font vraiment bouger le chiffre.` },
      ],
    },
    {
      time: "5:15",
      title: "Face caméra : le cadeau et l'appel",
      mode: "visage",
      beats: [
        { say: `Si tu veux le plan complet pour créer une app qui peut arriver à ces chiffres, je l'ai mis dans un plan d'action gratuit. Le lien est en premier dans la description.` },
        { say: APPEL_MILIEU },
      ],
    },
    {
      time: "5:50",
      title: "Décision 3 : un prix par pays, et une offre pour commencer",
      beats: [
        { show: "Carte « 3. LE BON PRIX, PAR PAYS ». Carte du monde, quelques pays avec un prix différent ([États-Unis], [Brésil], [Inde]).", say: `Troisième décision : le prix. Mes utilisateurs viennent du monde entier. Le même prix partout, c'est trop cher dans la moitié des pays, et pas assez cher dans l'autre. Alors j'ai fixé un prix pays par pays, selon ce que les gens peuvent vraiment payer.` },
        { say: `Et pour les nouveaux, il y a une offre de bienvenue sur l'abonnement à l'année. Pourquoi l'année ? Parce que quelqu'un qui paie un an d'un coup reste un an. Ça stabilise tout.` },
        { say: `La leçon : ne prends pas le prix par défaut. Le prix est une décision, et c'est l'une de celles qui rapportent le plus vite.` },
      ],
    },
    {
      time: "7:00",
      title: "Décision 4 : la pub, seulement quand l'app convertit",
      beats: [
        { show: "Carte « 4. LA PUB, AU BON MOMENT ». Schéma : 1 € de pub → [x] téléchargements → [x] essais → [x] abonnés.", say: `Quatrième décision : la pub. Aujourd'hui, on met environ [250 dollars par jour] en publicité sur Instagram et Facebook. Un téléchargement nous coûte autour de [70 centimes].` },
        { say: `Mais attention : la pub n'a marché qu'une fois que l'app savait transformer un téléchargement en abonnement. Avant ça, chaque euro de pub achetait des gens qui partaient sans payer.` },
        { say: `La leçon : la pub ne répare pas une app qui ne convertit pas. Elle accélère une app qui convertit déjà.` },
      ],
    },
    {
      time: "8:00",
      title: "Décision 5 : les promos aux bons moments",
      beats: [
        { show: "Carte « 5. LES PROMOS ». Calendrier : Black Friday, Noël, Nouvel An. Barre « +18 % ».", say: `Cinquième décision : les promos. Pour le Black Friday, on a lancé une offre dans l'app avec une notification. À trafic égal, on a vendu 18 % de plus. Et là, pendant que je tourne, on fait la même chose pour Noël.` },
        { say: `La leçon : les gens attendent les promos à certaines dates. Si ton app n'en fait pas, ils achètent ailleurs.` },
      ],
    },
    {
      time: "8:45",
      title: "Ce qui a floppé",
      beats: [
        { show: "Carte « CE QUI A FLOPPÉ ». Fond plus sombre.", say: `Maintenant, les flops. Parce que si je te montrais seulement ce qui a marché, tu croirais que c'était une ligne droite.` },
        { show: "Flop 1 : icône d'un journal, dates « février → mai 2026 », tampon « ARRÊTÉ ».", say: `Premier flop : en février, j'ai lancé une app de journal de gratitude. Trois mois de travail. En mai, je l'ai arrêtée. Le problème : le jour où on oublie d'écrire dans son journal, il ne se passe rien. Personne n'a de raison urgente de payer.` },
        { say: `La leçon : une bonne idée ne suffit pas. Il faut un problème pour lequel les gens paient déjà.` },
        { show: "Flop 2 : quatre icônes d'apps de langue côte à côte, sous chacune [son revenu mensuel].", say: `Deuxième flop, ou plutôt une surprise : j'ai copié ma première app pour le chinois, le français et l'anglais. Même app, même écran de prix, même système. Je pensais multiplier les revenus par quatre. [Elles font aujourd'hui environ X dollars par mois à elles trois.]` },
        { say: `Pourquoi ? Parce que ce qui fait vendre une app, ce n'est pas seulement l'app. C'est le public, les vidéos et la pub qui vont avec. Copier l'app, ça prend quelques semaines. Copier tout le reste, c'est un nouveau départ.` },
        { say: `La leçon : une deuxième app, c'est un deuxième business, pas un copier-coller.` },
        { show: "Flop 3 : la courbe des nouveaux utilisateurs Android qui plonge, « -45 % ».", say: `Et le troisième, c'est le plus récent. Fin octobre, j'ai ajouté de belles animations dans l'app. Sur certains téléphones Android, l'app est devenue lente, au point que Google l'a signalée comme trop lente. Au même moment, j'avais déplacé une partie de la pub vers l'iPhone. Résultat : les nouveaux utilisateurs sur Android ont chuté de 45 %.` },
        { say: `J'ai cru que je perdais de l'argent. En fait, les abonnements continuaient de monter, mais beaucoup moins vite. On a corrigé dans la version suivante, et [la courbe est repartie].` },
        { say: `La leçon : une jolie fonctionnalité peut te coûter plus qu'elle ne rapporte. Regarde tes chiffres chaque semaine, pas chaque mois. Sans ça, j'aurais mis des semaines à comprendre.` },
      ],
    },
    {
      time: "11:15",
      title: "Si je recommençais à zéro",
      beats: [
        { show: "Les 5 décisions reviennent en liste, cochées. Puis une colonne « dès le premier jour ».", say: `Si je recommençais à zéro, voilà ce que je ferais dès le premier jour. Un : l'écran de prix juste après le téléchargement, avec un essai gratuit. Deux : un vrai prix par pays. Trois : un test à la fois, sur la moitié des gens. Et quatre : pas de pub tant que l'app ne transforme pas les essais en abonnements.` },
        { say: `Et je ne lancerais pas une deuxième app tant que la première ne tourne pas toute seule.` },
      ],
    },
    {
      time: "12:00",
      title: "Fin",
      beats: [
        { show: "La courbe qui atteint le drapeau (ou face caméra, au choix).", say: `Récap : faire payer tout de suite, tester au lieu de deviner, le bon prix par pays, la pub seulement quand l'app convertit, et des promos aux bons moments. Et de l'autre côté : une idée sans besoin urgent, une copie qui n'a pas pris, et une jolie animation qui a coûté cher.` },
        { say: `Le plan d'action gratuit est en premier dans la description. Et si tu veux qu'on regarde ton app ensemble, le lien pour réserver un appel est juste en dessous.` },
        { say: `Dis-moi en commentaire laquelle de ces décisions tu vas appliquer en premier. Et abonne-toi pour voir la suite, parce que le prochain palier, c'est [50 000].` },
      ],
    },
  ]),
  description: `🎯 Mon Plan d'Action gratuit pour créer une app mobile qui génère 30K$/mois : https://www.jeremypitault.com/plan-action?${UTM_30K}

📞 BESOIN D'UN ACCOMPAGNEMENT ?
Réserve ton appel stratégique personnalisé de 30 mins avec un expert APP MASTERY : https://www.jeremypitault.com/rdv?${UTM_30K}

Il y a un peu plus d'un an, mes apps faisaient 8 000 $ d'abonnements par mois. Aujourd'hui, [30 000]. Je te montre les 5 décisions qui ont fait monter la courbe, avec les chiffres avant et après, et les 3 choses qui ont floppé.

👉 Dis-moi en commentaire laquelle de ces décisions tu vas appliquer en premier.

(Chapitres à remplir après le montage.)

#applicationmobile #créeruneapp #appmobile #revenuspassifs #entrepreneur #businessenligne`,
  prepare: [
    "NE PAS TOURNER avant que RevenueCat montre le palier (MRR toutes apps). Faire la capture ce jour-là.",
    "À vérifier : les paliers 8 000 (oct. 2025) et 15 000 (juin 2026) sont-ils du MRR ou du chiffre d'affaires ? (RevenueCat, graphique MRR sur 14 mois)",
    "À confirmer par toi : « au début, on pouvait utiliser l'app gratuitement ».",
    "À revérifier : taux essai → abonnement (29 à 32 % le 24/11), budget pub (~250 $/jour), coût par téléchargement (0,63 à 0,73 € sur Meta le 24/11), +18 % au Black Friday.",
    "À décider : dire à voix haute les revenus de Coco, Gallus et Leo ? Dire « avec mon associé » dans la phrase d'autorité ?",
    "Play Console : la courbe Android est-elle repartie après la 1.6.0 ?",
    "Aucune capture de l'intérieur de Shinobi (décision du 01/12).",
  ],
  checklist: [
    { point: "Un seul public : app qui rapporte, pas développeurs", state: "OK" },
    { point: "3 vidéos à plus de 50 000 vues sur le format", state: "OK (283 000, 88 000, 59 000)" },
    { point: "Pure valeur : aucun élève, ce qui marche ET ce qui floppe", state: "OK (3 flops)" },
    { point: "Shinobi pas montré écran par écran", state: "OK (schémas seulement), à valider par Jeremy" },
    { point: "Accompagnement et appel au milieu, juste après le cadeau", state: "OK" },
    { point: "Le titre est vrai le jour du tournage", state: "À faire (palier pas encore atteint au 9/12)" },
  ],
};
