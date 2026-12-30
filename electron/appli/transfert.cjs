// Envoie des Pokémon de la banque dans la sauvegarde d'un jeu fermé. Ils restent aussi dans la banque.
const fs = require("fs");
const path = require("path");
const banque = require("../lib/banque.cjs");
const chemins = require("../lib/chemins.cjs");
const { t } = require("../lib/langue.cjs");
const relance = require("../lib/relance.cjs");
const runs = require("../lib/runs.cjs");
const session = require("../lib/session.cjs");
const { Souci, horodatage } = require("../lib/util.cjs");
const page = require("./banque.cjs");

const COPIES_GARDEES = 10;

const REFUS = {
  illisible: "Ce Pokémon est illisible.",
  ancien: "Ce jeu est trop ancien pour lui.",
  oeuf: "Un œuf ne peut aller que dans un jeu de la même génération.",
  espece: "Ce Pokémon n'existe pas dans ce jeu.",
  attaque: "Une de ses attaques n'existe pas dans ce jeu.",
  plein: "Les boîtes de ce jeu sont pleines.",
};

/** Une copie de la sauvegarde à chaque envoi, dans copies/banque/<run>. */
function copierSauvegarde(run, chemin) {
  const dossier = path.join(chemins.copies, "banque", run.id);
  fs.mkdirSync(dossier, { recursive: true });
  fs.copyFileSync(chemin, path.join(dossier, `${horodatage()}_${path.basename(chemin)}`));
  for (const ancienne of fs.readdirSync(dossier).sort().slice(0, -COPIES_GARDEES))
    fs.rmSync(path.join(dossier, ancienne));
}

/** Écrit à côté, contrôle, puis remplace d'un coup : la sauvegarde n'est jamais à moitié écrite. */
async function ecrire(run, chemin, voyageurs) {
  const sortie = `${chemin}.banque`;
  try {
    const { envoi } = await banque.interroger({
      langue: "en",
      sauvegardes: [],
      pokemon: [],
      envoi: {
        source: chemin,
        sortie,
        pokemon: voyageurs,
      },
    });
    if (envoi.reussi) {
      copierSauvegarde(run, chemin);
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
    return [{ id: String(i), octets, generation, niveau: vus[i].niveau, experience }];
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
  const poses = await ecrire(run, relance.fichierSauvegarde(run), voyageurs);
  return { texte: bilan(poses, partie), vue: await page.ouvrir() };
}

module.exports = { envoyer };
