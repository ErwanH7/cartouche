// Le dossier de jeux : on le parcourt avec ses sous-dossiers et on range ce qu'on reconnaît par console.
// Lecture seule, rien n'est déplacé.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const rom = require("./rom.cjs");
const { Souci } = require("./util.cjs");
const { t } = require("./langue.cjs");

const CONSOLES = [
  ["3ds", "3DS"],
  ["switch", "Switch"],
  ["ds", "DS"],
  ["gba", "GBA"],
  ["gb", "Game Boy"],
];

const EXTENSIONS = {
  ".3ds": "3ds",
  ".cci": "3ds",
  ".cxi": "3ds",
  ".cia": "3ds",
  ".nds": "ds",
  ".gba": "gba",
  ".gb": "gb",
  ".gbc": "gb",
  ".nsp": "switch",
  ".xci": "switch",
};

const ARCHIVES = new Set([".zip", ".7z", ".rar"]);
const MAX = 100000;
const PROFONDEUR = 12;

/** Trois premières lettres du code du jeu, relevées dans UPR FVX. La quatrième est la langue. */
const CODES = {
  gb: { AAU: "Pokémon Or", AAX: "Pokémon Argent", BYT: "Pokémon Cristal", BXT: "Pokémon Cristal" },
};

const TITRES = [
  ["POKEMON RED", "Pokémon Rouge"],
  ["POKEMON GREEN", "Pokémon Vert"],
  ["POKEMON BLUE", "Pokémon Bleu"],
  ["POKEMON YEL", "Pokémon Jaune"],
];

const POKEMON = /pok[eé]mon/i;
const ordre = [...TITRES.map((x) => x[1]), ...Object.values(CODES.gb)];

function entete(fichier, taille) {
  const descripteur = fs.openSync(fichier, "r");
  try {
    const b = Buffer.alloc(taille);
    return b.subarray(0, fs.readSync(descripteur, b, 0, taille, 0)).toString("latin1");
  } finally {
    fs.closeSync(descripteur);
  }
}

/** « Pokemon_X (Europe) [b1].nds » devient « Pokémon X ». */
const deFichier = (fichier) =>
  path
    .basename(fichier, path.extname(fichier))
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(POKEMON, "Pokémon");

/** Nom d'un jeu que Cartouche ne lance pas encore, ou null si ce n'est pas un Pokémon. */
function nommer(fichier, console_) {
  const nom = path.basename(fichier);
  if (console_ === "switch")
    return POKEMON.test(nom) && !/\b(update|dlc)\b|\[[0-9a-f]{13}(?!000)[0-9a-f]{3}\]/i.test(nom)
      ? { nom: deFichier(fichier), connu: false }
      : null;
  const tete = entete(fichier, 0x150);
  const code = console_ === "gb" ? tete.slice(0x13f, 0x142) : "";
  const connu =
    CODES[console_]?.[code] ??
    (console_ === "gb" ? TITRES.find(([x]) => tete.slice(0x134, 0x144).startsWith(x))?.[1] : undefined);
  return connu
    ? { nom: connu, connu: true }
    : POKEMON.test(nom)
      ? { nom: deFichier(fichier), connu: false }
      : null;
}

const cleDe = (c, f) => `${c}-${crypto.createHash("sha256").update(f).digest("hex").slice(0, 12)}`;

async function* fichiers(dossier) {
  const pile = [[dossier, 0]];
  let vus = 0;
  while (pile.length) {
    const [courant, profondeur] = pile.pop();
    let entrees;
    try {
      entrees = await fs.promises.readdir(courant, { withFileTypes: true });
    } catch (e) {
      if (profondeur) continue;
      throw new Souci("Ce dossier est introuvable ou le système refuse de l'ouvrir.");
    }
    for (const x of entrees.sort((a, b) => a.name.localeCompare(b.name))) {
      if (++vus > MAX)
        throw new Souci("Ce dossier contient trop de fichiers. Choisis plutôt celui où tu ranges tes jeux.");
      if (x.isDirectory()) {
        if (profondeur < PROFONDEUR && !/^[.$]|^System Volume Information$/i.test(x.name))
          pile.push([path.join(courant, x.name), profondeur + 1]);
      } else if (x.isFile()) yield path.join(courant, x.name);
    }
  }
}

/** Les jeux du dossier avec leur taille et leur date, sans les ouvrir : de quoi savoir s'il a changé. */
async function releve(dossier) {
  const trouves = [];
  for await (const fichier of fichiers(dossier)) {
    if (!EXTENSIONS[path.extname(fichier).toLowerCase()]) continue;
    const x = await fs.promises.stat(fichier).catch(() => null);
    if (x) trouves.push(`${fichier}|${x.size}|${x.mtimeMs}`);
  }
  return trouves.sort().join("\n");
}

/**
 * @returns {{ roms: object[], autres: { cle: string, console: string, nom: string, chemin: string }[],
 * soucis: { fichier: string, texte: string }[], ignores: number, archives: number, doubles: number }}
 */
async function parcourir(dossier) {
  const bilan = { roms: [], autres: [], soucis: [], ignores: 0, archives: 0, doubles: 0 };
  const pris = new Set();
  for await (const fichier of fichiers(dossier)) {
    const ext = path.extname(fichier).toLowerCase();
    const console = EXTENSIONS[ext];
    if (ARCHIVES.has(ext)) {
      bilan.archives++;
      continue;
    }
    if (!console) continue;
    try {
      if (console === "3ds" || console === "ds" || console === "gba") {
        if (ext === ".cia" && !POKEMON.test(path.basename(fichier))) {
          bilan.ignores++;
          continue;
        }
        let x;
        try {
          x = rom.analyser(fichier);
          // Un jeu modifié : reconnu, mais pas pris à la place de l'original.
          if (console === "gba" && !x.connue) x = null;
        } catch (e) {
          if (console === "3ds" || !e.autreJeu || !nommer(fichier, console)) throw e;
        }
        if (!x) {
          bilan.autres.push({
            cle: cleDe(console, fichier),
            console,
            nom: deFichier(fichier),
            chemin: fichier,
          });
          continue;
        }
        if (bilan.roms.some((y) => y.cle === x.cle)) bilan.doubles++;
        else bilan.roms.push(x);
        continue;
      }
      const x = nommer(fichier, console);
      if (!x) {
        bilan.ignores++;
        continue;
      }
      // Une deuxième version du même jeu garde le nom de son fichier : autre langue, ou jeu modifié.
      const deja = pris.has(console + x.nom);
      pris.add(console + x.nom);
      bilan.autres.push({
        cle: cleDe(console, fichier),
        console,
        nom: deja && x.connu ? deFichier(fichier) : x.nom,
        chemin: fichier,
      });
    } catch (erreur) {
      if (erreur.autreJeu) bilan.ignores++;
      else
        bilan.soucis.push({
          fichier: path.relative(dossier, fichier),
          texte: erreur instanceof Souci ? erreur.message : t("Impossible de lire ce fichier."),
        });
    }
  }
  const rang = (x) => {
    const i = ordre.indexOf(x.nom);
    return i < 0 ? 999 : i;
  };
  const k = (x) => CONSOLES.findIndex((y) => y[0] === x.console);
  bilan.autres.sort((a, b) => k(a) - k(b) || rang(a) - rang(b) || a.nom.localeCompare(b.nom));
  return bilan;
}

module.exports = { CONSOLES, CODES, TITRES, parcourir, releve, deFichier };
