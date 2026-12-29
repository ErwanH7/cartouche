const { vecteur24 } = require("./commandes.cjs");

/**
 * Lit les sommets d'après les commandes graphiques. « echelles » : ce que vaut l'unité de chaque
 * attribut.
 */
function sommets(c, tampon, nombre, echelles, decalage, kFixe = 1) {
  const { reg, fixe } = c;
  const fmt = BigInt(reg[0x201] ?? 0) | (BigInt(reg[0x202] ?? 0) << 32n);
  const att = BigInt(reg[0x204] ?? 0) | (BigInt((reg[0x205] ?? 0) & 0xffff) << 32n);
  const perm = BigInt(reg[0x2bb] ?? 0) | (BigInt(reg[0x2bc] ?? 0) << 32n);
  const pas = ((reg[0x205] ?? 0) >>> 16) & 0xff;
  const quartet = (x, i) => Number((x >> BigInt(i * 4)) & 15n);
  const total = (reg[0x242] & 15) + 1;
  const champs = {};
  let place = 0;
  for (let i = 0; i < total; i++) {
    if ((fmt >> BigInt(48 + i)) & 1n) {
      const n = quartet(perm, i);
      if (fixe[i]) champs[n] = { fixe: vecteur24(fixe[i]).map((x) => x * (n === 3 ? kFixe : 1)) };
      continue;
    }
    const attribut = quartet(att, i);
    const nom = quartet(perm, attribut);
    const format = quartet(fmt, attribut);
    const genre = format & 3;
    const taille = (format >> 2) + 1;
    if (genre > 1) place += place & 1;
    champs[nom] = { o: place, genre, n: taille, k: echelles(nom, genre) };
    place += taille * [1, 1, 2, 4][genre];
  }
  const lire = (nom, defaut) => {
    const x = champs[nom];
    const valeurs = new Float32Array(nombre * 4);
    for (let i = 0; i < nombre; i++) {
      valeurs.set(x?.fixe ?? defaut, i * 4);
      if (x && !x.fixe)
        for (let j = 0; j < x.n; j++) {
          const lecture = i * pas + x.o;
          valeurs[i * 4 + j] =
            x.k *
            (x.genre === 0
              ? tampon.readInt8(lecture + j)
              : x.genre === 1
                ? tampon[lecture + j]
                : x.genre === 2
                  ? tampon.readInt16LE(lecture + j * 2)
                  : tampon.readFloatLE(lecture + j * 4));
        }
    }
    return valeurs;
  };
  const pos = lire(0, [0, 0, 0, 1]);
  if (decalage) for (let i = 0; i < nombre; i++) for (let j = 0; j < 3; j++) pos[i * 4 + j] += decalage[j];
  return {
    nb: nombre,
    pos,
    norm: lire(1, [0, 0, 1, 0]),
    coul: lire(3, [1, 1, 1, 1]),
    uv: [lire(4, [0, 0, 0, 0]), lire(5, [0, 0, 0, 0]), lire(6, [0, 0, 0, 0])],
    os: champs[7] ? lire(7, [0, 0, 0, 0]) : null,
    poids: champs[8] ? lire(8, [0, 0, 0, 0]) : null,
    nOs: champs[8]?.fixe ? 3 : (champs[8]?.n ?? champs[7]?.n ?? 0),
  };
}

const etages = (reg) => ({
  etages: [0xc0, 0xc8, 0xd0, 0xd8, 0xf0, 0xf8].map((registre) => ({
    src: reg[registre] ?? 0x000f000f,
    op: reg[registre + 1] ?? 0,
    mode: reg[registre + 2] ?? 0,
    coul: reg[registre + 3] ?? 0,
    k: reg[registre + 4] ?? 0,
  })),
  garder: reg[0xe0] ?? 0,
  tampon: reg[0xfd] ?? 0,
});

const etat = (reg) => ({
  alpha: reg[0x104] ?? 0,
  melange: reg[0x101] ?? 0x01010000,
  faces: reg[0x40] === undefined ? 0 : reg[0x40] & 3,
  profondeur: reg[0x107] ?? 0x1f41,
  pochoir: reg[0x105] ?? 0,
  poser: reg[0x106] ?? 0,
});

module.exports = { sommets, etages, etat };
