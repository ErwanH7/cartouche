// Lit l'équipe du joueur et le combat en cours dans la mémoire du jeu. Rien n'y est écrit.
// Adresses : contrôlées en jeu, et recoupées avec Citra-Tracker-v2 (kcblack42), qui lit les mêmes jeux.
const rpc = require("./rpc.cjs");
const PLACE = 484;
const BLOC = 56;
const DEBUT = 8;
const FIN = DEBUT + 4 * BLOC;
const PK = 232;
const COMPLET = 260;

/** Ordre des quatre blocs selon la clé du Pokémon : place de A, B, C et D dans les données mélangées. */
const ORDRES = [
  "0123",
  "0132",
  "0213",
  "0312",
  "0231",
  "0321",
  "1023",
  "1032",
  "2013",
  "3012",
  "2031",
  "3021",
  "1203",
  "1302",
  "2103",
  "3102",
  "2301",
  "3201",
  "1230",
  "1320",
  "2130",
  "3120",
  "2310",
  "3210",
];

function chiffre(b, de, a, graine) {
  let s = graine;
  for (let i = de; i + 1 < a; i += 2) {
    s = (Math.imul(s, 0x41c64e6d) + 0x6073) >>> 0;
    b.writeUInt16LE(b.readUInt16LE(i) ^ (s >>> 16), i);
  }
}

/** Déchiffre un Pokémon (format des générations 6 et 7). Rend null si l'emplacement est vide ou en cours d'écriture. */
function dechiffrer(brut) {
  const cle = brut.readUInt32LE(0);
  if (!cle && !brut.readUInt16LE(DEBUT)) return null;
  const b = Buffer.from(brut);
  const r = Buffer.from(brut);
  chiffre(b, DEBUT, FIN, cle);
  if (b.length > PK) chiffre(b, PK, b.length, cle);
  const o = ORDRES[((cle >>> 13) & 31) % 24];
  b.copy(r, PK, PK);
  for (let i = 0; i < 4; i++)
    b.copy(r, DEBUT + i * BLOC, DEBUT + o[i] * BLOC, DEBUT + (Number(o[i]) + 1) * BLOC);
  let somme = 0;
  for (let i = DEBUT; i < FIN; i += 2) somme = (somme + r.readUInt16LE(i)) & 0xffff;
  const espece = r.readUInt16LE(8);
  return somme === r.readUInt16LE(6) && espece > 0 && espece <= 807 ? r : null;
}

/** Champs utiles à la fiche. */
function decrire(r) {
  const u16 = (i) => r.readUInt16LE(i);
  const dv = r.readUInt32LE(0x74);
  const complet = r.length >= COMPLET;
  return {
    cle: r.readUInt32LE(0),
    pid: r.readUInt32LE(0x18),
    espece: u16(8),
    forme: r[0x1d] >> 3,
    femelle: ((r[0x1d] >> 1) & 3) === 1,
    sansSexe: ((r[0x1d] >> 1) & 3) === 2,
    brillant: (u16(0x0c) ^ u16(0x0e) ^ u16(0x18) ^ u16(0x1a)) < 16,
    objet: u16(0x0a),
    exp: r.readUInt32LE(0x10),
    talent: r[0x14],
    nature: r[0x1c],
    oeuf: !!((dv >>> 30) & 1),
    attaques: [0, 1, 2, 3]
      .map((i) => ({ id: u16(0x5a + i * 2), pp: r[0x62 + i], plus: r[0x66 + i] }))
      .filter((a) => a.id),
    ...(complet
      ? {
          etat: r.readUInt32LE(0xe8),
          niveau: r[0xec],
          pv: u16(0xf0),
          stats: [0xf2, 0xf4, 0xf6, 0xfa, 0xfc, 0xf8].map(u16),
        }
      : {}),
  };
}

/** « equipe » : premier emplacement. Combat, génération 7 : une seule liste, les adversaires à partir de la place 12. Génération 6 : une liste par sorte de combat, les adversaires juste après l'équipe. */
const SIX = { pas: 580, tout: 24, boosts: 0xf8, attaques: 0x10a };
const SEPT = { pas: 0x330, tout: 18, boosts: 0x1de, attaques: 0x1f0, rang: 12 };

/** « lieu » : le numéro de la carte où se trouve le joueur. En génération 7, il est suivi de la position du personnage. */
const JEUX = {
  xy: {
    lieu: 0x8c67180,
    equipe: 0x8ce1ce8,
    combat: { ...SIX, listes: [0x8203ed4, 0x82059e4] },
  },
  oras: { lieu: 0x8c6a894, equipe: 0x8cf727c, combat: { ...SIX, listes: [0x8204200, 0x8205d10] } },
  sm: { lieu: 0x3417e73e, equipe: 0x34195e10, combat: { ...SEPT, listes: [0x3000975c] } },
  usum: { lieu: 0x33f6d74a, equipe: 0x33f7fa44, combat: { ...SEPT, listes: [0x3000975c] } },
};

