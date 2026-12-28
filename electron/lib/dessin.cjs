// Petit dessin 2D d'un Pokémon, lu dans la ROM du joueur. La table du programme du jeu dit quel dessin va avec quelle forme.
const ARCHIVES = { xy: "a/0/9/3", oras: "a/0/9/1", sm: "a/0/6/2", usum: "a/0/6/2" };

/** Décompression du programme d'un jeu 3DS, de la fin vers le début. */
function blz(s) {
  const L = s.length;
  const fin = s.readUInt32LE(L - 8);
  const r = Buffer.alloc(L + s.readUInt32LE(L - 4));
  s.copy(r);
  let i = L - (fin >>> 24);
  let o = r.length;
  const stop = L - (fin & 0xffffff);
  while (i > stop) {
    const f = r[--i];
    for (let k = 7; k >= 0 && i > stop; k--) {
      if (!((f >> k) & 1)) {
        r[--o] = r[--i];
        continue;
      }
      i -= 2;
      const v = r.readUInt16LE(i);
      const n = (v >> 12) + 3;
      const d = (v & 0xfff) + 3;
      for (let j = 0; j < n; j++) {
        o--;
        r[o] = r[o + d];
      }
    }
  }
  return r;
}

function programme(rom) {
  const n = rom.ncch;
  const exefs = n + rom.lire(n + 0x1a0, 4).readUInt32LE() * 512;
  const t = rom.lire(exefs, 0x200);
  for (let i = 0; i < 160; i += 16)
    if (t.toString("latin1", i, i + 5) === ".code") {
      const c = rom.lire(exefs + 0x200 + t.readUInt32LE(i + 8), t.readUInt32LE(i + 12));
      return rom.lire(n + 0x20d, 1)[0] & 1 ? blz(c) : c;
    }
  throw new Error("Programme absent");
}

/** Seize octets par espèce : dessin du mâle, dessin de la femelle, adresse des formes, adresse des dessins retournés, nombre de formes. */
function table(c) {
  for (let o = 0; o + 16 * 700 < c.length; o += 4) {
    if (c.readUInt32LE(o + 16) !== 0x10001 || c.readUInt32LE(o + 32) !== 0x20002 || c.readUInt32LE(o + 20))
      continue;
    let v = 2;
    let bien = true;
    for (let e = 3; e < 60 && bien; e++) {
      const x = c.readUInt16LE(o + e * 16);
      bien = x > v && x < v + 12;
      v = x;
    }
    if (bien) return o;
  }
  throw new Error("Table des dessins absente");
}

function numero(c, o, { espece, forme = 0, femelle = false }) {
  const p = o + espece * 16;
  const base = c.readUInt16LE(p + (femelle ? 2 : 0));
  const liste = c.readUInt32LE(p + 4) - 0x100000;
  const n = c.readUInt32LE(p + 12);
  if (!forme || forme >= n || liste <= 0 || liste + forme * 2 > c.length) return base;
  return c.readUInt16LE(liste + forme * 2);
}

const coul = (v) =>
  v & 1
    ? [(v >>> 11) & 31, (v >>> 6) & 31, (v >>> 1) & 31].map((x) => Math.round((x * 255) / 31)).concat(255)
    : null;

/** Quatre bits par couleur : quelques dessins de Soleil et Lune. */
const coul4 = (v) => (v & 15 ? [v >>> 12, (v >>> 8) & 15, (v >>> 4) & 15, v & 15].map((x) => x * 17) : null);

/** Rend { l, h, px } en RVBA, cadré sur le dessin. En génération 7, les dessins sont rangés couchés, d'un quart de tour. */
function decoder(d) {
  const tourne = d.toString("latin1", d.length - 0x28, d.length - 0x24) === "FLIM";
  const px = Buffer.alloc(64 * 64 * 4);
  let point;
  if (!tourne && d.readUInt16LE(0) === 2) {
    const n = d.readUInt16LE(2);
    const pal = Array.from({ length: n }, (_, i) => coul(d.readUInt16LE(4 + i * 2)));
    const o = 4 + n * 2;
    point = n <= 16 ? (p) => pal[(d[o + (p >> 1)] >> ((1 - (p & 1)) * 4)) & 15] : (p) => pal[d[o + p]];
  } else {
    const lire = tourne && d[d.length - 6] === 8 ? coul4 : coul;
    point = (p) => lire(d.readUInt16LE(p * 2));
  }
  let a = 64;
  let b = -1;
  let h = 64;
  let f = -1;
  for (let p = 0; p < 2048; p++) {
    const c = point(p);
    if (!c) continue;
    const T = p >> 6;
    const q = p & 63;
    const zx = (q & 1) | ((q >> 1) & 2) | ((q >> 2) & 4);
    const zy = ((q >> 1) & 1) | ((q >> 2) & 2) | ((q >> 3) & 4);
    const x = tourne ? (T >> 2) * 8 + zy : (T % 8) * 8 + zx;
    const y = tourne ? 31 - (T % 4) * 8 - zx : (T >> 3) * 8 + zy;
    px.set(c, (y * 64 + x) * 4);
    a = Math.min(a, x);
    b = Math.max(b, x);
    h = Math.min(h, y);
    f = Math.max(f, y);
  }
  if (b < 0) throw new Error("Dessin vide");
  const l = b - a + 1;
  const H = f - h + 1;
  const r = Buffer.alloc(l * H * 4);
  for (let y = 0; y < H; y++) px.copy(r, y * l * 4, ((y + h) * 64 + a) * 4, ((y + h) * 64 + b + 1) * 4);
  return { l, h: H, px: r };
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
