// Dessine un modèle dans une image fixe à fond transparent. Tout se fait au processeur, une seule fois par Pokémon : rien ne tourne pendant la partie.
const zlib = require("zlib");

const norme = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};

const borne = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Façons de mélanger une couleur à celle qui est derrière, dans l'ordre de la puce graphique. */
const ZERO = () => 0;
const UN = () => 1;

const FACTEURS = [
  ZERO,
  UN,
  (s) => s,
  (s) => 1 - s,
  (s, d) => d,
  (s, d) => 1 - d,
  (s, d, a) => a,
  (s, d, a) => 1 - a,
];

/** Prépare la coordonnée de texture d'un matériau. */
function repere(t) {
  const c = Math.cos(t.r);
  const s = Math.sin(t.r);
  return (u, v) => [
    t.sx * (c * u - s * v + 0.5 * (s - c + 1) - t.tx),
    t.sy * (s * u + c * v + 0.5 * (1 - s - c) - t.ty),
  ];
}

const replier = (x, genre) =>
  genre === 2
    ? x - Math.floor(x)
    : genre === 3
      ? 1 - Math.abs((((x % 2) + 2) % 2) - 1)
      : x < 0
        ? 0
        : x > 1
          ? 1
          : x;

function lireTexture(im, u, v, gu, gv, r, o) {
  const { l, h, px } = im;
  const x = replier(u, gu) * l - 0.5;
  const y = (1 - replier(v, gv)) * h - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const tour = (a, n, g) => (g === 2 ? (a + n) % n : a < 0 ? 0 : a >= n ? n - 1 : a);
  const xa = tour(x0, l, gu);
  const xb = tour(x0 + 1, l, gu);
  const ya = tour(y0, h, gv) * l;
  const yb = tour(y0 + 1, h, gv) * l;
  const a = ((1 - fx) * (1 - fy)) / 255;
  const b = (fx * (1 - fy)) / 255;
  const c = ((1 - fx) * fy) / 255;
  const d = (fx * fy) / 255;
  for (let k = 0; k < 4; k++)
    r[o + k] =
      px[(ya + xa) * 4 + k] * a +
      px[(ya + xb) * 4 + k] * b +
      px[(yb + xa) * 4 + k] * c +
      px[(yb + xb) * 4 + k] * d;
}

/** Les six étages de couleur de la console. Le rouge, le vert ou le bleu pris seuls dans la couleur principale règlent des effets animés, laissés au repos. « s » : sources, quatre nombres chacune ; 13 = réserve, 14 = constante, 15 = étage précédent. */
function preparer(mat) {
  const octets = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24].map((x) => x / 255);
  const E = mat.etages.map((e, i) => ({
    c: [0, 4, 8].map((d) => (e.src >>> d) & 15),
    a: [16, 20, 24].map((d) => (e.src >>> d) & 15),
    oc: [0, 4, 8].map((d) => (e.op >>> d) & 15),
    oa: [12, 16, 20].map((d) => (e.op >>> d) & 7),
    mc: e.mode & 15,
    ma: (e.mode >>> 16) & 15,
    kc: 1 << (e.k & 3),
    ka: 1 << ((e.k >>> 16) & 3),
    cst: octets(mat.consts[mat.choix[i]] ?? e.coul),
    gc: i < 4 && (mat.garder >>> (8 + i)) & 1,
    ga: i < 4 && (mat.garder >>> (12 + i)) & 1,
  }));
  const depart = octets(mat.tampon);
  const calc = (m, a, b, c) =>
    m === 0
      ? a
      : m === 1
        ? a * b
        : m === 2
          ? a + b
          : m === 3
            ? a + b - 0.5
            : m === 4
              ? a * c + b * (1 - c)
              : m === 5
                ? a - b
                : m === 8
                  ? a * b + c
                  : m === 9
                    ? Math.min(a + b, 1) * c
                    : a;
  const A = [0, 0, 0];
  const RANG = [3, 3, 0, 0, 1, 1, 2, 2];
  return (s, r) => {
    let res = depart;
    let suite = depart;
    s.fill(0, 60, 64);
    for (const e of E) {
      res = suite;
      suite = [...suite];
      for (let k = 0; k < 4; k++) {
        s[52 + k] = res[k];
        s[56 + k] = e.cst[k];
      }
      for (let k = 0; k < 3; k++) {
        for (let j = 0; j < 3; j++) {
          const o = e.oc[j];
          const b = e.c[j] * 4;
          const x = o > 3 && !b ? 0 : s[b + (o < 2 ? k : o < 4 ? 3 : (o >> 2) - 1)];
          A[j] = o & 1 ? 1 - x : x;
        }
        r[k] = borne(calc(e.mc, A[0], A[1], A[2]) * e.kc);
      }
      if (e.mc === 6 || e.mc === 7) {
        let t = 0;
        for (let k = 0; k < 3; k++) t += 4 * (s[e.c[0] * 4 + k] - 0.5) * (s[e.c[1] * 4 + k] - 0.5);
        r[0] = r[1] = r[2] = borne(t);
      }
      for (let j = 0; j < 3; j++) {
        const o = e.oa[j];
        const x = o > 1 && !e.a[j] ? 0 : s[e.a[j] * 4 + RANG[o]];
        A[j] = o & 1 ? 1 - x : x;
      }
      r[3] = borne(calc(e.ma, A[0], A[1], A[2]) * e.ka);
      for (let k = 0; k < 4; k++) s[60 + k] = r[k];
      if (e.gc) for (let k = 0; k < 3; k++) suite[k] = r[k];
      if (e.ga) suite[3] = r[3];
    }
  };
}

