// Modèle 3D d'un Pokémon, lu dans la ROM du joueur, posé comme au début de son animation d'attente. Rien n'est livré avec Cartouche.
// Formats : BCH (génération 6) et GFModel (génération 7), d'après SPICA de gdkchan (domaine public).
const { lz11 } = require("./romfs.cjs");

/** Archive des modèles : premier fichier après la table, et nombre de fichiers par Pokémon. */
const ARCHIVES = {
  xy: { garc: "a/0/0/7", debut: 4, pas: 8 },
  oras: { garc: "a/0/0/8", debut: 3, pas: 8 },
  sm: { garc: "a/0/9/4", debut: 1, pas: 9 },
  usum: { garc: "a/0/9/4", debut: 1, pas: 9 },
};

// ---- Petits outils -------------------------------------------------------
const f32 = (b, i) => b.readFloatLE(i);
const u32 = (b, i) => b.readUInt32LE(i);
const u16 = (b, i) => b.readUInt16LE(i);
const v3 = (b, i) => [f32(b, i), f32(b, i + 4), f32(b, i + 8)];

const texte = (b, i, max = 256) => {
  let f = i;
  while (f < i + max && b[f]) f++;
  return b.toString("latin1", i, f);
};

/** Sous-fichiers d'un paquet (« PC », « PT »…). */
function paquet(b) {
  const r = [];
  if (!b || b.length < 8) return r;
  for (let i = 0; i < u16(b, 2); i++) {
    const s = b.subarray(u32(b, 4 + i * 4), u32(b, 8 + i * 4));
    r.push(s[0] === 0x11 ? lz11(s) : s);
  }
  return r;
}

/** Commandes de la puce graphique : { registre: valeur }, et les constantes du programme de sommets. */
function commandes(b, ou, n) {
  const reg = {};
  const uni = {};
  const fixe = {};
  let i = 0;
  let ui = 0;
  let reel = false;
  let fi = 0;
  const poser = (r, v) => {
    if (r === 0x2c0) {
      ui = (v & 0xff) * 4;
      reel = v >>> 31 === 1;
    } else if (r > 0x2c0 && r <= 0x2c8) {
      if (reel) {
        const f = Buffer.alloc(4);
        f.writeUInt32LE(v);
        (uni[ui >> 2] ??= [0, 0, 0, 0])[3 - (ui & 3)] = f.readFloatLE(0);
      }
      ui++;
    } else if (r === 0x232) fi = v;
    else if (r >= 0x233 && r <= 0x235) (fixe[fi] ??= [0, 0, 0])[r - 0x233] = v;
    else reg[r] = v;
  };
  const mot = () => u32(b, ou + 4 * i++);
  while (i + 1 < n) {
    const p = mot();
    const c = mot();
    const plus = (c >>> 20) & 0x7ff;
    let r = c & 0xffff;
    poser(r, p);
    for (let k = 0; k < plus && i < n; k++) poser(c >>> 31 ? ++r : r, mot());
    if (i & 1) i++;
  }
  return { reg, uni, fixe };
}

const f24 = (v) => {
  if (!(v & 0x7fffff)) return 0;
  return ((v >> 23) & 1 ? -1 : 1) * 2 ** (((v >> 16) & 0x7f) - 63) * (1 + (v & 0xffff) / 65536);
};

/** Attribut fixe : quatre nombres de 24 bits dans trois mots. */
const vecteur24 = ([a, b, c]) =>
  [c & 0xffffff, (c >>> 24) | ((b & 0xffff) << 8), (b >>> 16) | ((a & 0xff) << 16), a >>> 8].map(f24);

// Matrices 3×4, en colonnes : [xx, xy, xz, yx, yy, yz, zx, zy, zz, tx, ty, tz].
const UN = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

const mul = (a, b) => {
  const r = new Array(12);
  for (let c = 0; c < 4; c++)
    for (let l = 0; l < 3; l++)
      r[c * 3 + l] =
        a[l] * b[c * 3] + a[3 + l] * b[c * 3 + 1] + a[6 + l] * b[c * 3 + 2] + (c === 3 ? a[9 + l] : 0);
  return r;
};

