// Partage de l'écran entre le jeu et la fiche. Utilisé par la fenêtre du jeu (cadre.cjs) et par la page.
/** Le petit écran d'Azahar : 2,25 fois plus petit que le grand, 4 pixels d'écart (qtconfig.cjs). Mesures dans la largeur donnée. */
const PROPORTION = 2.25;
const ECART = 4;
const BANDE = 0.25;
const bandeDe = (l) => Math.max(280, Math.round(l * BANDE));

/** Où va le jeu et où va la fiche, dans une surface l × h. « trou » : la fiche est posée dans l'image du jeu. */
function plan(l, h, disposition, fiche) {
  if (!fiche) return { jeu: { x: 0, y: 0, l, h }, fiche: null };
  if (disposition === "large") {
    const e = Math.min(l / (400 + 320 / PROPORTION), h / 240);
    const x0 = (l - e * (400 + 320 / PROPORTION)) / 2;
    const haut = (h - 240 * e) / 2;
    const x = Math.round(x0 + 400 * e + ECART);
    const b = Math.round(haut + 240 * e - (240 * e) / PROPORTION) - ECART;
    return { jeu: { x: 0, y: 0, l, h }, fiche: { x, y: 0, l: l - x, h: b }, trou: true };
  }
  const bande = bandeDe(l);
  return { jeu: { x: 0, y: 0, l: l - bande, h }, fiche: { x: l - bande, y: 0, l: bande, h } };
}

const zone = (x, y, l) => ({
  x: Math.round(x),
  y: Math.round(y),
  l: Math.round(l),
  h: Math.round((l * 3) / 4),
});

/** Un jeu DS a deux écrans de même taille, chacun dans sa fenêtre : « ecrans » donne leur place, celui du haut d'abord. « inverse » les échange. */
function planDs(l, h, disposition, fiche, inverse) {
  const bande = fiche ? bandeDe(l) : 0;
  const L = l - bande;
  let a;
  let b = null;
  let f = bande ? { x: L, y: 0, l: bande, h } : null;
  if (disposition === "large") {
    const g = Math.min(l * (1 - BANDE), (h * 4) / 3);
    const p = Math.min(l - g - ECART, g / PROPORTION);
    const x = (l - g - ECART - p) / 2;
    const y = (h - (g * 3) / 4) / 2;
    a = zone(x, y, g);
    b = zone(x + g + ECART, 0, p);
    b.y = a.y + a.h - b.h;
    if (fiche) f = { x: b.x, y: 0, l: l - b.x, h: b.y - ECART };
  } else if (disposition === "cote") {
    const c = Math.min((L - ECART) / 2, (h * 4) / 3);
    const x = (L - 2 * c - ECART) / 2;
    const y = (h - (c * 3) / 4) / 2;
    a = zone(x, y, c);
    b = zone(x + c + ECART, y, c);
  } else if (disposition === "hybride") {
    const c = Math.min(L, (((h - ECART) / 2) * 4) / 3);
    const y = (h - ECART - (c * 3) / 2) / 2;
    a = zone((L - c) / 2, y, c);
    b = zone((L - c) / 2, 0, c);
    b.y = a.y + a.h + ECART;
  } else {
    const c = Math.min(L, (h * 4) / 3);
    a = zone((L - c) / 2, (h - (c * 3) / 4) / 2, c);
  }
  return { ecrans: inverse ? [b, a] : [a, b], fiche: f };
}

module.exports = { plan, planDs };
