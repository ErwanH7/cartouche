// Dessine un modèle dans une image fixe à fond transparent. Tout se fait au processeur, une seule fois
// par Pokémon : rien ne tourne pendant la partie.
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

function lireTexture(im, u, v, boucleU, boucleV, sortie, place) {
  const { l: largeur, h: hauteur, px: pixels } = im;
  const x = replier(u, boucleU) * largeur - 0.5;
  const y = (1 - replier(v, boucleV)) * hauteur - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const tour = (a, n, g) => (g === 2 ? (a + n) % n : a < 0 ? 0 : a >= n ? n - 1 : a);
  const xa = tour(x0, largeur, boucleU);
  const xb = tour(x0 + 1, largeur, boucleU);
  const ya = tour(y0, hauteur, boucleV) * largeur;
  const yb = tour(y0 + 1, hauteur, boucleV) * largeur;
  const a = ((1 - fx) * (1 - fy)) / 255;
  const b = (fx * (1 - fy)) / 255;
  const c = ((1 - fx) * fy) / 255;
  const d = (fx * fy) / 255;
  for (let k = 0; k < 4; k++)
    sortie[place + k] =
      pixels[(ya + xa) * 4 + k] * a +
      pixels[(ya + xb) * 4 + k] * b +
      pixels[(yb + xa) * 4 + k] * c +
      pixels[(yb + xb) * 4 + k] * d;
}

/**
 * Les six étages de couleur de la console. Le rouge, le vert ou le bleu pris seuls dans la couleur
 * principale règlent des effets animés, laissés au repos. « sources » : quatre nombres chacune ; 13 =
 * réserve, 14 = constante, 15 = étage précédent.
 */
function preparer(mat) {
  const octets = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24].map((x) => x / 255);
  const etages = mat.etages.map((etage, i) => ({
    c: [0, 4, 8].map((d) => (etage.src >>> d) & 15),
    a: [16, 20, 24].map((d) => (etage.src >>> d) & 15),
    oc: [0, 4, 8].map((d) => (etage.op >>> d) & 15),
    oa: [12, 16, 20].map((d) => (etage.op >>> d) & 7),
    mc: etage.mode & 15,
    ma: (etage.mode >>> 16) & 15,
    kc: 1 << (etage.k & 3),
    ka: 1 << ((etage.k >>> 16) & 3),
    cst: octets(mat.consts[mat.choix[i]] ?? etage.coul),
    gc: i < 4 && (mat.garder >>> (8 + i)) & 1,
    ga: i < 4 && (mat.garder >>> (12 + i)) & 1,
  }));
  const depart = octets(mat.tampon);
  const calc = (mode, a, b, c) =>
    mode === 0
      ? a
      : mode === 1
        ? a * b
        : mode === 2
          ? a + b
          : mode === 3
            ? a + b - 0.5
            : mode === 4
              ? a * c + b * (1 - c)
              : mode === 5
                ? a - b
                : mode === 8
                  ? a * b + c
                  : mode === 9
                    ? Math.min(a + b, 1) * c
                    : a;
  const A = [0, 0, 0];
  const RANG = [3, 3, 0, 0, 1, 1, 2, 2];
  return (sources, sortie) => {
    let suite = depart;
    sources.fill(0, 60, 64);
    for (const etage of etages) {
      const res = suite;
      suite = [...suite];
      for (let k = 0; k < 4; k++) {
        sources[52 + k] = res[k];
        sources[56 + k] = etage.cst[k];
      }
      for (let k = 0; k < 3; k++) {
        for (let j = 0; j < 3; j++) {
          const operande = etage.oc[j];
          const b = etage.c[j] * 4;
          const x =
            operande > 3 && !b ? 0 : sources[b + (operande < 2 ? k : operande < 4 ? 3 : (operande >> 2) - 1)];
          A[j] = operande & 1 ? 1 - x : x;
        }
        sortie[k] = borne(calc(etage.mc, A[0], A[1], A[2]) * etage.kc);
      }
      if (etage.mc === 6 || etage.mc === 7) {
        let t = 0;
        for (let k = 0; k < 3; k++)
          t += 4 * (sources[etage.c[0] * 4 + k] - 0.5) * (sources[etage.c[1] * 4 + k] - 0.5);
        sortie[0] = sortie[1] = sortie[2] = borne(t);
      }
      for (let j = 0; j < 3; j++) {
        const operande = etage.oa[j];
        const x = operande > 1 && !etage.a[j] ? 0 : sources[etage.a[j] * 4 + RANG[operande]];
        A[j] = operande & 1 ? 1 - x : x;
      }
      sortie[3] = borne(calc(etage.ma, A[0], A[1], A[2]) * etage.ka);
      for (let k = 0; k < 4; k++) sources[60 + k] = sortie[k];
      if (etage.gc) for (let k = 0; k < 3; k++) suite[k] = sortie[k];
      if (etage.ga) suite[3] = sortie[3];
    }
  };
}