const point = (m, x, y, z) => [
  m[0] * x + m[3] * y + m[6] * z + m[9],
  m[1] * x + m[4] * y + m[7] * z + m[10],
  m[2] * x + m[5] * y + m[8] * z + m[11],
];

function inverse(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const k = 1 / (a * A + b * B + c * C || 1e-9);
  const r = [
    A * k,
    (c * h - b * i) * k,
    (b * f - c * e) * k,
    B * k,
    (a * i - c * g) * k,
    (c * d - a * f) * k,
    C * k,
    (b * g - a * h) * k,
    (a * e - b * d) * k,
    0,
    0,
    0,
  ];
  const t = point(r, -m[9], -m[10], -m[11]);
  return [...r.slice(0, 9), ...t];
}

const tourner = ([x, y, z]) => {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [
    c * e,
    c * f,
    -d,
    b * d * e - a * f,
    b * d * f + a * e,
    b * c,
    a * d * e + b * f,
    a * d * f - b * e,
    a * c,
    0,
    0,
    0,
  ];
};

/** Rotation par axe et angle ; la longueur du vecteur est la moitié de l'angle. */
const autourDe = (v) => {
  const n = Math.hypot(...v);
  if (!n) return UN;
  const [x, y, z] = v.map((q) => q / n);
  const c = Math.cos(n * 2);
  const s = Math.sin(n * 2);
  const k = 1 - c;
  return [
    k * x * x + c,
    k * x * y + s * z,
    k * x * z - s * y,
    k * x * y - s * z,
    k * y * y + c,
    k * y * z + s * x,
    k * x * z + s * y,
    k * y * z - s * x,
    k * z * z + c,
    0,
    0,
    0,
  ];
};

