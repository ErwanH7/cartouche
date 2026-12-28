// Partage de l'écran entre le jeu et la fiche. Utilisé par la fenêtre du jeu (cadre.cjs) et par la page.
/** Le petit écran d'Azahar : 2,25 fois plus petit que le grand, 4 pixels d'écart (qtconfig.cjs). Mesures dans la largeur donnée. */
const PROPORTION = 2.25, ECART = 4, BANDE = 0.25;
/** Où va le jeu et où va la fiche, dans une surface l × h. « trou » : la fiche est posée dans l'image du jeu. */
function plan(l, h, disposition, fiche) {
  if (!fiche) return { jeu: { x: 0, y: 0, l, h }, fiche: null };
  if (disposition === "large") {
    const e = Math.min(l / (400 + 320 / PROPORTION), h / 240), x0 = (l - e * (400 + 320 / PROPORTION)) / 2, haut = (h - 240 * e) / 2;
    const x = Math.round(x0 + 400 * e + ECART), b = Math.round(haut + 240 * e - (240 * e) / PROPORTION) - ECART;
    return { jeu: { x: 0, y: 0, l, h }, fiche: { x, y: 0, l: l - x, h: b }, trou: true };
  }
  const bande = Math.max(280, Math.round(l * BANDE));
  return { jeu: { x: 0, y: 0, l: l - bande, h }, fiche: { x: l - bande, y: 0, l: bande, h } };
}
module.exports = { plan };
