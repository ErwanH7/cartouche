const path = require("path");
const os = require("os");
const edition = require("./edition.json");

// Cette édition a son propre dossier : elle ne touche pas aux parties du Cartouche officiel.
// CARTOUCHE_DATA_DIR sert aux essais, pour ne jamais toucher aux vraies parties.
const base =
  process.env.CARTOUCHE_DATA_DIR || path.join(process.env.LOCALAPPDATA || os.homedir(), edition.dossier);

module.exports = {
  base,
  outils: path.join(base, "outils"),
  runs: path.join(base, "runs"),
  copies: path.join(base, "copies"),
  commun: path.join(base, "commun"),
  jeux: path.join(base, "jeux.json"),
};
