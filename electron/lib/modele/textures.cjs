const { u16 } = require("./octets.cjs");

const ETC = [
  [2, 8],
  [5, 17],
  [9, 29],
  [13, 42],
  [18, 60],
  [24, 80],
  [33, 106],
  [47, 183],
];

const BITS = [32, 24, 16, 16, 16, 16, 16, 8, 8, 8, 4, 4, 4, 8];

const ORDRE = Array.from({ length: 64 }, (_, i) => [
  (i & 1) | ((i >> 1) & 2) | ((i >> 2) & 4),
  ((i >> 1) & 1) | ((i >> 2) & 2) | ((i >> 3) & 4),
]);

/** Rend { l, h, px } en RVBA, première ligne en haut. */
function image(octets, largeur, hauteur, format) {
  const pixels = new Uint8Array(largeur * hauteur * 4);
  const poser = (x, y, rouge, vert, bleu, alpha) => {
    const cible = (y * largeur + x) * 4;
    pixels[cible] = rouge;
    pixels[cible + 1] = vert;
    pixels[cible + 2] = bleu;
    pixels[cible + 3] = alpha;
  };
  const borne = (x) => (x < 0 ? 0 : x > 255 ? 255 : x);
  let i = 0;
  if (format >= 12) {
    for (let ty = 0; ty < hauteur; ty += 8)
      for (let tx = 0; tx < largeur; tx += 8)
        for (let q = 0; q < 4; q++) {
          const blocAlpha = format === 13 ? i : -1;
          if (format === 13) i += 8;
          if (i + 8 > octets.length) return { l: largeur, h: hauteur, px: pixels };
          const bas = u16(octets, i);
          const haut = u16(octets, i + 2);
          const controle = octets[i + 4];
          const R = octets[i + 7];
          const V = octets[i + 6];
          const B = octets[i + 5];
          i += 8;
          const deux =
            controle & 2
              ? (x) => {
                  const p = x >> 3;
                  const s = p + (((x & 7) << 29) >> 29);
                  return [(p << 3) | (p >> 2), ((s << 3) | (s >> 2)) & 255];
                }
              : (x) => [(x >> 4) * 17, (x & 15) * 17];
          const [r, v, bl] = [deux(R), deux(V), deux(B)];
          for (let x = 0; x < 4; x++)
            for (let y = 0; y < 4; y++) {
              const k = x * 4 + y;
              const s = (controle & 1 ? y : x) >> 1;
              const e =
                ETC[s ? (controle >> 2) & 7 : controle >> 5][(bas >> k) & 1] * ((haut >> k) & 1 ? -1 : 1);
              const a = blocAlpha < 0 ? 255 : ((octets[blocAlpha + (k >> 1)] >> ((k & 1) * 4)) & 15) * 17;
              poser(
                tx + (q & 1) * 4 + x,
                ty + (q >> 1) * 4 + y,
                borne(r[s] + e),
                borne(v[s] + e),
                borne(bl[s] + e),
                a,
              );
            }
        }
    return { l: largeur, h: hauteur, px: pixels };
  }
  const c5 = (x) => (x << 3) | (x >> 2);
  const pas = BITS[format] / 8;
  for (let ty = 0; ty < hauteur; ty += 8)
    for (let tx = 0; tx < largeur; tx += 8)
      for (const [x, y] of ORDRE) {
        const place = Math.floor(i);
        if (place + Math.ceil(pas) > octets.length) return { l: largeur, h: hauteur, px: pixels };
        const ecrire = (...c) => poser(tx + x, ty + y, ...c);
        const valeur = pas === 2 ? u16(octets, place) : octets[place];
        const quartet = ((octets[place] >> (i % 1 ? 4 : 0)) & 15) * 17;
        if (format === 0) ecrire(octets[place + 3], octets[place + 2], octets[place + 1], octets[place]);
        else if (format === 1) ecrire(octets[place + 2], octets[place + 1], octets[place], 255);
        else if (format === 2)
          ecrire(c5(valeur >> 11), c5((valeur >> 6) & 31), c5((valeur >> 1) & 31), (valeur & 1) * 255);
        else if (format === 3) {
          const v = (valeur >> 5) & 63;
          ecrire(c5(valeur >> 11), (v << 2) | (v >> 4), c5(valeur & 31), 255);
        } else if (format === 4)
          ecrire(
            (valeur >> 12) * 17,
            ((valeur >> 8) & 15) * 17,
            ((valeur >> 4) & 15) * 17,
            (valeur & 15) * 17,
          );
        else if (format === 5) ecrire(octets[place + 1], octets[place + 1], octets[place + 1], octets[place]);
        else if (format === 6) ecrire(octets[place + 1], octets[place], 0, 255);
        else if (format === 7) ecrire(valeur, valeur, valeur, 255);
        else if (format === 8) ecrire(255, 255, 255, valeur);
        else if (format === 9)
          ecrire((valeur >> 4) * 17, (valeur >> 4) * 17, (valeur >> 4) * 17, (valeur & 15) * 17);
        else if (format === 10) ecrire(quartet, quartet, quartet, 255);
        else ecrire(255, 255, 255, quartet);
        i += pas;
      }
  return { l: largeur, h: hauteur, px: pixels };
}

module.exports = { BITS, image };