// En mémoire, 112 octets propres au jeu séparent le Pokémon de ses statistiques d'équipe.
const STATS = PK + 112;

const extraire = (b, i) =>
  dechiffrer(
    Buffer.concat([
      b.subarray(i * PLACE, i * PLACE + PK),
      b.subarray(i * PLACE + STATS, i * PLACE + STATS + COMPLET - PK),
    ]),
  );

async function equipe(famille) {
  const b = await rpc.lireMemoire(JEUX[famille].equipe, PLACE * 6);
  return [0, 1, 2, 3, 4, 5]
    .map((i) => extraire(b, i))
    .filter(Boolean)
    .map(decrire);
}

/** Un Pokémon au combat, ou null si la place est vide. Après un combat, le jeu réutilise cette mémoire : tout ce qui est invraisemblable est écarté. */
function combattant(b, i, c) {
  const p = b.subarray(i * c.pas, (i + 1) * c.pas);
  const u16 = (o) => p.readUInt16LE(o);
  const pvMax = u16(2);
  const pv = u16(4);
  const niveau = p[12];
  const boosts = [...p.subarray(c.boosts, c.boosts + 7)];
  if (
    !u16(0) ||
    u16(0) > 807 ||
    !pvMax ||
    pvMax > 999 ||
    pv > pvMax ||
    !niveau ||
    niveau > 100 ||
    boosts.some((x) => x > 12)
  )
    return null;
  const attaques = [0, 1, 2, 3]
    .map((k) => {
      const o = c.attaques + k * 14;
      return { id: u16(o), pp: p[o + 2], ppMax: p[o + 3] };
    })
    .filter((a) => a.id);
  if (!attaques.length || attaques.some((a) => a.id > 728 || a.pp > a.ppMax || a.ppMax > 64)) return null;
  // Ordre du jeu : attaque, défense, att. spé., déf. spé., vitesse, précision, esquive. 0 = neutre.
  return {
    espece: u16(0),
    pv,
    pvMax,
    objet: u16(8),
    talent: u16(10),
    niveau,
    boosts: boosts.map((x) => x - 6),
    attaques,
  };
}

/** Trie les places lues : les miennes suivent l'ordre de l'équipe, puis viennent les adversaires. null si aucun combat n'est en cours. */
function trier(b, c, equipe) {
  const l = Array.from({ length: Math.floor(b.length / c.pas) }, (_, i) => combattant(b, i, c));
  const n = equipe.length;
  if (!n || !equipe.every((p, i) => l[i] && l[i].espece === p.espece)) return null;
  // En génération 6, une seconde copie de la liste suit la première : mon premier Pokémon en marque le début.
  const premier = (x) =>
    !c.rang &&
    x.espece === l[0].espece &&
    x.pvMax === l[0].pvMax &&
    x.attaques.every((a, i) => a.id === l[0].attaques[i]?.id);
  const debut = c.rang ?? n;
  const eux = [];
  for (let i = debut; i < l.length && eux.length < 6 && l[i] && !premier(l[i]); i++) eux.push(l[i]);
  return eux.length ? { moi: l.slice(0, n), eux } : null;
}

/** Génération 7 : le jeu réserve cette place pour les données du dresseur adverse, et la marque de ces deux lettres. */
const DRESSEUR = 0x30034cb8;
const contreDresseur = async () => (await rpc.lireMemoire(DRESSEUR, 4)).toString("latin1", 0, 2) === "DU";

/** La carte où se trouve le joueur, ou null si le jeu ne la donne pas à cet instant. */
async function lieu(famille) {
  const b = await rpc.lireMemoire(JEUX[famille].lieu, 14);
  if (!JEUX[famille].combat.rang) return b.readUInt16LE();
  // Pendant un combat, Soleil et Lune réutilisent cette mémoire : la position n'a alors plus de sens.
  const place = [b.readFloatLE(2), b.readFloatLE(10)];
  return place.every((x) => x > 1 && x < 1e6) ? b.readUInt16LE() : null;
}

async function combat(famille, equipe) {
  const c = JEUX[famille].combat;
  if (!c || !equipe.length) return null;
  for (const [i, a] of c.listes.entries()) {
    const r = trier(await rpc.lireMemoire(a, c.pas * (c.rang ? c.tout : equipe.length + 6)), c, equipe);
    // Génération 6 : les combats sauvages ont leur propre liste, la première.
    if (r) return { ...r, sauvage: c.rang ? !(await contreDresseur()) : i === 0 };
  }
  return null;
}

module.exports = { ORDRES, chiffre, combat, lieu, trier, JEUX, dechiffrer, decrire, extraire, equipe };
