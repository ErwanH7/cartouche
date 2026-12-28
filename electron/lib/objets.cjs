// Noms des objets et des natures, et ce que soigne chaque objet : tout est lu dans la ROM du joueur. Aussi, la poche des soins et celle des baies en mémoire.
const fs = require("fs");
const path = require("path");
const rpc = require("./rpc.cjs");

/** Archives des textes français puis anglais, archive des objets. */
const PLACES = {
  xy: ["a/0/7/5", "a/0/7/4", "a/2/2/0"],
  oras: ["a/0/7/4", "a/0/7/3", "a/1/9/7"],
  sm: ["a/0/3/3", "a/0/3/2", "a/0/1/9"],
  usum: ["a/0/3/3", "a/0/3/2", "a/0/1/9"],
};

/** Textes des générations 6 et 7 : chaque ligne a sa propre clé. */
function textes(b) {
  const s = b.readUInt32LE(12);
  return Array.from({ length: b.readUInt16LE(2) }, (_, i) => {
    const o = s + b.readInt32LE(s + 4 + i * 8);
    const l = b.readUInt16LE(s + 8 + i * 8);
    let k = (0x7c89 + i * 0x2983) & 0xffff;
    let r = "";
    for (let j = 0; j < l; j++) {
      const c = b.readUInt16LE(o + j * 2) ^ k;
      k = ((k << 3) | (k >>> 13)) & 0xffff;
      if (!c) break;
      r += String.fromCharCode(c);
    }
    return r;
  });
}

/** Octets d'un objet : états soignés, ranime ou non, PV rendus (255 = tout, 254 = la moitié, 253 = un quart). */
const ETATS = 0x10;
const RANIME = 0x12;
const PV = 0x1c;
const SOIN = 0x15;

function lire(rom, famille) {
  const [fr, en, objets] = PLACES[famille];
  const f = rom.garc(fr);
  const e = rom.garc(en);
  const o = rom.garc(objets);
  let io = -1;
  let na = -1;
  for (let i = 0; i < f.n && (io < 0 || na < 0); i++) {
    let t;
    try {
      t = textes(f.fichier(i));
    } catch {
      continue;
    }
    if (io < 0 && t[17] === "Potion" && t.length > 600) io = i;
    if (na < 0 && t[0] === "Hardi" && t.length < 60) na = i;
  }
  if (io < 0 || na < 0) throw new Error("Textes des objets absents");
  const [nf, ne, naf, nae] = [
    textes(f.fichier(io)),
    textes(e.fichier(io)),
    textes(f.fichier(na)),
    textes(e.fichier(na)),
  ];
  const soins = {};
  // Seulement les poches des soins et des baies : ailleurs, ces octets ont un autre sens.
  for (const i of [...Array(38).keys()].slice(17).concat(
    [42, 43, 54, 134, 504, 591, 708, 709, 852],
    Array.from({ length: 64 }, (_, k) => 149 + k),
  )) {
    const d = o.fichier(i);
    if (!d || d[RANIME] & 1) continue;
    const pv = d[SOIN] & 4 ? d[PV + 1] : 0;
    const etats = d[ETATS] & 0x3f;
    if (pv || etats) soins[i] = [pv, etats];
  }
  return {
    objets: nf.map((n, i) => [n, ne[i]]),
    natures: naf.slice(0, 25).map((n, i) => [n, nae[i]]),
    soins,
  };
}

/** Jeux DS : les noms viennent avec la fiche de la run. Les natures et les effets des objets ne changent pas d'un jeu à l'autre. */
const NATURES = [
  ["Hardi", "Hardy"],
  ["Solo", "Lonely"],
  ["Brave", "Brave"],
  ["Rigide", "Adamant"],
  ["Mauvais", "Naughty"],
  ["Assuré", "Bold"],
  ["Docile", "Docile"],
  ["Relax", "Relaxed"],
  ["Malin", "Impish"],
  ["Lâche", "Lax"],
  ["Timide", "Timid"],
  ["Pressé", "Hasty"],
  ["Sérieux", "Serious"],
  ["Jovial", "Jolly"],
  ["Naïf", "Naive"],
  ["Modeste", "Modest"],
  ["Doux", "Mild"],
  ["Discret", "Quiet"],
  ["Pudique", "Bashful"],
  ["Foufou", "Rash"],
  ["Calme", "Calm"],
  ["Gentil", "Gentle"],
  ["Malpoli", "Sassy"],
  ["Prudent", "Careful"],
  ["Bizarre", "Quirky"],
];

const PV_DS = {
  17: 20,
  26: 50,
  25: 200,
  24: 255,
  23: 255,
  30: 50,
  31: 60,
  32: 80,
  33: 100,
  34: 50,
  35: 200,
  43: 20,
  134: 20,
  155: 10,
  158: 253,
};

const ETATS_DS = [18, 19, 20, 21, 22, 23, 27, 36, 42, 54, 149, 150, 151, 152, 153, 157];

const SOINS_DS = Object.fromEntries(
  [...new Set([...Object.keys(PV_DS).map(Number), ...ETATS_DS])].map((i) => [
    i,
    [PV_DS[i] ?? 0, ETATS_DS.includes(i) ? 1 : 0],
  ]),
);

const deDs = (noms) => ({ objets: noms.map((n) => [n, n]), natures: NATURES, soins: SOINS_DS });

function donnees(rom, famille, f) {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {}
  const { Rom } = require("./romfs.cjs");
  const r = new Rom(rom);
  try {
    const d = lire(r, famille);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(d));
    return d;
  } finally {
    r.fermer();
  }
}

/** Poche des soins, suivie de celle des baies. « garde » (génération 7) : cette adresse doit contenir celle de la poche, sinon le sac n'est pas prêt. */
const SACS = {
  xy: { ou: 0x8c67ebc, n: 64 + 72 },
  oras: { ou: 0x8c6b5f0, n: 64 + 72 },
  sm: { ou: 0x330d647c, n: 64 + 67, garde: 0x330d6714 },
  usum: { ou: 0x330124a8, n: 60 + 67, garde: 0x3301275c },
};

async function sac(famille) {
  const s = SACS[famille];
  if (!s) return null;
  if (s.garde && (await rpc.lireMemoire(s.garde, 4)).readUInt32LE() !== s.ou) return null;
  const b = await rpc.lireMemoire(s.ou, s.n * 4);
  return Array.from({ length: s.n }, (_, i) => {
    const v = b.readUInt32LE(i * 4);
    return s.garde ? { id: v & 0x3ff, n: (v >>> 10) & 0x3ff } : { id: v & 0xffff, n: v >>> 16 };
  }).filter((x) => x.id && x.n);
}

/** Ce que le sac peut rendre à un Pokémon qui a « pvMax » PV : aucun objet ne compte pour plus que ses PV. */
function compter(l, soins, pvMax) {
  const r = { pv: 0, objets: 0, etats: 0 };
  for (const { id, n } of l) {
    const s = soins[id];
    if (!s) continue;
    if (s[0]) {
      r.pv +=
        n *
        Math.min(
          pvMax,
          s[0] === 255
            ? pvMax
            : s[0] === 254
              ? Math.floor(pvMax / 2)
              : s[0] === 253
                ? Math.floor(pvMax / 4)
                : s[0],
        );
      r.objets += n;
    }
    if (s[1]) r.etats += n;
  }
  return r;
}

module.exports = { deDs, textes, lire, donnees, sac, compter };
