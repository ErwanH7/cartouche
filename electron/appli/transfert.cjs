// Envoie des Pokémon de la banque dans la sauvegarde d'un jeu fermé. Ils restent aussi dans la banque.
const fs = require("fs");
const banque = require("../lib/banque.cjs");
const copies = require("../lib/copies.cjs");
const { t } = require("../lib/langue.cjs");
const rom = require("../lib/rom.cjs");
const relance = require("../lib/relance.cjs");
const runs = require("../lib/runs.cjs");
const hack = require("../lib/sauvegarde-hack.cjs");
const session = require("../lib/session.cjs");
const { Souci } = require("../lib/util.cjs");
const page = require("./banque.cjs");

const REFUS = {
  illisible: "Ce Pokémon est illisible.",
  ancien: "Ce jeu est trop ancien pour lui.",
  oeuf: "Un œuf ne peut aller que dans un jeu de la même génération.",
  espece: "Ce Pokémon n'existe pas dans ce jeu.",
  attaque: "Une de ses attaques n'existe pas dans ce jeu.",
  monde: "Un Pokémon d'un jeu modifié ne va que dans ce même jeu, qui ne reçoit que les siens.",
  plein: "Les boîtes de ce jeu sont pleines.",
};

/** Le dernier envoi, pour l'annuler tant que la sauvegarde n'a pas changé. */
let dernier = null;

/** Le même travail que l'outil de la banque, pour la sauvegarde d'un hack. */
function poserDansUnHack({ source, sortie, pokemon }, cle) {
  const avant = fs.readFileSync(source);
  const { octets, poses } = hack.poser(avant, cle, pokemon);
  if (!octets) {
    if (!poses.length) throw new Souci("Impossible de lire tes sauvegardes.");
    return { reussi: false, poses };
  }
  fs.writeFileSync(sortie, octets, { flush: true });
  return { reussi: hack.estIntacte(avant, fs.readFileSync(sortie), poses), poses };
}

/** Écrit à côté, contrôle, puis remplace d'un coup : la sauvegarde n'est jamais à moitié écrite. */
async function ecrire(run, chemin, voyageurs) {
  const sortie = `${chemin}.banque`;
  try {
    const demande = { source: chemin, sortie, pokemon: voyageurs };
    const envoi = rom.estHack(run.jeu)
      ? poserDansUnHack(demande, run.jeu)
      : (await banque.interroger({ langue: "en", sauvegardes: [], pokemon: [], envoi: demande })).envoi;
    if (envoi.reussi) {
      const { reprise = false } = run;
      const copie = copies.copier(chemin, "banque", run.id);
      dernier = { run: run.id, chemin, copie, reprise, ecrite: fs.readFileSync(sortie) };
      fs.renameSync(sortie, chemin);
      // L'état de reprise contient l'ancienne sauvegarde : « Continuer » repart de celle du jeu.
      runs.modifier(run.id, { reprise: false });
    } else if (envoi.poses.some((pose) => !pose.refus))
      throw new Souci("La sauvegarde n'a pas passé le contrôle. Rien n'a été modifié.");
    return envoi.poses;
  } finally {
    fs.rmSync(sortie, { force: true });
  }
}

/** Les Pokémon choisis, avec le niveau qu'ils ont dans la banque. */
function preparer(boite, place, { fiche, run }) {
  const places = banque.boites()[boite]?.places ?? [];
  const vus = page.vue().boites[boite]?.places ?? [];
  return places.flatMap((range, i) => {
    if (!vus[i] || (place !== null && place !== i)) return [];
    const experience = banque.experienceDansLeJeu(vus[i], fiche, run.options);
    const { octets, generation } = range;
    return [{ id: String(i), octets, generation, niveau: vus[i].niveau, experience, monde: vus[i].monde }];
  });
}

function bilan(poses, partie) {
  const recus = poses.filter((pose) => !pose.refus);
  const raisons = [...new Set(poses.map((pose) => pose.refus).filter(Boolean))].map((r) => t(REFUS[r]));
  if (!recus.length) throw new Souci(raisons.join(" "));
  const nom = partie.sauvegarde.boites[recus[0].boite]?.nom || t`Boîte ${recus[0].boite + 1}`;
  const arrive =
    recus.length === 1
      ? t`Il t'attend dans « ${nom} ».`
      : t`${recus.length} Pokémon envoyés, dès « ${nom} ».`;
  return [arrive, ...raisons].join(" ");
}

/** « place » null : toute la boîte. */
async function envoyer(id, boite, place) {
  if (session.courante()) throw new Souci("Ferme d'abord la partie en cours.");
  const partie = page.partie(id);
  const run = runs.obtenir(id);
  const refus = page.refusDeRecevoir(run);
  if (refus) throw new Souci(refus);
  const voyageurs = preparer(boite, place, partie);
  if (!voyageurs.length) throw new Souci("Cette place est vide.");
  // Un hack et les jeux officiels ne donnent pas les mêmes numéros aux Pokémon.
  const monde = rom.estHack(run.jeu) ? run.jeu : null;
  const admis = voyageurs.filter((v) => v.monde === monde);
  const refuses = voyageurs.filter((v) => v.monde !== monde).map((v) => ({ id: v.id, refus: "monde" }));
  const poses = [
    ...(admis.length ? await ecrire(run, relance.fichierSauvegarde(run), admis) : []),
    ...refuses,
  ];
  const texte = bilan(poses, partie);
  const la = { run: run.id, date: Date.now() };
  const partis = new Set(poses.filter((pose) => !pose.refus).map((pose) => pose.id));
  const envois = voyageurs.filter((voyageur) => partis.has(voyageur.id)).map(({ octets }) => [octets, la]);
  dernier.envois = banque.noterEnvois(new Map(envois));
  return { texte, vue: await page.ouvrir() };
}

/** Remet la sauvegarde comme avant le dernier envoi. */
async function annuler() {
  if (session.courante()) throw new Souci("Ferme d'abord la partie en cours.");
  if (!dernier || !fs.existsSync(dernier.chemin) || !fs.readFileSync(dernier.chemin).equals(dernier.ecrite))
    throw new Souci("Cette sauvegarde a changé : l'envoi ne peut plus être annulé.");
  const { run, chemin, copie, reprise, envois } = dernier;
  const sortie = `${chemin}.banque`;
  fs.copyFileSync(copie, sortie);
  fs.renameSync(sortie, chemin);
  runs.modifier(run, { reprise });
  banque.noterEnvois(envois);
  dernier = null;
  return page.ouvrir();
}

module.exports = { envoyer, annuler };
