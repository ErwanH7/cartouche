// Le logo d'un jeu, tiré de la ROM du joueur : bannière du menu de la console pour la 3DS, écran-titre pour la DS. Rien n'est livré avec l'appli.
const fs = require("fs");
const { Rom } = require("./romfs.cjs");
const { image } = require("./modele.cjs");
const { png } = require("./rendu.cjs");
/** Blocs de la bannière (CBMD) : 0 est commun, les autres remplacent ses images selon la région et la langue. */
const BLOCS = { fr: [2, 11], en: [1, 10] };

function lz(s, o) {
  const t = s.readUInt32LE(o) >>> 8;
  const r = Buffer.alloc(t);
  let i = o + 4;
  let p = 0;
  while (p < t) {
    const f = s[i++];
    for (let k = 7; k >= 0 && p < t; k--) {
      if (!((f >> k) & 1)) {
        r[p++] = s[i++];
        continue;
      }
      const a = s[i++];
      const h = a >> 4;
      let l;
      let d;
      if (s[o] === 0x10) {
        l = h + 3;
        d = ((a & 15) << 8) | s[i++];
      } else if (h === 0) {
        l = (((a & 15) << 4) | (s[i] >> 4)) + 0x11;
        d = ((s[i] & 15) << 8) | s[i + 1];
        i += 2;
      } else if (h === 1) {
        l = (((a & 15) << 12) | (s[i] << 4) | (s[i + 1] >> 4)) + 0x111;
        d = ((s[i + 1] & 15) << 8) | s[i + 2];
        i += 3;
      } else {
        l = h + 1;
        d = ((a & 15) << 8) | s[i++];
      }
      for (d++; l && p < t; l--, p++) r[p] = r[p - d];
    }
  }
  return r;
}

function textures(d) {
  const r = {};
  for (let p = 0; (p = d.indexOf("TXOB", p, "latin1")) >= 0; p += 4) {
    const u = (o) => d.readUInt32LE(p + o);
    const n = p + 8 + u(8);
    const nom = d.toString("latin1", n, d.indexOf(0, n));
    const h = u(0x38);
    const l = u(0x3c);
    const debut = p + 0x44 + u(0x44);
    if (l > 0 && h > 0 && l <= 1024 && h <= 1024 && debut + u(0x40) <= d.length)
      r[nom] = { l, h, format: u(0x30), octets: d.subarray(debut, debut + u(0x40)) };
  }
  return r;
}

function lireBanniere(chemin) {
  const r = new Rom(chemin);
  const ex = r.ncch + r.lire(r.ncch + 0x1a0, 4).readUInt32LE() * 512;
  const tete = r.lire(ex, 0x200);
  for (let i = 0; i < 10; i++)
    if (tete.toString("latin1", i * 16, i * 16 + 8).replace(/\0/g, "") === "banner")
      return r.lire(ex + 0x200 + tete.readUInt32LE(i * 16 + 8), tete.readUInt32LE(i * 16 + 12));
  return null;
}

/** Retire le vide autour du dessin. */
function recadrer({ l, h, px }) {
  let g = l;
  let d = -1;
  let a = h;
  let b = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++)
      if (px[(y * l + x) * 4 + 3] > 24) {
        if (x < g) g = x;
        if (x > d) d = x;
        if (y < a) a = y;
        if (y > b) b = y;
      }
  if (d < 0) return null;
  const L = d - g + 1;
  const H = b - a + 1;
  const r = Buffer.alloc(L * H * 4);
  for (let y = 0; y < H; y++)
    Buffer.from(px.buffer, px.byteOffset, px.length).copy(
      r,
      y * L * 4,
      ((a + y) * l + g) * 4,
      ((a + y) * l + g + L) * 4,
    );
  return { l: L, h: H, px: r };
}

/** Les rectangles sur lesquels la bannière affiche une image entière, dans l'ordre du modèle. Ils donnent les vraies proportions : l'image de X et Y est stockée deux fois trop étroite. */
function rectangles(d) {
  const r = [];
  const u = (o) => (o >= 0 && o + 4 <= d.length ? d.readUInt32LE(o) : 0);
  for (let o = 0; o + 0x40 < d.length; o += 4) {
    if (u(o) !== 0x40000002) continue;
    const taille = u(o + 0x14);
    const debut = o + 0x18 + u(o + 0x18);
    const pas = u(o + 0x24);
    const n = u(o + 0x28);
    const liste = o + 0x2c + u(o + 0x2c);
    if (!pas || pas > 64 || taille !== pas * 4 || n > 8 || debut + taille > d.length) continue;
    const champs = {};
    for (let k = 0; k < n; k++) {
      const c = liste + k * 4 + u(liste + k * 4);
      if (u(c + 0x24) !== 0x1406 || c + 0x34 > d.length) continue;
      champs[u(c + 4)] = [0, 1, 2, 3].map((i) =>
        [0, 4].map((q) => d.readFloatLE(debut + i * pas + u(c + 0x30) + q) * d.readFloatLE(c + 0x2c)),
      );
    }
    if (
      !champs[0] ||
      !champs[4] ||
      champs[4].flat().some((v) => Math.min(Math.abs(v), Math.abs(v - 1)) > 0.02)
    )
      continue;
    const [x, y] = [0, 1].map((k) => champs[0].map((p) => p[k]));
    r.push({
      x: Math.min(...x),
      y: Math.min(...y),
      l: Math.max(...x) - Math.min(...x),
      h: Math.max(...y) - Math.min(...y),
    });
  }
  return r;
}

