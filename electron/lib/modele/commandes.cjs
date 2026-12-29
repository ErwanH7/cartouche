const { u32 } = require("./octets.cjs");

/** Commandes de la puce graphique : { registre: valeur }, et les constantes du programme de sommets. */
function commandes(octets, debut, mots) {
  const reg = {};
  const uni = {};
  const fixe = {};
  let i = 0;
  let placeUniforme = 0;
  let reel = false;
  let placeFlottant = 0;
  const poser = (registre, valeur) => {
    if (registre === 0x2c0) {
      placeUniforme = (valeur & 0xff) * 4;
      reel = valeur >>> 31 === 1;
    } else if (registre > 0x2c0 && registre <= 0x2c8) {
      if (reel) {
        const quartet = Buffer.alloc(4);
        quartet.writeUInt32LE(valeur);
        (uni[placeUniforme >> 2] ??= [0, 0, 0, 0])[3 - (placeUniforme & 3)] = quartet.readFloatLE(0);
      }
      placeUniforme++;
    } else if (registre === 0x232) placeFlottant = valeur;
    else if (registre >= 0x233 && registre <= 0x235)
      (fixe[placeFlottant] ??= [0, 0, 0])[registre - 0x233] = valeur;
    else reg[registre] = valeur;
  };
  const mot = () => u32(octets, debut + 4 * i++);
  while (i + 1 < mots) {
    const parametre = mot();
    const entete = mot();
    const plus = (entete >>> 20) & 0x7ff;
    let registre = entete & 0xffff;
    poser(registre, parametre);
    for (let k = 0; k < plus && i < mots; k++) poser(entete >>> 31 ? ++registre : registre, mot());
    if (i & 1) i++;
  }
  return { reg, uni, fixe };
}

const f24 = (brut) => {
  if (!(brut & 0x7fffff)) return 0;
  return ((brut >> 23) & 1 ? -1 : 1) * 2 ** (((brut >> 16) & 0x7f) - 63) * (1 + (brut & 0xffff) / 65536);
};

/** Attribut fixe : quatre nombres de 24 bits dans trois mots. */
const vecteur24 = ([a, b, c]) =>
  [c & 0xffffff, (c >>> 24) | ((b & 0xffff) << 8), (b >>> 16) | ((a & 0xff) << 16), a >>> 8].map(f24);

module.exports = { commandes, vecteur24 };