/** « tour » et « hauteur » : angles de vue. Rend { l, h, px } en RVBA, recadré sur le modèle et réduit. */
function dessiner({ parties, textures }, options = {}) {
  const { taille = 384, finesse = 2, tour = 0.6, hauteur = 0.16, cadre } = options;
  const cote = taille * finesse;
  const cosTour = Math.cos(tour);
  const sinTour = Math.sin(tour);
  const cosHauteur = Math.cos(hauteur);
  const sinHauteur = Math.sin(hauteur);
  const vue = (x, y, z) => {
    const a = cosTour * x + sinTour * z;
    const b = -sinTour * x + cosTour * z;
    return [a, cosHauteur * y - sinHauteur * b, sinHauteur * y + cosHauteur * b];
  };
  const lampe = norme([-0.45, 0.75, 0.6]);
  const vues = parties.map((partie) => {
    const nombre = partie.pos.length / 3;
    const sommets = new Float32Array(partie.pos.length);
    const normales = new Float32Array(partie.pos.length);
    for (let i = 0; i < nombre; i++) {
      sommets.set(vue(partie.pos[i * 3], partie.pos[i * 3 + 1], partie.pos[i * 3 + 2]), i * 3);
      normales.set(vue(partie.norm[i * 3], partie.norm[i * 3 + 1], partie.norm[i * 3 + 2]), i * 3);
    }
    return { ...partie, v: sommets, m: normales };
  });
  let xMin = 1e9;
  let xMax = -1e9;
  let yMin = 1e9;
  let yMax = -1e9;
  for (const vueCourante of vues)
    for (const i of vueCourante.tri) {
      const x = vueCourante.v[i * 3];
      const y = vueCourante.v[i * 3 + 1];
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
  if (cadre) [xMin, xMax, yMin, yMax] = cadre;
  if (!(xMax > xMin && yMax > yMin)) throw new Error("Modèle vide");
  const echelle = (cote - 4 * finesse) / Math.max(xMax - xMin, yMax - yMin, 1e-6);
  const largeurImage = Math.ceil(((xMax - xMin) * echelle) / finesse + 4);
  const hauteurImage = Math.ceil(((yMax - yMin) * echelle) / finesse + 4);
  const largeurFine = largeurImage * finesse;
  const hauteurFine = hauteurImage * finesse;
  const retrait = 2 * finesse;
  const pixels = new Float32Array(largeurFine * hauteurFine * 4);
  const prof = new Float32Array(largeurFine * hauteurFine).fill(-1e9);
  const trous = new Uint8Array(largeurFine * hauteurFine);
  const marge = Math.max(xMax - xMin, yMax - yMin) / 4000;
  const images = {};
  const prendre = (nom) =>
    (images[nom] ??= (textures[nom] ?? textures[nom?.replace(/\.tga$/, "")])?.() ?? null);
  const sources = new Float32Array(64);
  const resultat = [0, 0, 0, 0];
  const faire = (p, transparent) => {
    const { mat, tri, v: sommets, m: nor, uv, coul } = p;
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
      const X = (i) => (sommets[i * 3] - xMin) * echelle + retrait;
      const Y = (i) => (yMax - sommets[i * 3 + 1]) * echelle + retrait;
      const ax = X(a);
      const ay = Y(a);
      const bx = X(b);
      const by = Y(b);
      const cx = X(c);
      const cy = Y(c);
      const aire = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!aire || (mat.faces === 2 && aire > 0) || (mat.faces === 1 && aire < 0)) continue;
      const gauche = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const droite = Math.min(largeurFine - 1, Math.ceil(Math.max(ax, bx, cx)));
      const haut = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const by2 = Math.min(hauteurFine - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = haut; y <= by2; y++)
        for (let x = gauche; x <= droite; x++) {
          const w1 = ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / aire;
          const w2 = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / aire;
          const w0 = 1 - w1 - w2;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const place = y * largeurFine + x;
          const z = w0 * sommets[a * 3 + 2] + w1 * sommets[b * 3 + 2] + w2 * sommets[c * 3 + 2];
          if (z < prof[place] - marge * (transparent ? 4 : 1)) continue;
          // Pochoir : les effets de gaz et de feu ne se voient qu'à travers les formes déjà posées.
          if (mat.pochoir & 1) {
            const masque = (mat.pochoir >>> 24) & 255;
            const reference = (mat.pochoir >>> 16) & masque;
            const autre = trous[place] & masque;
            if (
              ![
                false,
                true,
                reference === autre,
                reference !== autre,
                reference < autre,
                reference <= autre,
                reference > autre,
                reference >= autre,
              ][(mat.pochoir >>> 4) & 7]
            )
              continue;
          }
          const mele = (T, k, n) => w0 * T[a * n + k] + w1 * T[b * n + k] + w2 * T[c * n + k];
          const normale = norme([mele(nor, 0, 3), mele(nor, 1, 3), mele(nor, 2, 3)]);
          if (normale[2] < 0 && !mat.faces) normale.forEach((q, i) => (normale[i] = -q));
          // Lumière du jeu : une bascule nette entre la couleur claire et la couleur d'ombre, et un
          // léger reflet au bord.
          const d = normale[0] * lampe[0] + normale[1] * lampe[1] + normale[2] * lampe[2];
          const jour = borne((d + 0.05) / 0.3);
          const bord = borne(1 - normale[2]) ** 4 * 0.45 * jour;
          for (let k = 0; k < 4; k++) {
            sources[k] = k === 3 ? bord : mele(coul, k, 4);
            sources[4 + k] = 1;
            sources[8 + k] = k === 1 ? bord : k === 3 ? 1 : jour;
          }
          tex.forEach((texture, i) => {
            if (!texture.im) {
              sources.fill(1, 12 + i * 4, 16 + i * 4);
              return;
            }
            const [tu, tv] = texture.sphere
              ? [normale[0] * 0.5 + 0.5, normale[1] * 0.5 + 0.5]
              : [mele(texture.uv, 0, 4), mele(texture.uv, 1, 4)];
            const [fu, fv] = texture.f(tu, tv);
            lireTexture(texture.im, fu, fv, texture.u, texture.v, sources, 12 + i * 4);
          });
          couleur(sources, resultat);
          if (
            seuil &&
            !(seuil[0] === 0
              ? false
              : seuil[0] === 1
                ? true
                : seuil[0] === 2
                  ? resultat[3] === seuil[1]
                  : seuil[0] === 3
                    ? resultat[3] !== seuil[1]
                    : seuil[0] === 4
                      ? resultat[3] < seuil[1]
                      : seuil[0] === 5
                        ? resultat[3] <= seuil[1]
                        : seuil[0] === 6
                          ? resultat[3] > seuil[1]
                          : resultat[3] >= seuil[1])
          )
            continue;
          if (mat.pochoir & 1) {
            const fonction = (mat.poser >>> 8) & 7;
            const r0 = (mat.pochoir >>> 16) & 255;
            trous[place] =
              fonction === 1
                ? 0
                : fonction === 2
                  ? r0
                  : fonction === 3
                    ? Math.min(255, trous[place] + 1)
                    : fonction === 4
                      ? Math.max(0, trous[place] - 1)
                      : fonction === 5
                        ? ~trous[place]
                        : trous[place];
          }
          const i = place * 4;
          if (!(mat.profondeur & 0xf00)) {
            if (mat.profondeur & 0x1000) prof[place] = z;
            continue;
          }
          if (transparent) {
            const alpha = resultat[3];
            const fs = FACTEURS[(mat.melange >>> 16) & 15] ?? UN;
            const fd = FACTEURS[(mat.melange >>> 20) & 15] ?? ZERO;
            let ajout = 0;
            for (let k = 0; k < 3; k++) {
              const src = resultat[k];
              const dst = pixels[i + k];
              const v = borne(src * fs(src, dst, alpha) + dst * fd(src, dst, alpha));
              if (v - dst > ajout) ajout = v - dst;
              pixels[i + k] = v;
            }
            pixels[i + 3] =
              fd === FACTEURS[7] ? alpha + pixels[i + 3] * (1 - alpha) : Math.max(pixels[i + 3], ajout);
          } else {
            pixels[i] = resultat[0];
            pixels[i + 1] = resultat[1];
            pixels[i + 2] = resultat[2];
            pixels[i + 3] = 1;
          }
          if (mat.profondeur & 0x1000) prof[place] = z;
        }
    }
  };
  const melange = (p) => p.mat.melange >>> 16 !== 0x0101;
  vues.sort((a, b) => a.rang - b.rang || a.prio - b.prio);
  for (const p of vues) faire(p, melange(p));
  // Les effets de gaz occupent bien plus de place que ce qu'on en voit : on recadre sur l'image réelle.
  if (!cadre) {
    let gauche = largeurFine;
    let droite = -1;
    let haut = hauteurFine;
    let bas = -1;
    for (let y = 0; y < hauteurFine; y++)
      for (let x = 0; x < largeurFine; x++)
        if (pixels[(y * largeurFine + x) * 4 + 3] > 0.02) {
          if (x < gauche) gauche = x;
          if (x > droite) droite = x;
          if (y < haut) haut = y;
          if (y > bas) bas = y;
        }
    if (droite < 0) throw new Error("Modèle vide");
    if (Math.max(droite - gauche, bas - haut) < 0.93 * (Math.max(largeurFine, hauteurFine) - 2 * retrait))
      return dessiner(
        { parties, textures },
        {
          ...options,
          cadre: [
            xMin + (gauche - retrait) / echelle,
            xMin + (droite + 1 - retrait) / echelle,
            yMax - (bas + 1 - retrait) / echelle,
            yMax - (haut - retrait) / echelle,
          ],
        },
      );
  }
  const fin = Buffer.alloc(largeurImage * hauteurImage * 4);
  const echantillons = finesse * finesse;
  for (let y = 0; y < hauteurImage; y++)
    for (let x = 0; x < largeurImage; x++) {
      const somme = [0, 0, 0, 0];
      for (let j = 0; j < finesse; j++)
        for (let i = 0; i < finesse; i++) {
          const o = ((y * finesse + j) * largeurFine + x * finesse + i) * 4;
          for (let c = 0; c < 4; c++) somme[c] += pixels[o + c];
        }
      const place = (y * largeurImage + x) * 4;
      const alpha = somme[3] / echantillons;
      if (alpha > 0)
        for (let c = 0; c < 3; c++) fin[place + c] = Math.min(255, Math.round((somme[c] / somme[3]) * 255));
      fin[place + 3] = Math.round(borne(alpha) * 255);
    }
  return { l: largeurImage, h: hauteurImage, px: fin };
}

function png({ l: largeur, h: hauteur, px: pixels }) {
  const bloc = (nom, donnees) => {
    const t = Buffer.alloc(8);
    const controle = Buffer.alloc(4);
    const corps = Buffer.concat([Buffer.from(nom, "latin1"), donnees]);
    t.writeUInt32BE(donnees.length);
    controle.writeUInt32BE(zlib.crc32(corps) >>> 0);
    return Buffer.concat([t.subarray(0, 4), corps, controle]);
  };
  const t = Buffer.alloc(13);
  t.writeUInt32BE(largeur, 0);
  t.writeUInt32BE(hauteur, 4);
  t[8] = 8;
  t[9] = 6;
  const lignes = Buffer.alloc(hauteur * (largeur * 4 + 1));
  for (let y = 0; y < hauteur; y++)
    pixels.copy(lignes, y * (largeur * 4 + 1) + 1, y * largeur * 4, (y + 1) * largeur * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloc("IHDR", t),
    bloc("IDAT", zlib.deflateSync(lignes)),
    bloc("IEND", Buffer.alloc(0)),
  ]);
}

module.exports = { dessiner, png };
