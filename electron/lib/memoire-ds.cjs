// Lit l'équipe, le combat et le sac des jeux DS dans la mémoire de melonDS. Rien n'y est écrit.
// Places relevées dans NDS-Ironmon-Tracker (Brian0255, GPL-3.0) pour les cartouches américaines. Selon la langue, tout se décale : le décalage est mesuré ici.
const processus = require("./processus.cjs");
const { ORDRES, chiffre } = require("./memoire.cjs");
const { bits } = require("./badges.cjs");
const { generation } = require("./familles.cjs");
const TAILLE = 0x400000;
const TITRE = 0x3ffe00;
const DEBUT = 8;
const BLOC = 32;
const FIN = DEBUT + 4 * BLOC;

/** Trouve la mémoire de la DS dans celle de melonDS : la console y garde l'en-tête de la cartouche. */
function ouvrir(pid, code) {
  const p = processus.ouvrir(pid);
  for (const { base } of processus.zones(p, TAILLE))
    if (processus.lire(p, base + TITRE + 0x0c, 4)?.toString("latin1") === code)
      return {
        lire: (a, n) => processus.lire(p, base + (a & (TAILLE - 1)), n) ?? Buffer.alloc(n),
        fermer: () => processus.fermer(p),
      };
  processus.fermer(p);
  return null;
}

/** Déchiffre un Pokémon des générations 4 et 5. Rend null si l'emplacement est vide ou en cours d'écriture. */
function dechiffrer(brut) {
  const pid = brut.readUInt32LE(0);
  const somme = brut.readUInt16LE(6);
  if (!pid && !somme) return null;
  const b = Buffer.from(brut);
  const r = Buffer.from(brut);
  chiffre(b, DEBUT, FIN, somme);
  chiffre(b, FIN, b.length, pid);
  b.copy(r, FIN, FIN);
  const o = ORDRES[((pid >>> 13) & 31) % 24];
  for (let i = 0; i < 4; i++)
    b.copy(r, DEBUT + i * BLOC, DEBUT + o[i] * BLOC, DEBUT + (Number(o[i]) + 1) * BLOC);
  let s = 0;
  for (let i = DEBUT; i < FIN; i += 2) s = (s + r.readUInt16LE(i)) & 0xffff;
  const espece = r.readUInt16LE(8);
  const niveau = r[0x8c];
  return s === somme && espece > 0 && espece < 650 && niveau > 0 && niveau <= 100 ? r : null;
}

function decrire(r, gen) {
  const u16 = (i) => r.readUInt16LE(i);
  const pid = r.readUInt32LE(0);
  const dv = r.readUInt32LE(0x38);
  return {
    cle: pid,
    pid,
    espece: u16(8),
    forme: r[0x40] >> 3,
    femelle: !!(r[0x40] & 2),
    sansSexe: !!(r[0x40] & 4),
    brillant: (u16(0x0c) ^ u16(0x0e) ^ u16(0) ^ u16(2)) < 8,
    objet: u16(0x0a),
    exp: r.readUInt32LE(0x10),
    talent: r[0x15],
    nature: gen === 5 ? r[0x41] : pid % 25,
    oeuf: !!((dv >>> 30) & 1),
    attaques: [0, 1, 2, 3]
      .map((i) => ({ id: u16(0x28 + i * 2), pp: r[0x30 + i], plus: r[0x34 + i] }))
      .filter((a) => a.id),
    etat: r.readUInt32LE(0x88),
    niveau: r[0x8c],
    pv: u16(0x8e),
    stats: [0x90, 0x92, 0x94, 0x98, 0x9a, 0x96].map(u16),
  };
}

const maxPp = (a, donnees) => {
  const d = donnees?.attaques[a.id];
  return d ? d[6] + Math.floor((d[6] * (a.plus ?? 0)) / 5) : a.pp;
};

