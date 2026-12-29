// Les jeux du joueur et le dossier où il les range.
const path = require("path");
const chemins = require("../lib/chemins.cjs");
const rom = require("../lib/rom.cjs");
const { lire, Souci } = require("../lib/util.cjs");

const jeux = () => lire(chemins.jeux, []);

const jeu = (cle) => {
  const trouve = jeux().find((x) => x.cle === cle);
  if (!trouve) throw new Souci("Ce jeu n'est pas dans ta liste.");
  return trouve;
};

/** Les consoles qui ont au moins un jeu : elles seules ont besoin de leur émulateur. */
function consolesUtiles() {
  const l = [...new Set(jeux().map((j) => rom.consoleDe(j.cle)))];
  return l.length ? l : ["3ds"];
}

/**
 * Le dossier de jeux choisi, les jeux des autres consoles qui s'y trouvent, et ceux que le joueur a
 * retirés de sa liste.
 */
const fDossier = path.join(chemins.base, "dossier.json");
const leDossier = () => ({ chemin: null, autres: [], retires: [], ...lire(fDossier, {}) });

module.exports = { jeux, jeu, consolesUtiles, fDossier, leDossier };