/** Dessine chaque image sur son rectangle, la première au-dessus. Moyenne des quatre points voisins, pour des bords nets et sans dents. */
function assembler(l) {
  const x0 = Math.min(...l.map((e) => e.r.x));
  const haut = Math.max(...l.map((e) => e.r.y + e.r.h));
  const k = Math.max(...l.flatMap((e) => [e.i.l / e.r.l, e.i.h / e.r.h]));
  const L = Math.ceil((Math.max(...l.map((e) => e.r.x + e.r.l)) - x0) * k);
  const H = Math.ceil((haut - Math.min(...l.map((e) => e.r.y))) * k);
  const px = Buffer.alloc(L * H * 4);
  for (const { i, r } of [...l].reverse())
    for (let y = 0; y < H; y++)
      for (let x = 0; x < L; x++) {
        const u = (((x + 0.5) / k + x0 - r.x) / r.l) * i.l - 0.5;
        const v = (((y + 0.5) / k - haut + r.y + r.h) / r.h) * i.h - 0.5;
        if (u < -0.5 || v < -0.5 || u > i.l - 0.5 || v > i.h - 0.5) continue;
        const c = [0, 0, 0, 0];
        const a = Math.floor(u);
        const b = Math.floor(v);
        for (const [X, Y, p] of [
          [a, b, (a + 1 - u) * (b + 1 - v)],
          [a + 1, b, (u - a) * (b + 1 - v)],
          [a, b + 1, (a + 1 - u) * (v - b)],
          [a + 1, b + 1, (u - a) * (v - b)],
        ]) {
          if (X < 0 || Y < 0 || X >= i.l || Y >= i.h) continue;
          const o = (Y * i.l + X) * 4;
          const w = (p * i.px[o + 3]) / 255;
          c[3] += w;
          for (let q = 0; q < 3; q++) c[q] += w * i.px[o + q];
        }
        const o = (y * L + x) * 4;
        const sous = (px[o + 3] / 255) * (1 - c[3]);
        const t = c[3] + sous;
        if (!t) continue;
        for (let q = 0; q < 3; q++) px[o + q] = Math.min(255, (c[q] + px[o + q] * sous) / t);
        px[o + 3] = Math.round(t * 255);
      }
  return { l: L, h: H, px };
}

/** @returns {Buffer | null} un PNG, ou null si la bannière ne ressemble pas à celles qu'on connaît. */
function de3ds(chemin, langue) {
  const b = lireBanniere(chemin);
  if (b?.toString("latin1", 0, 4) !== "CBMD") return null;
  const bloc = (k) => {
    const o = b.readUInt32LE(8 + k * 4);
    return o && o < b.length && b[o] === 0x11 ? lz(b, o) : null;
  };
  const commun = bloc(0);
  const sien = BLOCS[langue].map(bloc).find(Boolean);
  if (!commun) return null;
  const t = { ...textures(commun), ...(sien && textures(sien)) };
  const lire = (n) => t[n] && image(t[n].octets, t[n].l, t[n].h, t[n].format);
  const un = lire("COMMON1") ?? lire("COMMON");
  const deux = lire("COMMON2");
  if (!un) return null;
  // Ultra-Soleil : la deuxième image n'est que la transparence de la première. Rubis Oméga : c'est la suite du titre.
  if (deux && t.COMMON2.format === 8) {
    if (deux.px.length !== un.px.length) return null;
    for (let i = 3; i < un.px.length; i += 4) un.px[i] = deux.px[i];
  }
  const l = [un, ...(deux && t.COMMON2.format !== 8 ? [deux] : [])];
  const r = rectangles(commun);
  if (r.length < l.length) return null;
  // Une image pleine d'un bord à l'autre est un décor, pas un logo.
  if (l.some((x) => x.px[3] > 250 && x.px[x.px.length - 1] > 250)) return null;
  const fini = recadrer(assembler(l.map((i, k) => ({ i, r: r[k] }))));
  return fini && png(fini);
}