/** Un Pokémon hors du terrain, comme un combattant sans changement de statistiques. */
const enReserve = (p, donnees) => ({
  pid: p.pid,
  espece: p.espece,
  forme: p.forme,
  femelle: p.femelle,
  sansSexe: p.sansSexe,
  brillant: p.brillant,
  pv: p.pv,
  pvMax: p.stats[0],
  objet: p.objet,
  talent: p.talent,
  niveau: p.niveau,
  boosts: [0, 0, 0, 0, 0, 0, 0],
  attaques: p.attaques.map((a) => ({ id: a.id, pp: a.pp, ppMax: maxPp(a, donnees) })),
});

const plausible = (c) =>
  c.espece > 0 &&
  c.espece < 650 &&
  c.pvMax > 0 &&
  c.pvMax < 1000 &&
  c.pv <= c.pvMax &&
  c.niveau > 0 &&
  c.niveau <= 100 &&
  c.boosts.every((x) => x >= -6 && x <= 6) &&
  c.attaques.length > 0;

/** Range les adversaires avec leur « actif » ; null si rien ne tient debout. */
function monter(equipe, miens, eux, moiActif, euxActif) {
  const moi = equipe.map((p) => miens.find((x) => x.pid === p.pid));
  if (!moi.length || moi.some((x) => !x) || !eux.length) return null;
  moi.actif = moi.findIndex((x) => x.pid === moiActif);
  eux.actif = euxActif;
  return moi.actif < 0 || !eux[euxActif] ? null : { moi, eux };
}

/* ---- Génération 4 : tout est rangé derrière un même pointeur. ---- */
const QUATRE = {
  dp: {
    pointeur: 0xb70,
    equipe: 0x2ac,
    badges: [0x292],
    lieu: 0x144c,
    dresseur: 0x42a8e,
    miens: 0x4c7d8,
    eux: 0x4cd88,
    terrain: 0x48580,
    sac: 0xd54,
    sacCombat: 0x4546c,
  },
  pt: {
    pointeur: 0xba8,
    equipe: 0xb4,
    badges: [0x96],
    lieu: 0x239b0,
    dresseur: 0x4189e,
    miens: 0x4b8ac,
    eux: 0x4be5c,
    terrain: 0x475b8,
    sac: 0xb60,
    sacCombat: 0x442bc,
  },
  hgss: {
    pointeur: 0xba8,
    equipe: 0xa8,
    badges: [0x8e, 0x93],
    lieu: 0x25fe4,
    dresseur: 0x440aa,
    miens: 0x4ea98,
    eux: 0x4f068,
    terrain: 0x49e14,
    sac: 0xb74,
    sacCombat: 0x46ad8,
  },
};

const POKE4 = 236;
const STRUCT = 0xc0;

