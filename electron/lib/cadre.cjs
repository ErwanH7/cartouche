// Pose les fenêtres du jeu dans celle de Cartouche : sans bordure, à leur taille, et attachées à elle. Azahar en a une, melonDS une par écran.
// Dans celle d'Azahar, un trou au-dessus du petit écran laisse voir la page, où se trouve la fiche du Pokémon.
const koffi = require("koffi"), { screen } = require("electron"), fenetres = require("./premier-plan.cjs"), { plan, planDs } = require("./plan.cjs");
const u = koffi.load("user32.dll"), g = koffi.load("gdi32.dll");
const SetWindowPos = u.func("bool __stdcall SetWindowPos(void* h, intptr_t apres, int x, int y, int l, int ht, uint32_t f)");
const SetWindowLongPtrW = u.func("intptr_t __stdcall SetWindowLongPtrW(void* h, int i, intptr_t v)"), GetWindowLongPtrW = u.func("intptr_t __stdcall GetWindowLongPtrW(void* h, int i)");
const SetWindowRgn = u.func("int __stdcall SetWindowRgn(void* h, void* r, bool redessine)");
const CreateRectRgn = g.func("void* __stdcall CreateRectRgn(int x, int y, int d, int b)"), CombineRgn = g.func("int __stdcall CombineRgn(void* r, void* a, void* b, int mode)"), DeleteObject = g.func("bool __stdcall DeleteObject(void* o)");
const RECT = koffi.struct("RECT_CADRE", { x: "int", y: "int", d: "int", b: "int" }), GetWindowRect = u.func("bool __stdcall GetWindowRect(void* h, _Out_ RECT_CADRE* r)");
const STYLE = -16, PARENT = -8, BORDURES = 0x00cf0000, POPUP = 0x80000000, POSE = 0x4000 | 0x20 | 0x10 | 0x4, OTER = 4;

let c = null; // { fen, voir, visible, parent, jeux: [{ h, dernier }] }
const actif = () => !!c;
function region(z, trou, visible, k) {
  if (!visible || !z) return CreateRectRgn(0, 0, 0, 0);
  const r = CreateRectRgn(0, 0, Math.round(z.l * k), Math.round(z.h * k));
  if (trou) { const t = CreateRectRgn(...[trou.x, trou.y, trou.x + trou.l, trou.y + trou.h].map((v) => Math.round(v * k))); CombineRgn(r, r, t, OTER); DeleteObject(t); }
  return r;
}
/** Remet les fenêtres du jeu à leur place si quelque chose a changé. Appelé souvent : ne fait rien quand tout est bon. */
function poser(forcer) {
  if (!c || c.fen.isDestroyed() || c.fen.isMinimized()) return;
  const b = c.fen.getContentBounds(), ph = screen.dipToScreenRect(c.fen, b), k = ph.width / b.width, { disposition, fiche, ds, inverse } = c.voir();
  const p = ds ? planDs(b.width, b.height, disposition, fiche, inverse) : plan(b.width, b.height, disposition, fiche), zones = ds ? p.ecrans : [p.jeu];
  c.jeux.forEach((x, i) => {
    const z = zones[i], trou = p.trou ? p.fiche : null, r = {}; let force = forcer;
    if (z) {
      const cible = { x: ph.x + Math.round(z.x * k), y: ph.y + Math.round(z.y * k), l: Math.round(z.l * k), h: Math.round(z.h * k) };
      GetWindowRect(x.h, r);
      const bouge = r.x !== cible.x || r.y !== cible.y || r.d - r.x !== cible.l || r.b - r.y !== cible.h, style = Number(BigInt.asUintN(32, BigInt(GetWindowLongPtrW(x.h, STYLE))));
      if (style & BORDURES) { SetWindowLongPtrW(x.h, STYLE, ((style & ~BORDURES) | POPUP) >>> 0); force = true; }
      if (GetWindowLongPtrW(x.h, PARENT) != c.parent) SetWindowLongPtrW(x.h, PARENT, c.parent);
      if (bouge || force) SetWindowPos(x.h, 0, cible.x, cible.y, cible.l, cible.h, POSE);
    }
    // La région donnée à Windows lui appartient ensuite : on ne la libère pas.
    x.z = z; const cle = JSON.stringify([z, trou, c.visible, k]); if (force || cle !== x.dernier) { SetWindowRgn(x.h, region(z, trou, c.visible, k), true); x.dernier = cle; }
  });
}
const voiler = (h) => { SetWindowRgn(h, CreateRectRgn(0, 0, 0, 0), true); };
/** « fenetresDuJeu » : la principale d'abord. « voir » rend la disposition et si la fiche est affichée. Tout reste invisible jusqu'à montrer(). */
function attacher(fenetresDuJeu, fen, voir) {
  c = { fen, voir, visible: false, jeux: fenetresDuJeu.map((h) => ({ h, dernier: "" })), parent: Number(fen.getNativeWindowHandle().readBigInt64LE()) };
  fenetresDuJeu.forEach(voiler); poser(true);
}
/** Place d'une fenêtre du jeu, ou null si la disposition ne la montre pas. */
const zone = (h) => c?.jeux.find((x) => x.h === h)?.z ?? null;
const viser = () => { if (c) fenetres.viser(c.jeux[0].h); };
function montrer() { if (!c) return; c.visible = true; poser(true); viser(); }
function cacher() { if (!c) return; c.visible = false; poser(true); }
/** À faire avant de fermer l'émulateur : Windows détruit une fenêtre attachée en même temps que son parent. */
function detacher() { if (!c) return; for (const x of c.jeux) SetWindowLongPtrW(x.h, PARENT, 0); c = null; }
const oublier = () => { c = null; };
module.exports = { zone, actif, attacher, voiler, poser, montrer, cacher, viser, detacher, oublier, visible: () => !!c?.visible };
