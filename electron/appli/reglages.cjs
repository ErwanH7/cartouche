// Les réglages du joueur, gardés dans reglages.json.
const path = require("path");
const { app } = require("electron");
const chemins = require("../lib/chemins.cjs");
const nouveautes = require("../lib/nouveautes.cjs");
const { lire, ecrire } = require("../lib/util.cjs");

const fReglages = path.join(chemins.base, "reglages.json");

const DEFAUTS = {
  son: true,
  volume: "moyen",
  theme: "nuit",
  disposition: "large",
  commandes: "auto",
  obs: false,
  rendu: "auto",
  nettete: 4,
  filtre: "aucun",
  contours: 0,
  langue: "auto",
  fiche: true,
  images: "3d",
  favoris: [],
  prevenir: true,
  trackerTheme: "classique",
  trackerAdversaire: true,
  trackerEffets: true,
  trackerIcones: true,
  trackerCouleurs: true,
  trackerSoins: "pourcent",
  trackerBadges: true,
  trackerLieu: true,
  trackerNote: true,
  trackerCoup: true,
  trackerTemps: true,
  trackerEquipe: false,
  trackerSexe: false,
  trackerTypes: true,
};

const PERMIS = {
  son: [true, false],
  fiche: [true, false],
  images: ["3d", "2d"],
  volume: ["faible", "moyen", "fort"],
  theme: ["nuit", "console"],
  disposition: ["large", "cote", "hybride", "unique"],
  commandes: ["auto", "clavier", "manette"],
  obs: [true, false],
  prevenir: [true, false],
  trackerTheme: ["classique", "violet", "clair"],
  trackerAdversaire: [true, false],
  trackerEffets: [true, false],
  trackerIcones: [true, false],
  trackerCouleurs: [true, false],
  trackerSoins: ["pourcent", "pv"],
  trackerBadges: [true, false],
  trackerLieu: [true, false],
  trackerNote: [true, false],
  trackerCoup: [true, false],
  trackerTemps: [true, false],
  trackerEquipe: [true, false],
  trackerSexe: [true, false],
  trackerTypes: [true, false],
  rendu: ["auto", "vulkan", "opengl"],
  nettete: [1, 2, 4, 6, 8],
  filtre: ["aucun", "anime4k", "xbrz", "bicubique"],
  contours: [0, 2, 4, 8],
  langue: ["auto", "fr", "en"],
};

const FONDS = ["auto", "image", "partie", "perso", "dessin"];

const reglages = () => ({
  ...DEFAUTS,
  ...lire(fReglages, {}),
  ...(process.env.CARTOUCHE_MUET ? { son: false } : {}),
});

/** « auto » : le français si Windows est en français, l'anglais partout ailleurs. */
const langueVoulue = () => {
  const l = reglages().langue;
  return l !== "auto" ? l : /^fr\b/i.test(app.getPreferredSystemLanguages()[0] ?? "") ? "fr" : "en";
};

const nouveautesNonLues = () => nouveautes.nonLues(reglages().versionLue, app.getVersion(), langueVoulue());

const marquerNouveautesLues = () =>
  ecrire(fReglages, { ...DEFAUTS, ...lire(fReglages, {}), versionLue: app.getVersion() });

const dossierCaptures = () => path.join(app.getPath("pictures"), "Cartouche");

module.exports = {
  fReglages,
  DEFAUTS,
  PERMIS,
  FONDS,
  reglages,
  langueVoulue,
  nouveautesNonLues,
  marquerNouveautesLues,
  dossierCaptures,
};