function quatre(j, lire) {
  let base = 0;
  const u32 = (a) => lire(a, 4).readUInt32LE(0);
  const enRam = (a) => a >= 0x02000000 && a < 0x02400000;
  const nombre = (b) => {
    const n = u32(b + j.equipe - 4);
    return n >= 1 && n <= 6 ? n : 0;
  };
  const liste = (a, n) => {
    const b = lire(a, POKE4 * n);
    const l = [];
    for (let i = 0; i < n; i++) {
      const r = dechiffrer(b.subarray(i * POKE4, (i + 1) * POKE4));
      if (!r) break;
      l.push(decrire(r, 4));
    }
    return l;
  };
  const bonne = (b) => enRam(b) && nombre(b) && liste(b + j.equipe, 1).length === 1;
  function trouver() {
    if (base && bonne(base)) return base;
    base = 0;
    // La place du pointeur bouge un peu d'une langue à l'autre.
    for (const a of [j.pointeur, ...Array.from({ length: 0x60 }, (_, i) => 0xb00 + i * 4)]) {
      const p = u32(a);
      if (!enRam(p)) continue;
      const b = u32(p + 0x20);
      if (bonne(b)) return (base = b);
    }
    return 0;
  }
  function terrain(k, donnees) {
    const b = lire(base + j.terrain + k * STRUCT, STRUCT);
    const u16 = (i) => b.readUInt16LE(i);
    const s = [...b.subarray(0x18, 0x20)].map((x) => x - 6);
    // Ordre du jeu : PV, attaque, défense, vitesse, att. spé., déf. spé., précision, esquive.
    const c = {
      pid: b.readUInt32LE(0x68),
      espece: u16(0),
      pv: u16(0x4c),
      pvMax: u16(0x50),
      objet: u16(0x78),
      talent: b[0x27],
      niveau: b[0x34],
      boosts: [s[1], s[2], s[4], s[5], s[3], s[6], s[7]],
      attaques: [0, 1, 2, 3]
        .map((i) => ({ id: u16(0xc + i * 2), pp: b[0x2c + i], plus: b[0x30 + i] }))
        .filter((a) => a.id),
    };
    c.attaques = c.attaques.map((a) => ({ id: a.id, pp: a.pp, ppMax: maxPp(a, donnees) }));
    return plausible(c) ? c : null;
  }
  return {
    equipe() {
      const b = trouver();
      return b ? liste(b + j.equipe, nombre(b)) : [];
    },
    combat(equipe, donnees) {
      if (!base) return null;
      const moi = terrain(0, donnees);
      const eux = terrain(1, donnees);
      if (!moi || !eux) return null;
      const miens = liste(base + j.miens, equipe.length).map((p) => enReserve(p, donnees));
      const l = liste(base + j.eux, 6);
      const le = l.map((p) => enReserve(p, donnees));
      const i = l.findIndex((p) => p.pid === eux.pid);
      const k = miens.findIndex((p) => p.pid === moi.pid);
      if (i < 0 || k < 0) return null;
      const { objet: _o, ...sur } = moi;
      const { objet: _p, ...sien } = eux;
      miens[k] = { ...miens[k], ...sur };
      le[i] = { ...le[i], ...sien };
      return monter(equipe, miens, le, moi.pid, i);
    },
    sac(combat) {
      return base ? poche(lire(base + (combat ? j.sacCombat : j.sac), (40 + 64) * 4)) : null;
    },
    badges: () => (base ? j.badges.flatMap((o) => bits(lire(base + o, 1))) : null),
    /** 0 : aucune carte n'est encore chargée. */
    lieu: () => (base && lire(base + j.lieu, 2).readUInt16LE()) || null,
    /** Pendant un combat : aucun dresseur en face. */
    sauvage: () => !!base && lire(base + j.dresseur, 2).readUInt16LE() === 0,
    places: () => ({ base }),
  };
}

const poche = (b) =>
  Array.from({ length: b.length >> 2 }, (_, i) => ({
    id: b.readUInt16LE(i * 4),
    n: b.readUInt16LE(i * 4 + 2),
  })).filter((x) => x.id && x.id < 1000 && x.n && x.n < 1000);

/* ---- Génération 5 : places fixes dans Noir et Blanc, derrière un pointeur dans Noir 2 et Blanc 2. ---- */
const CINQ = {
  nb: {
    equipe: 0x2349b4,
    combat: 0x269838,
    sac: 0x234784,
    badges: 0x23cdb0,
    lieu: 0x2592b2,
    dresseur: 0x2697be,
  },
  nb2: {
    pointeur: 0x24,
    equipe: 0x19728,
    combat: 0x526a8,
    sac: 0x194f8,
    badges: 0x21a24,
    lieu: 0x41b5c,
    dresseur: 0x5262e,
  },
};

const POKE5 = 220;
const CASES = 48 + 64;

