// Le dossier de jeux : on le parcourt avec ses sous-dossiers et on range ce qu'on reconnaît par console. Lecture seule, rien n'est déplacé.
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
  gba: {
    AXV: "Pokémon Rubis",
    AXP: "Pokémon Saphir",
    BPE: "Pokémon Émeraude",
    BPR: "Pokémon Rouge Feu",
    BPG: "Pokémon Vert Feuille",
  },
  gb: { AAU: "Pokémon Or", AAX: "Pokémon Argent", BYT: "Pokémon Cristal", BXT: "Pokémon Cristal" },
};

const TITRES = [
  ["POKEMON RED", "Pokémon Rouge"],
  ["POKEMON GREEN", "Pokémon Vert"],
  ["POKEMON BLUE", "Pokémon Bleu"],
  ["POKEMON YEL", "Pokémon Jaune"],
];

const POKEMON = /pok[eé]mon/i;
const ordre = [...Object.values(CODES.gba), ...TITRES.map((x) => x[1]), ...Object.values(CODES.gb)];

function entete(fichier, n) {
  const fd = fs.openSync(fichier, "r");
  try {
    const b = Buffer.alloc(n);
    return b.subarray(0, fs.readSync(fd, b, 0, n, 0)).toString("latin1");
  } finally {
    fs.closeSync(fd);
  }
}

/** « Pokemon_X (Europe) [b1].nds » devient « Pokémon X ». */
const deFichier = (f) =>
  path
    .basename(f, path.extname(f))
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
  const s = entete(fichier, 0x150);
  const code =
    console_ === "ds"
      ? s.slice(0x0c, 0x0f)
      : console_ === "gba"
        ? s.slice(0xac, 0xaf)
        : s.slice(0x13f, 0x142);
  const connu =
    CODES[console_]?.[code] ??
    (console_ === "gb" ? TITRES.find(([x]) => s.slice(0x134, 0x144).startsWith(x))?.[1] : undefined);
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
    const [d, p] = pile.pop();
    let l;
    try {
      l = await fs.promises.readdir(d, { withFileTypes: true });
    } catch (e) {
      if (p) continue;
      throw new Souci("Ce dossier est introuvable ou Windows refuse de l'ouvrir.");
    }
    for (const x of l.sort((a, b) => a.name.localeCompare(b.name))) {
      if (++vus > MAX)
        throw new Souci("Ce dossier contient trop de fichiers. Choisis plutôt celui où tu ranges tes jeux.");
      if (x.isDirectory()) {
        if (p < PROFONDEUR && !/^[.$]|^System Volume Information$/i.test(x.name))
          pile.push([path.join(d, x.name), p + 1]);
      } else if (x.isFile()) yield path.join(d, x.name);
    }
  }
}

/** @returns {{ roms: object[], autres: { cle: string, console: string, nom: string, chemin: string }[], soucis: { fichier: string, texte: string }[], ignores: number, archives: number, doubles: number }} */
async function parcourir(dossier) {
  const r = { roms: [], autres: [], soucis: [], ignores: 0, archives: 0, doubles: 0 };
  const pris = new Set();
  for await (const f of fichiers(dossier)) {
    const ext = path.extname(f).toLowerCase();
    const c = EXTENSIONS[ext];
    if (ARCHIVES.has(ext)) {
      r.archives++;
      continue;
    }
    if (!c) continue;
    try {
      if (c === "3ds" || c === "ds") {
        if (ext === ".cia" && !POKEMON.test(path.basename(f))) {
          r.ignores++;
          continue;
        }
        let x;
        try {
          x = rom.analyser(f);
        } catch (e) {
          if (c === "3ds" || !e.autreJeu || !nommer(f, c)) throw e;
        }
        if (!x) {
          r.autres.push({ cle: cleDe(c, f), console: c, nom: deFichier(f), chemin: f });
          continue;
        }
        if (r.roms.some((y) => y.cle === x.cle)) r.doubles++;
        else r.roms.push(x);
        continue;
      }
      const x = nommer(f, c);
      if (!x) {
        r.ignores++;
        continue;
      }
      // Une deuxième version du même jeu garde le nom de son fichier : autre langue, ou jeu modifié.
      const deja = pris.has(c + x.nom);
      pris.add(c + x.nom);
      r.autres.push({ cle: cleDe(c, f), console: c, nom: deja && x.connu ? deFichier(f) : x.nom, chemin: f });
    } catch (e) {
      if (e.autreJeu) r.ignores++;
      else
        r.soucis.push({
          fichier: path.relative(dossier, f),
          texte: e instanceof Souci ? e.message : t("Impossible de lire ce fichier."),
        });
    }
  }
  const rang = (x) => {
    const i = ordre.indexOf(x.nom);
    return i < 0 ? 999 : i;
  };
  const k = (x) => CONSOLES.findIndex((y) => y[0] === x.console);
  r.autres.sort((a, b) => k(a) - k(b) || rang(a) - rang(b) || a.nom.localeCompare(b.nom));
  return r;
}

module.exports = { CONSOLES, CODES, TITRES, parcourir, deFichier };