// ---- Textures ------------------------------------------------------------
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
function image(b, l, h, format) {
  const px = new Uint8Array(l * h * 4);
  const poser = (x, y, r, v, bl, a) => {
    const o = (y * l + x) * 4;
    px[o] = r;
    px[o + 1] = v;
    px[o + 2] = bl;
    px[o + 3] = a;
  };
  const borne = (x) => (x < 0 ? 0 : x > 255 ? 255 : x);
  let i = 0;
  if (format >= 12) {
    for (let ty = 0; ty < h; ty += 8)
      for (let tx = 0; tx < l; tx += 8)
        for (let q = 0; q < 4; q++) {
          const al = format === 13 ? i : -1;
          if (format === 13) i += 8;
          if (i + 8 > b.length) return { l, h, px };
          const bas = u16(b, i);
          const haut = u16(b, i + 2);
          const c = b[i + 4];
          const R = b[i + 7];
          const V = b[i + 6];
          const B = b[i + 5];
          i += 8;
          const deux =
            c & 2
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
              const s = (c & 1 ? y : x) >> 1;
              const e = ETC[s ? (c >> 2) & 7 : c >> 5][(bas >> k) & 1] * ((haut >> k) & 1 ? -1 : 1);
              const a = al < 0 ? 255 : ((b[al + (k >> 1)] >> ((k & 1) * 4)) & 15) * 17;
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
    return { l, h, px };
  }
  const c5 = (x) => (x << 3) | (x >> 2);
  const pas = BITS[format] / 8;
  for (let ty = 0; ty < h; ty += 8)
    for (let tx = 0; tx < l; tx += 8)
      for (const [x, y] of ORDRE) {
        const o = Math.floor(i);
        if (o + Math.ceil(pas) > b.length) return { l, h, px };
        const p = (...c) => poser(tx + x, ty + y, ...c);
        const d = pas === 2 ? u16(b, o) : b[o];
        const q = ((b[o] >> (i % 1 ? 4 : 0)) & 15) * 17;
        if (format === 0) p(b[o + 3], b[o + 2], b[o + 1], b[o]);
        else if (format === 1) p(b[o + 2], b[o + 1], b[o], 255);
        else if (format === 2) p(c5(d >> 11), c5((d >> 6) & 31), c5((d >> 1) & 31), (d & 1) * 255);
        else if (format === 3) {
          const v = (d >> 5) & 63;
          p(c5(d >> 11), (v << 2) | (v >> 4), c5(d & 31), 255);
        } else if (format === 4) p((d >> 12) * 17, ((d >> 8) & 15) * 17, ((d >> 4) & 15) * 17, (d & 15) * 17);
        else if (format === 5) p(b[o + 1], b[o + 1], b[o + 1], b[o]);
        else if (format === 6) p(b[o + 1], b[o], 0, 255);
        else if (format === 7) p(d, d, d, 255);
        else if (format === 8) p(255, 255, 255, d);
        else if (format === 9) p((d >> 4) * 17, (d >> 4) * 17, (d >> 4) * 17, (d & 15) * 17);
        else if (format === 10) p(q, q, q, 255);
        else p(255, 255, 255, q);
        i += pas;
      }
  return { l, h, px };
}

// ---- Maillages, communs aux deux générations -----------------------------
/** Lit les sommets d'après les commandes graphiques. « echelles » : ce que vaut l'unité de chaque attribut. */
function sommets(c, tampon, nb, echelles, decalage, kFixe = 1) {
  const { reg, fixe } = c;
  const fmt = BigInt(reg[0x201] ?? 0) | (BigInt(reg[0x202] ?? 0) << 32n);
  const att = BigInt(reg[0x204] ?? 0) | (BigInt((reg[0x205] ?? 0) & 0xffff) << 32n);
  const perm = BigInt(reg[0x2bb] ?? 0) | (BigInt(reg[0x2bc] ?? 0) << 32n);
  const pas = ((reg[0x205] ?? 0) >>> 16) & 0xff;
  const q = (x, i) => Number((x >> BigInt(i * 4)) & 15n);
  const total = (reg[0x242] & 15) + 1;
  const champs = {};
  let o = 0;
  for (let i = 0; i < total; i++) {
    if ((fmt >> BigInt(48 + i)) & 1n) {
      const n = q(perm, i);
      if (fixe[i]) champs[n] = { fixe: vecteur24(fixe[i]).map((x) => x * (n === 3 ? kFixe : 1)) };
      continue;
    }
    const p = q(att, i);
    const nom = q(perm, p);
    const f = q(fmt, p);
    const genre = f & 3;
    const n = (f >> 2) + 1;
    if (genre > 1) o += o & 1;
    champs[nom] = { o, genre, n, k: echelles(nom, genre) };
    o += n * [1, 1, 2, 4][genre];
  }
  const lire = (nom, defaut) => {
    const x = champs[nom];
    const r = new Float32Array(nb * 4);
    for (let i = 0; i < nb; i++) {
      r.set(x?.fixe ?? defaut, i * 4);
      if (x && !x.fixe)
        for (let j = 0; j < x.n; j++) {
          const a = i * pas + x.o;
          r[i * 4 + j] =
            x.k *
            (x.genre === 0
              ? tampon.readInt8(a + j)
              : x.genre === 1
                ? tampon[a + j]
                : x.genre === 2
                  ? tampon.readInt16LE(a + j * 2)
                  : tampon.readFloatLE(a + j * 4));
        }
    }
    return r;
  };
  const pos = lire(0, [0, 0, 0, 1]);
  if (decalage) for (let i = 0; i < nb; i++) for (let j = 0; j < 3; j++) pos[i * 4 + j] += decalage[j];
  return {
    nb,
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
  etages: [0xc0, 0xc8, 0xd0, 0xd8, 0xf0, 0xf8].map((r) => ({
    src: reg[r] ?? 0x000f000f,
    op: reg[r + 1] ?? 0,
    mode: reg[r + 2] ?? 0,
    coul: reg[r + 3] ?? 0,
    k: reg[r + 4] ?? 0,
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

// ---- Génération 6 : BCH --------------------------------------------------
function bch(brut) {
  const b = Buffer.from(brut);
  const neuf = b[4] >= 0x21;
  const a = [8, 12, 16, 20].map((i) => u32(b, i));
  const ext = neuf ? u32(b, 24) : 0;
  const d = neuf ? 28 : 24;
  const rel = u32(b, d);
  const n = u32(b, d + (neuf ? 24 : 20));
  const base = [
    a[0],
    a[1],
    a[2],
    a[2],
    a[3],
    a[3],
    a[3],
    a[3] + 2 ** 31,
    a[3],
    ext,
    ext,
    ext,
    ext + 2 ** 31,
    ext,
  ];
  for (let i = rel; i + 4 <= Math.min(rel + n, b.length); i += 4) {
    const v = u32(b, i);
    let cible = (v >>> 25) & 15;
    const o = base[v >>> 29] + (v & 0x1ffffff) * (cible === 1 ? 1 : 4);
    if (b[4] > 7 && !neuf && cible >= 6) cible--;
    if (o + 4 <= b.length) b.writeUInt32LE((u32(b, o) + (base[cible] ?? 0)) >>> 0, o);
  }
  const dict = (k) => {
    const o = a[0] + k * 12;
    return Array.from({ length: u32(b, o + 4) }, (_, i) => u32(b, u32(b, o) + i * 4));
  };
  return { b, neuf, dict };
}

function textures6(brut) {
  const r = {};
  if (brut?.toString("latin1", 0, 3) !== "BCH") return r;
  const { b, dict } = bch(brut);
  for (const o of dict(3)) {
    const { reg } = commandes(b, u32(b, o), u32(b, o + 4));
    const h = reg[0x82] & 0x7ff;
    const l = (reg[0x82] >>> 16) & 0x7ff;
    const f = b[o + 0x18];
    r[texte(b, u32(b, o + 0x1c))] = () =>
      image(b.subarray(reg[0x85], reg[0x85] + (l * h * BITS[f]) / 8), l, h, f);
  }
  return r;
}

function modele6(brut) {
  const { b, neuf, dict } = bch(brut);
  const m = dict(0)[0];
  const t = (o) => (u32(b, o) ? texte(b, u32(b, o)) : "");
  const os = Array.from({ length: u32(b, m + 0x74) }, (_, i) => {
    const o = u32(b, m + 0x70) + i * 0x64;
    return {
      nom: t(o + 0x5c),
      parent: b.readInt16LE(o + 4),
      ssc: !!((u32(b, o) >>> 22) & 1),
      s: v3(b, o + 8),
      r: v3(b, o + 20),
      t: v3(b, o + 32),
    };
  });
  const pasM = neuf ? 0x2c : 0x58;
  const mats = Array.from({ length: u32(b, m + 0x38) }, (_, i) => {
    const o = u32(b, m + 0x34) + i * pasM;
    const p = u32(b, o);
    const c = commandes(b, u32(b, p + 0xc8), u32(b, p + 0xcc));
    const noms = o + (neuf ? 0x1c : 0x48);
    const map = neuf ? u32(b, o + 0x18) : o + 0x18;
    return {
      nom: t(noms + 12),
      ...etages(c.reg),
      ...etat(c.reg),
      sources: c.uni[10] ?? [0, 0, 0, 0],
      consts: Array.from({ length: 6 }, (_, k) => u32(b, p + 0x6c + k * 4)),
      choix: Array.from({ length: 6 }, (_, k) => (u32(b, p + 0xc0) >>> (k * 4)) & 15),
      tex: [0, 1, 2].map((k) => {
        const q = p + 0xc + k * 24;
        return {
          nom: t(noms + k * 4),
          genre: b[q + 2],
          sx: f32(b, q + 4),
          sy: f32(b, q + 8),
          r: f32(b, q + 12),
          tx: f32(b, q + 16),
          ty: f32(b, q + 20),
          u: b[map + k * 16 + 1],
          v: b[map + k * 16 + 2],
        };
      }),
    };
  });
  const parties = [];
  for (let i = 0; i < u32(b, m + 0x44); i++) {
    const o = u32(b, m + 0x40) + i * 0x38;
    const c = commandes(b, u32(b, o + 8), u32(b, o + 12));
    const subs = [];
    for (let j = 0; j < u32(b, o + 0x14); j++) {
      const s = u32(b, o + 0x10) + j * 0x34;
      const r = commandes(b, u32(b, s + 0x2c), u32(b, s + 0x30)).reg;
      const x = r[0x227];
      const gros = x >>> 31;
      const a = x & 0x7fffffff;
      subs.push({
        rigide: b[s] !== 1,
        os: Array.from({ length: 20 }, (_, k) => u16(b, s + 4 + k * 2)).slice(0, u16(b, s + 2)),
        idx: Uint16Array.from({ length: r[0x228] }, (_, k) => (gros ? u16(b, a + k * 2) : b[a + k])),
        mode: (r[0x25e] >>> 8) & 3,
      });
    }
    const nb = Math.max(...subs.map((s) => s.idx.reduce((p, q) => Math.max(p, q), 0))) + 1;
    const e7 = c.uni[7] ?? [1, 1, 1, 1];
    const e8 = c.uni[8] ?? [1, 1, 1, 1];
    parties.push({
      mat: mats[u16(b, o)],
      rang: (u16(b, o + 6) >> 8) & 3,
      prio: b[o + 6],
      sommets: sommets(
        c,
        b.subarray(c.reg[0x203]),
        nb,
        (n) => (n < 4 ? e7[n] : n < 7 ? e8[n - 4] : n === 8 ? e8[3] : 1),
        c.uni[6],
      ),
      subs,
    });
  }
  return { os, parties };
}

const CACHES = Symbol("caches");

/** Animations de combat de la génération 6. « i » : rang de l'animation ; on n'en lit que la première image. */
function pose6(b, i) {
  if (!b || b.length < 16 || i + 1 >= u32(b, 0)) return null;
  let o = u32(b, 4);
  const n = b[o];
  const sq = [{ nom: "Origin", f: 0 }];
  const ou = u32(b, 8 + i * 4);
  if (!ou) return null;
  o += 2;
  for (let k = 1; k < n; k++, o += 3) sq.push({ f: b[o + 1] });
  for (let k = 1; k < n; k++) {
    sq[k].nom = texte(b, o);
    o += sq[k].nom.length + 1;
  }
  o = ou;
  const nb = u16(b, o);
  const images = u16(b, o + 2);
  const oct = [];
  o += 4;
  let c = 0;
  let cles = 0;
  for (let k = 0; k < nb; k++) {
    if (!(k & 7)) {
      c = b.readUIntLE(o, 3);
      o += 3;
    }
    oct.push(c & 7);
    if ((c & 7) > 5) cles++;
    c >>= 3;
  }
  const w = images > 255 ? 2 : 1;
  const tailles = [];
  if (w === 2) o += o & 1;
  for (let k = 0; k < cles; k++) {
    const x = w === 2 ? u16(b, o) : b[o];
    tailles.push(x + 2);
    o += w * (x + 1);
  }
  o = (o + 3) & ~3;
  const r = {};
  let e = 0;
  let t = 0;
  for (let k = 2; k < nb; k++) {
    if (oct[k] === 1) {
      e += 3;
      continue;
    }
    const s = sq[Math.floor(e / 9)];
    let v = [0, 0, Math.PI / 2, Math.PI, -Math.PI / 2][oct[k]] ?? 0;
    if (oct[k] === 5) {
      v = f32(b, o);
      o += 4;
    } else if (oct[k] > 5) {
      v = f32(b, o);
      o += tailles[t++] * (oct[k] - 5) * 4;
    }
    if (s) {
      const p = (r[s.nom] ??= { monde: !!(s.f & 8) });
      (p["trs"[Math.floor((e % 9) / 3)]] ??= [])[e % 3] = v;
    }
    e++;
  }
  return r;
}

// ---- Génération 7 : GFModel ----------------------------------------------
function textures7(b) {
  if (!b || b.length < 0x80 || u32(b, 0) !== 0x15041213) return {};
  const F = {
    2: 3,
    3: 1,
    4: 0,
    0x16: 4,
    0x17: 2,
    0x23: 5,
    0x24: 6,
    0x25: 7,
    0x26: 8,
    0x27: 9,
    0x28: 10,
    0x29: 11,
    0x2a: 12,
    0x2b: 13,
  };
  return {
    [texte(b, 0x28, 64)]: () =>
      image(b.subarray(0x80, 0x80 + u32(b, 0x18)), u16(b, 0x68), u16(b, 0x6a), F[u16(b, 0x6c)]),
  };
}

function programme7(b) {
  if (!b || b.length < 0xa0) return null;
  const n = u32(b, 0x70);
  return { nom: texte(b, 0x20, 64), ...etages(commandes(b, 0xc0, n >> 2).reg) };
}

function modele7(b, programmes) {
  let o = 0x20;
  const saut = () => {
    o = (o + 15) & ~15;
  };
  const court = () => {
    const n = b[o++];
    const s = texte(b, o, n);
    o += n;
    return s;
  };
  const hache = () => {
    o += 4;
    return court();
  };
  const table = () => {
    const n = u32(b, o);
    o += 4 + n * 0x44;
    return n;
  };
  table();
  table();
  const nMat = table();
  const nMail = table();
  o += 0x60;
  o += 16 + u32(b, o) + u32(b, o + 4);
  const os = [];
  const n = u32(b, o);
  o += 16;
  for (let i = 0; i < n; i++) {
    const nom = court();
    const p = court();
    const f = b[o++];
    os.push({ nom, p, f, ssc: true, s: v3(b, o), r: v3(b, o + 12), t: v3(b, o + 24) });
    o += 36;
  }
  for (const x of os) x.parent = os.findIndex((y) => y.nom === x.p);
  saut();
  const lut = u32(b, o);
  const tl = u32(b, o + 4);
  o += 8;
  saut();
  o += lut * (tl + 16);
  const mats = [];
  const parties = [];
  for (let i = 0; i < nMat; i++) {
    const fin = o + 16 + u32(b, o + 8);
    o += 16;
    const nom = hache();
    hache();
    hache();
    const frag = hache();
    o += 16;
    const choix = [...b.subarray(o + 1, o + 7)];
    o += 8;
    const consts = Array.from({ length: 6 }, (_, k) => u32(b, o + k * 4));
    o += 48 + 12 + 4 + 16 + 8 + 36 + 4 + 16;
    const nT = u32(b, o);
    const tex = [];
    o += 4;
    for (let k = 0; k < nT; k++) {
      const nm = hache();
      tex.push({
        nom: nm,
        genre: b[o + 1],
        sx: f32(b, o + 2),
        sy: f32(b, o + 6),
        r: f32(b, o + 10),
        tx: f32(b, o + 14),
        ty: f32(b, o + 18),
        u: u32(b, o + 22),
        v: u32(b, o + 26),
      });
      o += 42;
    }
    saut();
    const nC = u32(b, o);
    const prio = b.readInt32LE(o + 4);
    const rang = b.readInt32LE(o + 12);
    const c = commandes(b, o + 32, nC >> 2);
    const pr = programmes.find((x) => x?.nom === frag);
    mats.push({
      frag,
      ...(pr ?? etages({})),
      nom,
      ...etat(c.reg),
      sources: c.uni[0] ?? [0, 0, 0, 0],
      consts,
      choix,
      tex,
      prio,
      rang,
    });
    o = fin;
  }
  for (let i = 0; i < nMail; i++) {
    const fin = o + 16 + u32(b, o + 8);
    const nom = texte(b, o + 20, 64);
    o += 16 + 4 + 0x40 + 4 + 32;
    const nS = u32(b, o);
    o += 8 + 16;
    const cmd = [];
    for (let k = 0, m = 1; k < m; k++) {
      const l = u32(b, o);
      m = u32(b, o + 8);
      cmd.push([o + 16, l >> 2]);
      o += 16 + l;
    }
    const subs = [];
    for (let k = 0; k < nS; k++) {
      o += 4;
      const l = u32(b, o);
      const nom = texte(b, o + 4, l);
      o += 4 + l;
      const nb = b[o];
      const liste = [...b.subarray(o + 1, o + 1 + nb)];
      o += 32;
      subs.push({ nom, liste, nb: u32(b, o), lv: u32(b, o + 8), li: u32(b, o + 12) });
      o += 16;
    }
    subs.forEach((s, k) => {
      const c = commandes(b, ...cmd[k * 3]);
      const r = commandes(b, ...cmd[k * 3 + 2]).reg;
      const a = o + s.lv;
      const gros = r[0x227] >>> 31;
      const mat = mats.find((x) => x.nom === s.nom);
      const K = [1 / 127, 1 / 255, 1 / 32767, 1];
      if (mat)
        parties.push({
          nom,
          mat,
          rang: mat.rang,
          prio: mat.prio,
          sommets: sommets(c, b.subarray(o, a), s.nb, (n, g) => (n === 7 ? 1 : K[g]), null, 1 / 255),
          subs: [
            {
              rigide: false,
              os: s.liste,
              mode: (r[0x25e] >>> 8) & 3,
              idx: Uint16Array.from({ length: r[0x228] }, (_, j) => (gros ? u16(b, a + j * 2) : b[a + j])),
            },
          ],
        });
      o = a + s.li;
    });
    o = fin;
  }
  return { os, parties };
}

function pose7(b) {
  if (!b || b.length < 32 || u32(b, 0) !== 0x60000) return null;
  let sq = 0;
  let tete = 0;
  let vis = 0;
  for (let i = 0; i < u32(b, 4); i++) {
    const g = u32(b, 8 + i * 12);
    const a = u32(b, 16 + i * 12);
    if (g === 1) sq = a;
    if (!g) tete = a;
    if (g === 6) vis = a;
  }
  if (!sq) return null;
  const images = u32(b, tete);
  const n = u32(b, sq);
  const noms = [];
  let o = sq + 8;
  const suite = o + u32(b, sq + 4);
  for (let i = 0; i < n; i++) {
    const l = b[o];
    noms.push(texte(b, o + 1, l));
    o += 1 + l;
  }
  o = suite;
  const r = {};
  for (const nom of noms) {
    let f = u32(b, o);
    o += 8;
    const p = (r[nom] = { axe: !(f >>> 31) });
    for (let e = 0; e < 9; e++, f >>>= 3) {
      const g = f & 7;
      let v = g === 1 && e > 2 ? 0 : g === 2 ? 1 : undefined;
      if (g === 3) {
        v = f32(b, o);
        o += 4;
      } else if (g === 4 || g === 5) {
        const k = u32(b, o);
        o += 4 + k * (images > 255 ? 2 : 1);
        o = (o + 3) & ~3;
        if (g === 5) {
          v = f32(b, o);
          o += k * 8;
        } else {
          v = (u16(b, o + 16) / 65535) * f32(b, o) + f32(b, o + 4);
          o += 16 + k * 4;
        }
      }
      if (v !== undefined) (p["srt"[Math.floor(e / 3)]] ??= [])[e % 3] = v;
    }
  }
  // Maillages cachés à la première image (effets, membres rentrés).
  if (vis) {
    const k = u32(b, vis);
    const L = [];
    let q = vis + 8;
    for (let i = 0; i < k; i++) {
      L.push(texte(b, q + 1, b[q]));
      q += 1 + b[q];
    }
    q = vis + 8 + u32(b, vis + 4);
    r[CACHES] = new Set(L.filter((_, i) => !(b[q + i * Math.ceil((images + 1) / 8)] & 1)));
  }
  return r;
}

// ---- Pose ----------------------------------------------------------------
/** Place de chaque os dans le monde. */
function squelette(os, pose) {
  const r = [];
  const faire = (i) => {
    if (r[i]) return r[i];
    const x = os[i];
    const p = pose?.[x.nom];
    const v = (k) => x[k].map((d, j) => (k === "t" && p?.monde ? d : (p?.[k]?.[j] ?? d)));
    const s = v("s");
    const t = v("t");
    const rot = p?.axe && p.r ? autourDe(v("r")) : tourner(v("r"));
    const parent = x.parent >= 0 && x.parent !== i ? faire(x.parent) : null;
    const inv = parent && x.ssc ? parent.s.map((q) => 1 / (q || 1)) : [1, 1, 1];
    let l = rot.map((q, j) => (j < 9 ? q * s[Math.floor(j / 3)] * inv[j % 3] : t[j - 9]));
    return (r[i] = { m: parent ? mul(parent.m, l) : l, s });
  };
  return os.map((_, i) => faire(i).m);
}

/** Applique la pose : rend des triangles dans le monde, avec leurs attributs. */
function poser({ os, parties }, pose) {
  const repos = squelette(os).map(inverse);
  const monde = squelette(os, pose);
  const peau = monde.map((m, i) => mul(m, repos[i]));
  return parties
    .filter((p) => !pose?.[CACHES]?.has(p.nom))
    .map(({ nom, mat, rang, prio, sommets: s, subs }) => {
      const pos = new Float32Array(s.nb * 3);
      const norm = new Float32Array(s.nb * 3);
      const tri = [];
      const fait = new Uint8Array(s.nb);
      for (const x of subs) {
        const mats = x.rigide ? monde : peau;
        for (const i of x.idx) {
          if (fait[i]) continue;
          fait[i] = 1;
          const m = new Array(12).fill(0);
          let total = 0;
          if (s.os)
            for (let k = 0; k < Math.max(1, s.nOs); k++) {
              const w = s.poids ? s.poids[i * 4 + k] : k ? 0 : 1;
              if (!w) continue;
              const o = mats[x.os[s.os[i * 4 + k]] ?? 0] ?? UN;
              total += w;
              for (let j = 0; j < 12; j++) m[j] += o[j] * w;
            }
          const M = total ? m.map((q) => q / total) : (mats[x.os[0]] ?? UN);
          const a = i * 4;
          pos.set(point(M, s.pos[a], s.pos[a + 1], s.pos[a + 2]), i * 3);
          M[9] = M[10] = M[11] = 0;
          const v = point([...M], s.norm[a], s.norm[a + 1], s.norm[a + 2]);
          const l = Math.hypot(...v) || 1;
          norm.set(
            v.map((q) => q / l),
            i * 3,
          );
        }
        if (x.mode === 1)
          for (let k = 2; k < x.idx.length; k++)
            tri.push(x.idx[k - 2], x.idx[k - 1 + (k & 1)], x.idx[k - (k & 1)]);
        else if (x.mode === 2)
          for (let k = 2; k < x.idx.length; k++) tri.push(x.idx[0], x.idx[k - 1], x.idx[k]);
        else for (let k = 0; k + 2 < x.idx.length; k += 3) tri.push(x.idx[k], x.idx[k + 1], x.idx[k + 2]);
      }
      return { nom, mat, rang, prio, pos, norm, coul: s.coul, uv: s.uv, tri };
    });
}

// ---- Choix des fichiers --------------------------------------------------
/** Rang du modèle dans l'archive. La table donne, par espèce : premier modèle, nombre, puis 2 = la femelle a le sien, 4 = plusieurs formes. */
function rang(table, especes, espece, forme, femelle) {
  const o = (espece - 1) * 4;
  const n = table[o + 2];
  const f = table[o + 3];
  if (espece < 1 || espece > especes || !n) return null;
  const premier = u16(table, o);
  const genre = f & 2 ? 1 : 0;
  const k = forme > 0 ? (f & 4 ? forme + genre : genre) : femelle ? genre : 0;
  return { base: premier, rang: premier + (k < n ? k : 0) };
}

/** La table compte quatre octets par espèce, plus une ligne de fin, puis deux par modèle. */
const nombre = (table, n, A) => (table.length - 2 * ((n - A.debut) / A.pas)) / 4 - 1;

function charger(rom, famille, { espece, forme = 0, femelle = false, brillant = false }) {
  const A = ARCHIVES[famille];
  if (!A) return null;
  const g = rom.garc(A.garc);
  const table = g.fichier(0);
  const r = rang(table, nombre(table, g.n, A), espece, forme, femelle);
  if (!r) return null;
  // Une forme qui ne change que les couleurs reprend le maillage et l'animation de la forme de base.
  const lire = (k, ok) => {
    for (const x of [r.rang, r.base]) {
      const p = paquet(g.fichier(A.debut + x * A.pas + k));
      if (ok(p)) return p;
    }
    return [];
  };
  const sept = famille === "sm" || famille === "usum";
  const [T, C, P] = sept ? [1, 2, 4] : [2, 3, 5];
  const modele = lire(0, (p) => p[0]?.length > 64);
  const tex = lire(brillant ? C : T, (p) => p.some((x) => x.length > 64));
  const anim = lire(P, (p) => p[0]?.length > 64);
  const textures = Object.assign({}, ...tex.map(sept ? textures7 : textures6));
  if (!modele.length) return null;
  const m = sept
    ? modele7(modele[0], [...paquet(modele[2]), ...paquet(modele[3])].map(programme7))
    : modele6(modele[0]);
  return { parties: poser(m, sept ? pose7(anim[0]) : pose6(anim[0], 0)), textures, os: m.os };
}

module.exports = { charger, image, ARCHIVES, nombre, paquet, rang };