function cinq(j, lire) {
  let ici = 0;
  const ram = (a) => a >= 0x02000000 && a < 0x02400000;
  const u32 = (a) => lire(a, 4).readUInt32LE(0);
  const liste = (a, n) => {
    const b = lire(a, POKE5 * n);
    const l = [];
    for (let i = 0; i < n; i++) {
      const r = dechiffrer(b.subarray(i * POKE5, (i + 1) * POKE5));
      if (!r) break;
      l.push(decrire(r, 5));
    }
    return l;
  };
  const valable = (a) => {
    const b = lire(a - 8, 8);
    const n = b.readUInt32LE(4);
    return b.readUInt32LE(0) === 6 && n >= 1 && n <= 6 && liste(a, 1).length === 1;
  };
  const attendue = () => {
    const p = j.pointeur ? u32(j.pointeur) : 0x02000000;
    return j.pointeur && !ram(p) ? 0 : p + j.equipe;
  };
  let prochain = 0;
  function trouver() {
    if (ici && valable(ici)) return ici;
    ici = 0;
    const a = attendue();
    if (a && valable(a)) return (ici = a);
    // Autre langue : on cherche « 6 places, tant de Pokémon, puis un Pokémon lisible ». Au plus toutes les cinq secondes.
    if (Date.now() < prochain) return 0;
    prochain = Date.now() + 5000;
    const b = lire(0x02000000, TAILLE);
    let mieux = 0;
    for (let i = 0; i + 8 + POKE5 < b.length; i += 4) {
      if (b.readUInt32LE(i) !== 6) continue;
      const n = b.readUInt32LE(i + 4);
      if (n < 1 || n > 6 || !dechiffrer(b.subarray(i + 8, i + 8 + POKE5))) continue;
      const x = 0x02000000 + i + 8;
      if (!mieux || Math.abs(x - a) < Math.abs(mieux - a)) mieux = x;
    }
    return (ici = mieux);
  }
  const vers = (a) => ici - j.equipe + a;
  function lireCombattant(a, donnees) {
    if (!ram(a)) return null;
    const b = lire(a, 0x140);
    const u16 = (i) => b.readUInt16LE(i);
    const pk = b.readUInt32LE(0);
    const r = ram(pk) && dechiffrer(lire(pk, POKE5));
    if (!r) return null;
    const p = decrire(r, 5);
    const c = {
      ...enReserve(p, donnees),
      pv: u16(0x10),
      pvMax: u16(0x0e),
      niveau: b[0x18],
      boosts: [...b.subarray(0xfc, 0x103)].map((x) => x - 6),
      attaques: [0, 1, 2, 3]
        .map((i) => ({ id: u16(0x104 + i * 14), pp: b[0x106 + i * 14], ppMax: b[0x107 + i * 14] }))
        .filter((x) => x.id),
    };
    return plausible(c) && c.attaques.every((x) => x.pp <= x.ppMax && x.ppMax <= 64) ? c : null;
  }
  return {
    equipe() {
      const a = trouver();
      return a ? liste(a, u32(a - 4)) : [];
    },
    combat(equipe, donnees) {
      if (!ici) return null;
      const t = lire(vers(j.combat), 0x38);
      const l = (o) =>
        Array.from({ length: 6 }, (_, i) => t.readUInt32LE(o + i * 4))
          .filter(Boolean)
          .map((a) => lireCombattant(a, donnees))
          .filter(Boolean);
      const miens = l(0);
      const eux = l(0x1c);
      return miens.length ? monter(equipe, miens, eux, miens[0].pid, 0) : null;
    },
    sac() {
      return ici ? poche(lire(vers(j.sac), CASES * 4)) : null;
    },
    badges: () => (ici ? bits(lire(vers(j.badges), 1)) : null),
    lieu: () => (ici && lire(vers(j.lieu), 2).readUInt16LE()) || null,
    sauvage: () => !!ici && lire(vers(j.dresseur), 2).readUInt16LE() === 0,
    places: () => ({ equipe: ici, combat: vers(j.combat) }),
  };
}

const creer = (famille, lire) =>
  generation(famille) === 4 ? quatre(QUATRE[famille], lire) : cinq(CINQ[famille], lire);

module.exports = { ouvrir, creer, dechiffrer, decrire };
