// Où les autres émulateurs rangent leurs sauvegardes sur ce PC. Rien n'y est jamais écrit.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { LINUX } = require("./plateforme.cjs");
const rom = require("./rom.cjs");

const EXTENSIONS = [".sav", ".srm", ".dsv", ".sa1"];
const TAILLE_MAX = 2 ** 21;
const GARDEES = 60;

const estSauvegarde = (fichier) =>
  EXTENSIONS.includes(path.extname(fichier).toLowerCase()) || path.basename(fichier).toLowerCase() === "main";

const lister = (dossier) => {
  try {
    return fs.readdirSync(dossier, { withFileTypes: true });
  } catch {
    return [];
  }
};

/** Azahar et ses cousins : un dossier par jeu, au numéro du jeu. */
function de3ds(base) {
  const racine = path.join(base, "sdmc", "Nintendo 3DS", "0".repeat(32), "0".repeat(32), "title", "00040000");
  return rom.TITRES_3DS.map((titre) =>
    path.join(racine, titre.slice(8).toLowerCase(), "data", "00000001", "main"),
  );
}

const fichiersDe = (dossier) =>
  lister(dossier)
    .filter((entree) => entree.isFile() && estSauvegarde(entree.name))
    .map((entree) => path.join(dossier, entree.name));

/** RetroArch range parfois les sauvegardes par émulateur. */
const avecSousDossiers = (dossier) => [
  ...fichiersDe(dossier),
  ...lister(dossier)
    .filter((entree) => entree.isDirectory())
    .flatMap((entree) => fichiersDe(path.join(dossier, entree.name))),
];

function sousWindows() {
  const roaming = process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
  return {
    azahar: ["Azahar", "Citra", "Lime3DS", "Mandarine"].map((nom) => path.join(roaming, nom)),
    retroarch: [
      path.join(roaming, "RetroArch", "saves"),
      "C:\\RetroArch-Win64\\saves",
      "C:\\RetroArch\\saves",
    ],
  };
}

/** Une appli Flatpak a ses propres dossiers, dans ~/.var/app. */
function sousLinux(maison = os.homedir()) {
  const donnees = process.env.XDG_DATA_HOME || path.join(maison, ".local", "share");
  const reglages = process.env.XDG_CONFIG_HOME || path.join(maison, ".config");
  const flatpak = path.join(maison, ".var", "app");
  return {
    azahar: [
      ...["azahar-emu", "citra-emu", "lime3ds-emu", "mandarine-emu"].map((nom) => path.join(donnees, nom)),
      path.join(flatpak, "org.azahar_emu.Azahar", "data", "azahar-emu"),
      path.join(flatpak, "org.citra_emu.citra", "data", "citra-emu"),
      path.join(flatpak, "io.github.lime3ds.Lime3DS", "data", "lime3ds-emu"),
    ],
    retroarch: [
      path.join(reglages, "retroarch", "saves"),
      path.join(flatpak, "org.libretro.RetroArch", "config", "retroarch", "saves"),
    ],
  };
}

/** « jeux » : melonDS et mGBA écrivent à côté de la ROM. */
function chercher(jeux, { azahar, retroarch } = LINUX ? sousLinux() : sousWindows()) {
  const chemins = [
    ...azahar.flatMap(de3ds),
    ...retroarch.flatMap(avecSousDossiers),
    ...new Set(jeux.map((jeu) => path.dirname(jeu.chemin))),
  ].flatMap((chemin) => (estSauvegarde(chemin) ? [chemin] : avecSousDossiers(chemin)));
  return [...new Set(chemins)]
    .map((chemin) => ({ chemin, infos: fs.statSync(chemin, { throwIfNoEntry: false }) }))
    .filter(({ infos }) => infos?.isFile() && infos.size <= TAILLE_MAX)
    .map(({ chemin, infos }) => ({ chemin, date: infos.mtimeMs }))
    .sort((a, b) => b.date - a.date)
    .slice(0, GARDEES);
}

module.exports = { EXTENSIONS, TAILLE_MAX, chercher, estSauvegarde };
