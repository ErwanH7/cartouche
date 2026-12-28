// L'image de chaque jeu : résolution, lissage et contours. Par défaut, celle de la console.
const { Souci, ecrire, lire } = require("../lib/util.cjs");
const { fReglages, DEFAUTS } = require("./reglages.cjs");

const ORIGINE = { nettete: 1, filtre: "aucun", contours: 0 };

const PERMIS = {
  nettete: [1, 2, 3, 4, 6, 8],
  filtre: ["aucun", "anime4k", "bicubique", "scaleforce", "xbrz", "mmpx"],
  contours: [0, 2, 4, 8],
};

const graphismesDe = (cle) => ({ ...ORIGINE, ...lire(fReglages, {}).graphismes?.[cle] });

/** « choix » : un ou plusieurs des trois réglages. Ils servent au prochain lancement du jeu. */
function reglerGraphismes(cle, choix) {
  for (const [k, v] of Object.entries(choix))
    if (!PERMIS[k]?.includes(v)) throw new Souci("Ce réglage n'existe pas.");
  const g = lire(fReglages, {});
  const graphismes = { ...g.graphismes, [cle]: { ...graphismesDe(cle), ...choix } };
  ecrire(fReglages, { ...DEFAUTS, ...g, graphismes });
}

module.exports = { graphismesDe, reglerGraphismes };
