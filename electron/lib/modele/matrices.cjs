// Matrices 3×4, en colonnes : [xx, xy, xz, yx, yy, yz, zx, zy, zz, tx, ty, tz].
const IDENTITE = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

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
  const norme = Math.hypot(...v);
  if (!norme) return IDENTITE;
  const [x, y, z] = v.map((q) => q / norme);
  const c = Math.cos(norme * 2);
  const s = Math.sin(norme * 2);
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

module.exports = { IDENTITE, mul, point, inverse, tourner, autourDe };
