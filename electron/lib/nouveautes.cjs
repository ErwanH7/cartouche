// « Quoi de neuf » : ce que chaque version a changé. « npm run release » ajoute une entrée en tête de
// nouveautes.json.
const { plusRecent } = require("./maj.cjs");
const VERSIONS = require("./nouveautes.json");

const dansLaLangue =
  (langue) =>
  ({ version, fr, en }) => ({ version, points: langue === "fr" ? fr : en });

/**
 * Les versions sorties depuis la dernière lue. Si on ne sait pas laquelle c'était, seulement la version
 * actuelle.
 */
function nonLues(derniereLue, actuelle, langue) {
  const estNouvelle = ({ version }) => {
    if (!derniereLue) return version === actuelle;
    return plusRecent(version, derniereLue) && !plusRecent(version, actuelle);
  };
  return VERSIONS.filter(estNouvelle).map(dansLaLangue(langue));
}

const toutes = (langue) => VERSIONS.map(dansLaLangue(langue));

module.exports = { nonLues, toutes };
