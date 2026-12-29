// Les succès débloqués, gardés dans succes.json, à part des runs : supprimer une run ne les enlève pas.
const fs = require("fs");
const path = require("path");
const chemins = require("../lib/chemins.cjs");
const rom = require("../lib/rom.cjs");
const runs = require("../lib/runs.cjs");
const session = require("../lib/session.cjs");
const succes = require("../lib/succes.cjs");
const { seuilShiny } = require("../lib/suivi.cjs");
const { t } = require("../lib/langue.cjs");
const { lire, ecrire, Souci } = require("../lib/util.cjs");
const { reglages } = require("./reglages.cjs");
const { dire, direSucces } = require("./messages.cjs");

const fichier = path.join(chemins.base, "succes.json");
const TOUS = "tous";

let garde = null;
const tout = () => (garde ??= { jeux: {}, obtenus: {}, ...lire(fichier, {}) });
const faits = (cle) => (tout().jeux[cle] ??= succes.vide());

/**
 * Après une remise à zéro, seules les runs créées depuis comptent : sinon une ancienne partie rendrait
 * tout d'un coup.
 */
const compte = (run) => (run.creee ?? 0) >= Math.max(tout().depuis ?? 0, faits(run.jeu).depuis ?? 0);

function effacer(cle) {
  if (session.courante()) throw new Souci("Ferme d'abord la partie en cours.");
  if (!cle) garde = { jeux: {}, obtenus: {}, depuis: Date.now() };
  else {
    tout().jeux[cle] = { ...succes.vide(), depuis: Date.now() };
    for (const k of Object.keys(tout().obtenus)) if (k.startsWith(`${cle}/`)) delete tout().obtenus[k];
  }
  ecrire(fichier, tout());
}

const lesListes = (cle) => [
  [cle, succes.etatDe(succes.duJeu(rom.famille(cle)), faits(cle))],
  [TOUS, succes.etatDe(succes.DE_TOUS, tout().jeux)],
];

function relever(cle) {
  const neufs = [];
  for (const [portee, l] of lesListes(cle))
    for (const trophee of l)
      if (trophee.fait >= trophee.but && !tout().obtenus[`${portee}/${trophee.id}`]) {
        tout().obtenus[`${portee}/${trophee.id}`] = Date.now();
        neufs.push(trophee);
      }
  return neufs;
}

/**
 * À la première ouverture, les runs déjà jouées comptent. Ensuite, seul leur temps de jeu peut changer
 * hors d'une lecture.
 */
function compterRuns() {
  const premiere = !fs.existsSync(fichier);
  const liste = runs.lister().filter((r) => rom.famille(r.jeu) && compte(r));
  let change = premiere;
  for (const run of liste)
    if (premiere) succes.rattraper(faits(run.jeu), run);
    else if (succes.compterRun(faits(run.jeu), run)) change = true;
  if (!change) return;
  const neufs = Object.keys(tout().jeux).flatMap(relever);
  ecrire(fichier, tout());
  // Désactivés : tout se compte quand même, rien n'est perdu si le joueur les remet.
  if (reglages().succes === "non") return;
  if (neufs.length === 1) dire(t`Succès débloqué : ${t(neufs[0].titre)}`);
  else if (neufs.length) dire(t`${neufs.length} succès débloqués`);
}

/** À chaque lecture du jeu. « lecture » : voir fiche.cjs. */
function observer(lecture, run, releve, sauvage) {
  // Les runs d'avant se comptent en premier : la suite crée le fichier.
  if (!fs.existsSync(fichier)) compterRuns();
  if (!compte(run)) return;
  lecture.succes ??= {};
  const change = succes.observer(
    faits(run.jeu),
    {
      ...releve,
      run,
      sauvage,
      badges: lecture.badges,
      donnees: lecture.donnees,
      // Un taux relevé par le joueur rendrait ce succès trop facile.
      seuil: seuilShiny(lecture.famille),
    },
    lecture.succes,
  );
  if (!change) return;
  const neufs = relever(run.jeu);
  ecrire(fichier, tout());
  direSucces(neufs.map((s) => ({ titre: t(s.titre), rang: s.rang })));
}

const pour = (cle) =>
  lesListes(cle).map(([portee, l]) =>
    l.map(({ ou: _, titre, texte, groupe, ...trophee }) => ({
      ...trophee,
      groupe: t(groupe),
      titre: t(titre),
      texte: t(...texte),
      date: tout().obtenus[`${portee}/${trophee.id}`] ?? null,
    })),
  );

module.exports = { compterRuns, effacer, observer, pour };
