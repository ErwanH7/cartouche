// Petit dessin 2D d'un Pokémon, lu dans la ROM du joueur. La table du programme du jeu dit quel dessin
// va avec quelle forme.
const ARCHIVES = { xy: "a/0/9/3", oras: "a/0/9/1", sm: "a/0/6/2", usum: "a/0/6/2" };

/** Décompression du programme d'un jeu 3DS, de la fin vers le début. */
function blz(compresse) {
  const taille = compresse.length;
  const fin = compresse.readUInt32LE(taille - 8);
  const sortie = Buffer.alloc(taille + compresse.readUInt32LE(taille - 4));
  compresse.copy(sortie);
  let i = taille - (fin >>> 24);
  let ecrit = sortie.length;
  const stop = taille - (fin & 0xffffff);
  while (i > stop) {
    const bas = sortie[--i];
    for (let k = 7; k >= 0 && i > stop; k--) {
      if (!((bas >> k) & 1)) {
        sortie[--ecrit] = sortie[--i];
        continue;
      }
      i -= 2;
      const mot = sortie.readUInt16LE(i);
      const longueur = (mot >> 12) + 3;
      const recul = (mot & 0xfff) + 3;
      for (let j = 0; j < longueur; j++) {
        ecrit--;
        sortie[ecrit] = sortie[ecrit + recul];
      }
    }
  }
  return sortie;
}

function programme(rom) {
  const debut = rom.ncch;
  const exefs = debut + rom.lire(debut + 0x1a0, 4).readUInt32LE() * 512;
  const t = rom.lire(exefs, 0x200);
  for (let i = 0; i < 160; i += 16)
    if (t.toString("latin1", i, i + 5) === ".code") {
      const c = rom.lire(exefs + 0x200 + t.readUInt32LE(i + 8), t.readUInt32LE(i + 12));
      return rom.lire(debut + 0x20d, 1)[0] & 1 ? blz(c) : c;
    }
  throw new Error("Programme absent");
}

/**
 * Seize octets par espèce : dessin du mâle, dessin de la femelle, adresse des formes, adresse des
 * dessins retournés, nombre de formes.
 */
function table(code) {
  for (let place = 0; place + 16 * 700 < code.length; place += 4) {
    if (
      code.readUInt32LE(place + 16) !== 0x10001 ||
      code.readUInt32LE(place + 32) !== 0x20002 ||
      code.readUInt32LE(place + 20)
    )
      continue;
    let espece = 2;
    let bien = true;
    for (let e = 3; e < 60 && bien; e++) {
      const x = code.readUInt16LE(place + e * 16);
      bien = x > espece && x < espece + 12;
      espece = x;
    }
    if (bien) return place;
  }
  throw new Error("Table des dessins absente");
}

function numero(code, o, { espece, forme = 0, femelle = false }) {
  const place = o + espece * 16;
  const base = code.readUInt16LE(place + (femelle ? 2 : 0));
  const liste = code.readUInt32LE(place + 4) - 0x100000;
  const n = code.readUInt32LE(place + 12);
  if (!forme || forme >= n || liste <= 0 || liste + forme * 2 > code.length) return base;
  return code.readUInt16LE(liste + forme * 2);
}

const coul = (canal) =>
  canal & 1
    ? [(canal >>> 11) & 31, (canal >>> 6) & 31, (canal >>> 1) & 31]
        .map((x) => Math.round((x * 255) / 31))
        .concat(255)
    : null;

/** Quatre bits par couleur : quelques dessins de Soleil et Lune. */
const coul4 = (v) => (v & 15 ? [v >>> 12, (v >>> 8) & 15, (v >>> 4) & 15, v & 15].map((x) => x * 17) : null);

/**
 * Rend { l, h, px } en RVBA, cadré sur le dessin. En génération 7, les dessins sont rangés couchés, d'un
 * quart de tour.
 */
function decoder(donnees) {
  const tourne = donnees.toString("latin1", donnees.length - 0x28, donnees.length - 0x24) === "FLIM";
  const pixels = Buffer.alloc(64 * 64 * 4);
  let point;
  if (!tourne && donnees.readUInt16LE(0) === 2) {
    const couleurs = donnees.readUInt16LE(2);
    const pal = Array.from({ length: couleurs }, (_, i) => coul(donnees.readUInt16LE(4 + i * 2)));
    const o = 4 + couleurs * 2;
    point =
      couleurs <= 16
        ? (p) => pal[(donnees[o + (p >> 1)] >> ((1 - (p & 1)) * 4)) & 15]
        : (p) => pal[donnees[o + p]];
  } else {
    const lire = tourne && donnees[donnees.length - 6] === 8 ? coul4 : coul;
    point = (p) => lire(donnees.readUInt16LE(p * 2));
  }
  let gauche = 64;
  let droite = -1;
  let haut = 64;
  let bas = -1;
  for (let rang = 0; rang < 2048; rang++) {
    const couleur = point(rang);
    if (!couleur) continue;
    const tuile = rang >> 6;
    const q = rang & 63;
    const zx = (q & 1) | ((q >> 1) & 2) | ((q >> 2) & 4);
    const zy = ((q >> 1) & 1) | ((q >> 2) & 2) | ((q >> 3) & 4);
    const x = tourne ? (tuile >> 2) * 8 + zy : (tuile % 8) * 8 + zx;
    const y = tourne ? 31 - (tuile % 4) * 8 - zx : (tuile >> 3) * 8 + zy;
    pixels.set(couleur, (y * 64 + x) * 4);
    gauche = Math.min(gauche, x);
    droite = Math.max(droite, x);
    haut = Math.min(haut, y);
    bas = Math.max(bas, y);
  }
  if (droite < 0) throw new Error("Dessin vide");
  const largeur = droite - gauche + 1;
  const hauteur = bas - haut + 1;
  const recadre = Buffer.alloc(largeur * hauteur * 4);
  for (let y = 0; y < hauteur; y++)
    pixels.copy(recadre, y * largeur * 4, ((y + haut) * 64 + gauche) * 4, ((y + haut) * 64 + droite + 1) * 4);
  return { l: largeur, h: hauteur, px: recadre };
}

let garde = null; // le programme décompressé d'un seul jeu : quelques mégaoctets

function dessin(rom, famille, quoi) {
  if (garde?.chemin !== rom.chemin) {
    const c = programme(rom);
    garde = { chemin: rom.chemin, c, o: table(c) };
  }
  return decoder(rom.garc(ARCHIVES[famille]).fichier(numero(garde.c, garde.o, quoi)));
}

module.exports = { dessin, decoder, blz, table, numero };