/** Lit seulement les fichiers demandés dans une ROM de DS. */
function ouvrirDs(chemin, faire) {
  const fd = fs.openSync(chemin, "r");
  const lire = (o, n) => {
    const b = Buffer.alloc(n);
    fs.readSync(fd, b, 0, n, o);
    return b;
  };
  try {
    const e = lire(0, 0x50);
    const noms = lire(e.readUInt32LE(0x40), e.readUInt32LE(0x44));
    const places = lire(e.readUInt32LE(0x48), e.readUInt32LE(0x4c));
    const fichiers = {};
    (function dossier(i, debut) {
      let o = noms.readUInt32LE(i * 8);
      let n = noms.readUInt16LE(i * 8 + 4);
      while (noms[o]) {
        const l = noms[o] & 127;
        const sous = noms[o] & 128;
        const nom = debut + noms.toString("latin1", o + 1, o + 1 + l);
        o += 1 + l;
        if (sous) {
          dossier(noms.readUInt16LE(o) & 0xfff, nom + "/");
          o += 2;
        } else fichiers[nom] = n++;
      }
    })(0, "");
    return faire(Object.keys(fichiers), (nom) => {
      const i = fichiers[nom] * 8;
      const a = places.readUInt32LE(i);
      return lire(a, places.readUInt32LE(i + 4) - a);
    });
  } finally {
    fs.closeSync(fd);
  }
}

function narc(b) {
  if (b.toString("latin1", 0, 4) !== "NARC") return [];
  const n = b.readUInt32LE(0x18);
  let p = 0x10 + b.readUInt32LE(0x14);
  p += b.readUInt32LE(p + 4) + 8;
  return Array.from({ length: n }, (_, i) => {
    const f = b.subarray(p + b.readUInt32LE(0x1c + i * 8), p + b.readUInt32LE(0x20 + i * 8));
    return (f[0] === 0x10 || f[0] === 0x11) && f.length > 8 ? lz(f, 0) : f;
  });
}

const genre = (b) => b.toString("latin1", 0, 4);

/** Une image en 256 couleurs : les carreaux dans l'ordre, ou placés par un plan. La couleur 0 est transparente. */
function carreaux(dessin, couleurs, plan) {
  const g = dessin.indexOf("RAHC");
  const d = dessin.subarray(g + 0x20, g + 0x20 + dessin.readUInt32LE(g + 0x18));
  const c = couleurs.subarray(couleurs.indexOf("TTLP") + 0x18);
  const k = plan ? plan.indexOf("NRCS") : 0;
  const lire = plan ? (i) => plan.readUInt16LE(k + 0x14 + i * 2) : (i) => i;
  const n = plan ? plan.readUInt32LE(k + 0x10) >> 1 : d.length >> 6;
  const L = 256;
  const H = Math.ceil(n / 32) * 8;
  const px = Buffer.alloc(L * H * 4);
  for (let i = 0; i < n; i++) {
    const e = lire(i);
    const t = e & 1023;
    for (let q = 0; q < 64; q++) {
      const v = d[t * 64 + q];
      if (!v || v * 2 + 2 > c.length) continue;
      const x = q & 7;
      const y = q >> 3;
      const o =
        (((i >> 5) * 8 + (plan && e & 2048 ? 7 - y : y)) * L +
          (i & 31) * 8 +
          (plan && e & 1024 ? 7 - x : x)) *
        4;
      const w = c.readUInt16LE(v * 2);
      px[o] = ((w & 31) * 255) / 31;
      px[o + 1] = (((w >> 5) & 31) * 255) / 31;
      px[o + 2] = (((w >> 10) & 31) * 255) / 31;
      px[o + 3] = 255;
    }
  }
  return { l: L, h: H, px };
}

/** Les logos occidentaux ont tous « Pokémon » en jaune cerclé de bleu : sans ces deux couleurs, ce n'est pas le logo. */
function resemble({ px }) {
  let n = 0;
  let jaune = 0;
  let bleu = 0;
  for (let i = 0; i < px.length; i += 4)
    if (px[i + 3]) {
      const [r, v, b] = [px[i], px[i + 1], px[i + 2]];
      n++;
      if (r > 200 && v > 140 && b < 110) jaune++;
      else if (b > 90 && r < 110 && b > v + 15) bleu++;
    }
  return n > 4000 && n < 40000 && jaune > n * 0.12 && bleu > n * 0.06;
}

/** @returns {Buffer | null} Vérifié sur Platine, Noir et Noir 2. Un autre jeu garde son nom écrit si l'image ne ressemble pas à un logo. */
function deDs(chemin) {
  return ouvrirDs(chemin, (noms, lire) => {
    const essais = [];
    if (noms.includes("a/0/2/6")) {
      const l = narc(lire("a/0/2/6"));
      if (l.length > 2 && genre(l[0]) === "RGCN" && genre(l[1]) === "RCSN" && genre(l[2]) === "RLCN")
        essais.push([l[0], l[2], l[1]]);
    }
    for (const n of noms.filter((x) => x.endsWith("titledemo.narc"))) {
      const l = narc(lire(n));
      const couleurs = l.filter((x) => genre(x) === "RLCN");
      for (const d of l)
        if (genre(d) === "RGCN" && d.readUInt32LE(d.indexOf("RAHC") + 0xc) === 4)
          for (const c of couleurs) essais.push([d, c, null]);
    }
    for (const e of essais) {
      const i = carreaux(...e);
      if (!resemble(i)) continue;
      const r = recadrer(i);
      if (r) return png(r);
    }
    return null;
  });
}

module.exports = { de3ds, deDs, carreaux, resemble, recadrer };