/** « tour » et « hauteur » : angles de vue. Rend { l, h, px } en RVBA, recadré sur le modèle et réduit. */
function dessiner({ parties, textures }, options = {}) {
  const { taille = 384, finesse = 2, tour = 0.6, hauteur = 0.16, cadre } = options;
  const N = taille * finesse;
  const ct = Math.cos(tour);
  const st = Math.sin(tour);
  const ch = Math.cos(hauteur);
  const sh = Math.sin(hauteur);
  const vue = (x, y, z) => {
    const a = ct * x + st * z;
    const b = -st * x + ct * z;
    return [a, ch * y - sh * b, sh * y + ch * b];
  };
  const lampe = norme([-0.45, 0.75, 0.6]);
  const vues = parties.map((p) => {
    const n = p.pos.length / 3;
    const v = new Float32Array(p.pos.length);
    const m = new Float32Array(p.pos.length);
    for (let i = 0; i < n; i++) {
      v.set(vue(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]), i * 3);
      m.set(vue(p.norm[i * 3], p.norm[i * 3 + 1], p.norm[i * 3 + 2]), i * 3);
    }
    return { ...p, v, m };
  });
  let x0 = 1e9;
  let x1 = -1e9;
  let y0 = 1e9;
  let y1 = -1e9;
  for (const p of vues)
    for (const i of p.tri) {
      const x = p.v[i * 3];
      const y = p.v[i * 3 + 1];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  if (cadre) [x0, x1, y0, y1] = cadre;
  if (!(x1 > x0 && y1 > y0)) throw new Error("Modèle vide");
  const e = (N - 4 * finesse) / Math.max(x1 - x0, y1 - y0, 1e-6);
  const l = Math.ceil(((x1 - x0) * e) / finesse + 4);
  const h = Math.ceil(((y1 - y0) * e) / finesse + 4);
  const L = l * finesse;
  const H = h * finesse;
  const m = 2 * finesse;
  const px = new Float32Array(L * H * 4);
  const prof = new Float32Array(L * H).fill(-1e9);
  const trous = new Uint8Array(L * H);
  const marge = Math.max(x1 - x0, y1 - y0) / 4000;
  const images = {};
  const prendre = (nom) =>
    (images[nom] ??= (textures[nom] ?? textures[nom?.replace(/\.tga$/, "")])?.() ?? null);
  const s = new Float32Array(64);
  const r = [0, 0, 0, 0];
  const faire = (p, transparent) => {
    const { mat, tri, v, m: nor, uv, coul } = p;
    const tex = mat.tex.map((t, i) => ({
      ...t,
      im: t.nom ? prendre(t.nom) : null,
      f: repere(t),
      uv: uv[mat.sources[i] < 3 ? mat.sources[i] : 0],
      sphere: t.genre === 2 || mat.sources[i] === 4,
    }));
    const couleur = preparer(mat);
    const seuil = mat.alpha & 1 ? [(mat.alpha >> 4) & 7, ((mat.alpha >> 8) & 255) / 255] : null;
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
      const X = (i) => (v[i * 3] - x0) * e + m;
      const Y = (i) => (y1 - v[i * 3 + 1]) * e + m;
      const ax = X(a);
      const ay = Y(a);
      const bx = X(b);
      const by = Y(b);
      const cx = X(c);
      const cy = Y(c);
      const aire = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!aire || (mat.faces === 2 && aire > 0) || (mat.faces === 1 && aire < 0)) continue;
      const gx = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const dx = Math.min(L - 1, Math.ceil(Math.max(ax, bx, cx)));
      const hy = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const by2 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = hy; y <= by2; y++)
        for (let x = gx; x <= dx; x++) {
          const w1 = ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / aire;
          const w2 = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / aire;
          const w0 = 1 - w1 - w2;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const o = y * L + x;
          const z = w0 * v[a * 3 + 2] + w1 * v[b * 3 + 2] + w2 * v[c * 3 + 2];
          if (z < prof[o] - marge * (transparent ? 4 : 1)) continue;
          // Pochoir : les effets de gaz et de feu ne se voient qu'à travers les formes déjà posées.
          if (mat.pochoir & 1) {
            const g = (mat.pochoir >>> 24) & 255;
            const a = (mat.pochoir >>> 16) & g;
            const b = trous[o] & g;
            if (![false, true, a === b, a !== b, a < b, a <= b, a > b, a >= b][(mat.pochoir >>> 4) & 7])
              continue;
          }
          const mele = (T, k, n) => w0 * T[a * n + k] + w1 * T[b * n + k] + w2 * T[c * n + k];
          const n = norme([mele(nor, 0, 3), mele(nor, 1, 3), mele(nor, 2, 3)]);
          if (n[2] < 0 && !mat.faces) n.forEach((q, i) => (n[i] = -q));
          // Lumière du jeu : une bascule nette entre la couleur claire et la couleur d'ombre, et un léger reflet au bord.
          const d = n[0] * lampe[0] + n[1] * lampe[1] + n[2] * lampe[2];
          const jour = borne((d + 0.05) / 0.3);
          const bord = borne(1 - n[2]) ** 4 * 0.45 * jour;
          for (let k = 0; k < 4; k++) {
            s[k] = k === 3 ? bord : mele(coul, k, 4);
            s[4 + k] = 1;
            s[8 + k] = k === 1 ? bord : k === 3 ? 1 : jour;
          }
          tex.forEach((q, i) => {
            if (!q.im) {
              s.fill(1, 12 + i * 4, 16 + i * 4);
              return;
            }
            const [tu, tv] = q.sphere
              ? [n[0] * 0.5 + 0.5, n[1] * 0.5 + 0.5]
              : [mele(q.uv, 0, 4), mele(q.uv, 1, 4)];
            const [fu, fv] = q.f(tu, tv);
            lireTexture(q.im, fu, fv, q.u, q.v, s, 12 + i * 4);
          });
          couleur(s, r);
          if (
            seuil &&
            !(seuil[0] === 0
              ? false
              : seuil[0] === 1
                ? true
                : seuil[0] === 2
                  ? r[3] === seuil[1]
                  : seuil[0] === 3
                    ? r[3] !== seuil[1]
                    : seuil[0] === 4
                      ? r[3] < seuil[1]
                      : seuil[0] === 5
                        ? r[3] <= seuil[1]
                        : seuil[0] === 6
                          ? r[3] > seuil[1]
                          : r[3] >= seuil[1])
          )
            continue;
          if (mat.pochoir & 1) {
            const f = (mat.poser >>> 8) & 7;
            const r0 = (mat.pochoir >>> 16) & 255;
            trous[o] =
              f === 1
                ? 0
                : f === 2
                  ? r0
                  : f === 3
                    ? Math.min(255, trous[o] + 1)
                    : f === 4
                      ? Math.max(0, trous[o] - 1)
                      : f === 5
                        ? ~trous[o]
                        : trous[o];
          }
          const i = o * 4;
          if (!(mat.profondeur & 0xf00)) {
            if (mat.profondeur & 0x1000) prof[o] = z;
            continue;
          }
          if (transparent) {
            const al = r[3];
            const fs = FACTEURS[(mat.melange >>> 16) & 15] ?? UN;
            const fd = FACTEURS[(mat.melange >>> 20) & 15] ?? ZERO;
            let ajout = 0;
            for (let k = 0; k < 3; k++) {
              const src = r[k];
              const dst = px[i + k];
              const v = borne(src * fs(src, dst, al) + dst * fd(src, dst, al));
              if (v - dst > ajout) ajout = v - dst;
              px[i + k] = v;
            }
            px[i + 3] = fd === FACTEURS[7] ? al + px[i + 3] * (1 - al) : Math.max(px[i + 3], ajout);
          } else {
            px[i] = r[0];
            px[i + 1] = r[1];
            px[i + 2] = r[2];
            px[i + 3] = 1;
          }
          if (mat.profondeur & 0x1000) prof[o] = z;
        }
    }
  };
  const melange = (p) => p.mat.melange >>> 16 !== 0x0101;
  vues.sort((a, b) => a.rang - b.rang || a.prio - b.prio);
  for (const p of vues) faire(p, melange(p));
  // Les effets de gaz occupent bien plus de place que ce qu'on en voit : on recadre sur l'image réelle.
  if (!cadre) {
    let a = L;
    let b = -1;
    let c = H;
    let d = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < L; x++)
        if (px[(y * L + x) * 4 + 3] > 0.02) {
          if (x < a) a = x;
          if (x > b) b = x;
          if (y < c) c = y;
          if (y > d) d = y;
        }
    if (b < 0) throw new Error("Modèle vide");
    if (Math.max(b - a, d - c) < 0.93 * (Math.max(L, H) - 2 * m))
      return dessiner(
        { parties, textures },
        {
          ...options,
          cadre: [x0 + (a - m) / e, x0 + (b + 1 - m) / e, y1 - (d + 1 - m) / e, y1 - (c - m) / e],
        },
      );
  }
  const fin = Buffer.alloc(l * h * 4);
  const k = finesse * finesse;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const q = [0, 0, 0, 0];
      for (let j = 0; j < finesse; j++)
        for (let i = 0; i < finesse; i++) {
          const o = ((y * finesse + j) * L + x * finesse + i) * 4;
          for (let c = 0; c < 4; c++) q[c] += px[o + c];
        }
      const o = (y * l + x) * 4;
      const a = q[3] / k;
      if (a > 0) for (let c = 0; c < 3; c++) fin[o + c] = Math.min(255, Math.round((q[c] / q[3]) * 255));
      fin[o + 3] = Math.round(borne(a) * 255);
    }
  return { l, h, px: fin };
}

/** Écrit une image PNG en RVBA. */
function png({ l, h, px }) {
  const bloc = (nom, d) => {
    const t = Buffer.alloc(8);
    const c = Buffer.alloc(4);
    const corps = Buffer.concat([Buffer.from(nom, "latin1"), d]);
    t.writeUInt32BE(d.length);
    c.writeUInt32BE(zlib.crc32(corps) >>> 0);
    return Buffer.concat([t.subarray(0, 4), corps, c]);
  };
  const t = Buffer.alloc(13);
  t.writeUInt32BE(l, 0);
  t.writeUInt32BE(h, 4);
  t[8] = 8;
  t[9] = 6;
  const lignes = Buffer.alloc(h * (l * 4 + 1));
  for (let y = 0; y < h; y++) px.copy(lignes, y * (l * 4 + 1) + 1, y * l * 4, (y + 1) * l * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloc("IHDR", t),
    bloc("IDAT", zlib.deflateSync(lignes)),
    bloc("IEND", Buffer.alloc(0)),
  ]);
}

module.exports = { dessiner, png };
