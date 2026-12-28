// Pose la fenêtre d'Azahar dans celle de Cartouche : sans bordure, à sa taille, et attachée à elle.
// Un trou au-dessus du petit écran du jeu laisse voir la page, où se trouve la fiche du Pokémon.
const koffi = require("koffi"), { screen } = require("electron"), fenetres = require("./premier-plan.cjs"), { plan } = require("./plan.cjs");
const u = koffi.load("user32.dll"), g = koffi.load("gdi32.dll");
const SetWindowPos = u.func("bool __stdcall SetWindowPos(void* h, intptr_t apres, int x, int y, int l, int ht, uint32_t f)");
const SetWindowLongPtrW = u.func("intptr_t __stdcall SetWindowLongPtrW(void* h, int i, intptr_t v)"), GetWindowLongPtrW = u.func("intptr_t __stdcall GetWindowLongPtrW(void* h, int i)");
const SetWindowRgn = u.func("int __stdcall SetWindowRgn(void* h, void* r, bool redessine)"), SetForegroundWindow = u.func("bool __stdcall SetForegroundWindow(void* h)");
const CreateRectRgn = g.func("void* __stdcall CreateRectRgn(int x, int y, int d, int b)"), CombineRgn = g.func("int __stdcall CombineRgn(void* r, void* a, void* b, int mode)"), DeleteObject = g.func("bool __stdcall DeleteObject(void* o)");
const RECT = koffi.struct("RECT_CADRE", { x: "int", y: "int", d: "int", b: "int" }), GetWindowRect = u.func("bool __stdcall GetWindowRect(void* h, _Out_ RECT_CADRE* r)");
const STYLE = -16, PARENT = -8, BORDURES = 0x00cf0000, POPUP = 0x80000000, POSE = 0x4000 | 0x20 | 0x10 | 0x4, OTER = 4;

let c = null; // { h, fen, voir, dernier }
const actif = () => !!c;
function region(p, visible, k) {
  if (!visible) return CreateRectRgn(0, 0, 0, 0);
  const r = CreateRectRgn(0, 0, Math.round(p.jeu.l * k), Math.round(p.jeu.h * k));
  if (p.trou) { const t = CreateRectRgn(...[p.fiche.x, p.fiche.y, p.fiche.x + p.fiche.l, p.fiche.y + p.fiche.h].map((v) => Math.round(v * k))); CombineRgn(r, r, t, OTER); DeleteObject(t); }
  return r;
}
/** Remet la fenêtre du jeu à sa place si quelque chose a changé. Appelé souvent : ne fait rien quand tout est bon. */
function poser(force) {
  if (!c || c.fen.isDestroyed() || c.fen.isMinimized()) return;
  const b = c.fen.getContentBounds(), ph = screen.dipToScreenRect(c.fen, b), k = ph.width / b.width, { disposition, fiche } = c.voir(), p = plan(b.width, b.height, disposition, fiche);
  const cible = { x: ph.x + Math.round(p.jeu.x * k), y: ph.y + Math.round(p.jeu.y * k), l: Math.round(p.jeu.l * k), h: Math.round(p.jeu.h * k) }, cle = JSON.stringify([cible, p.fiche, c.visible]), r = {};
  GetWindowRect(c.h, r);
  const bouge = r.x !== cible.x || r.y !== cible.y || r.d - r.x !== cible.l || r.b - r.y !== cible.h;
  const style = Number(BigInt.asUintN(32, BigInt(GetWindowLongPtrW(c.h, STYLE))));
  if (style & BORDURES) { SetWindowLongPtrW(c.h, STYLE, ((style & ~BORDURES) | POPUP) >>> 0); force = true; }
  if (GetWindowLongPtrW(c.h, PARENT) != c.parent) SetWindowLongPtrW(c.h, PARENT, c.parent);
  if (bouge || force) SetWindowPos(c.h, 0, cible.x, cible.y, cible.l, cible.h, POSE);
  // La région donnée à Windows lui appartient ensuite : on ne la libère pas.
  if (force || cle !== c.dernier) { SetWindowRgn(c.h, region(p, c.visible, k), true); c.dernier = cle; }
}
/** « voir » rend la disposition et si la fiche est affichée. La fenêtre reste invisible jusqu'à montrer(). */
function attacher(pid, fen, voir) {
  const h = fenetres.principale(pid); if (!h) return false;
  c = { h, fen, voir, visible: false, dernier: "", parent: Number(fen.getNativeWindowHandle().readBigInt64LE()) };
  SetWindowRgn(h, CreateRectRgn(0, 0, 0, 0), true);
  poser(true); return true;
}
function montrer() { if (!c) return; c.visible = true; poser(true); SetForegroundWindow(c.h); }
function cacher() { if (!c) return; c.visible = false; poser(true); }
const viser = () => { if (c) SetForegroundWindow(c.h); };
/** À faire avant de fermer Azahar : Windows détruit une fenêtre attachée en même temps que son parent. */
function detacher() { if (!c) return; SetWindowLongPtrW(c.h, PARENT, 0); c = null; }
const oublier = () => { c = null; };
module.exports = { actif, attacher, poser, montrer, cacher, viser, detacher, oublier, visible: () => !!c?.visible };
