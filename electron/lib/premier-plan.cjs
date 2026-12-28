// Accès aux fenêtres Windows.
// PID du programme dont la fenêtre est au premier plan.
const koffi = require("koffi");
const u = koffi.load("user32.dll");
const GetForegroundWindow = u.func("void* __stdcall GetForegroundWindow()");
const GetWindowThreadProcessId = u.func("uint32_t __stdcall GetWindowThreadProcessId(void* h, _Out_ uint32_t* pid)");
function pid() {
  const h = GetForegroundWindow();
  if (!h) return 0;
  const p = [0];
  GetWindowThreadProcessId(h, p);
  return p[0];
}

const Rappel = koffi.proto("bool __stdcall Rappel(void* h, intptr_t p)");
const EnumWindows = u.func("bool __stdcall EnumWindows(Rappel* f, intptr_t p)");
const IsWindowVisible = u.func("bool __stdcall IsWindowVisible(void* h)");
const PostMessageW = u.func("bool __stdcall PostMessageW(void* h, uint32_t m, uintptr_t w, intptr_t l)");
const MapVirtualKeyW = u.func("uint32_t __stdcall MapVirtualKeyW(uint32_t c, uint32_t t)");
const GetWindowRect = u.func("bool __stdcall GetWindowRect(void* h, _Out_ int32_t* r)");
const GetWindowTextW = u.func("int __stdcall GetWindowTextW(void* h, _Out_ uint8_t* b, int n)");
const titre = (h) => { const b = Buffer.alloc(512), n = GetWindowTextW(h, b, 256); return b.toString("utf16le", 0, n * 2); };
const GetWindowLongW = u.func("int32_t __stdcall GetWindowLongW(void* h, int i)");
/** Une fenêtre ordinaire a une barre de titre ; en plein écran, elle n'en a plus. */
const aBordure = (h) => (GetWindowLongW(h, -16) & 0x00c00000) !== 0;
/** Toutes les fenêtres visibles d'un programme, avec leur titre. */
function toutes(cible) {
  const l = [];
  EnumWindows((h) => { const p = [0]; GetWindowThreadProcessId(h, p); if (p[0] === cible && IsWindowVisible(h)) l.push({ h, titre: titre(h) }); return true; }, 0);
  return l;
}
/** La plus grande fenêtre visible d'un programme : celle du jeu. */
function principale(cible) {
  let mieux = null, aire = -1;
  EnumWindows((h) => { const p = [0]; GetWindowThreadProcessId(h, p); if (p[0] === cible && IsWindowVisible(h)) { const r = Buffer.alloc(16); GetWindowRect(h, r); const a = (r.readInt32LE(8) - r.readInt32LE(0)) * (r.readInt32LE(12) - r.readInt32LE(4)); if (a > aire) { aire = a; mieux = h; } } return true; }, 0);
  return mieux;
}
/** Envoie une touche à la fenêtre d'un programme précis, sans toucher au clavier. Azahar n'écoute ses raccourcis que s'il est au premier plan. */
function touche(cible, vk, fois = 1) {
  const h = principale(cible); if (!h) return false;
  const l = 1 | (MapVirtualKeyW(vk, 0) << 16);
  for (let i = 0; i < fois; i++) { PostMessageW(h, 0x100, vk, l); PostMessageW(h, 0x101, vk, l | 0xc0000000); }
  return true;
}
/** Touches dont le code Windows est partagé avec le pavé numérique : sans ce signe, le programme les prend pour celles du pavé. */
const ETENDUES = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2d, 0x2e]);
/** Appuie sur une touche d'une fenêtre, ou la relâche. */
function presser(h, vk, bas) { const l = 1 | (MapVirtualKeyW(vk, 0) << 16) | (ETENDUES.has(vk) ? 1 << 24 : 0); return PostMessageW(h, bas ? 0x100 : 0x101, vk, bas ? l : l | 0xc0000000); }
const keybd_event = u.func("void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t f, uintptr_t x)"), VkKeyScanW = u.func("int16_t __stdcall VkKeyScanW(uint16_t c)");
const SetForegroundWindow = u.func("bool __stdcall SetForegroundWindow(void* h)"), AttachThreadInput = u.func("bool __stdcall AttachThreadInput(uint32_t a, uint32_t b, bool oui)"), GetCurrentThreadId = koffi.load("kernel32.dll").func("uint32_t __stdcall GetCurrentThreadId()");
/** Met une fenêtre au premier plan. Windows le refuse à un programme qui n'y est pas, sauf s'il partage l'entrée de celui qui y est. */
function viser(h) {
  SetForegroundWindow(h); const p = [0]; GetWindowThreadProcessId(h, p); if (pid() === p[0]) return true;
  const devant = GetForegroundWindow(), fil = devant ? GetWindowThreadProcessId(devant, [0]) : 0, moi = GetCurrentThreadId(); if (!fil || fil === moi) return false;
  AttachThreadInput(moi, fil, true); try { SetForegroundWindow(h); } finally { AttachThreadInput(moi, fil, false); } return pid() === p[0];
}
/** Un vrai appui avec Maj, comme au clavier. Il va à la fenêtre au premier plan : rien ne part si ce n'est pas celle du jeu. */
function avecMaj(cible, vk) {
  if (pid() !== cible) return false; for (const [k, f] of [[0x10, 0], [vk, 0], [vk, 2], [0x10, 2]]) keybd_event(k, MapVirtualKeyW(k, 0), f, 0);
  return true;
}
const codeDe = (c) => { const v = VkKeyScanW(c); return v === -1 ? null : v & 0xff; };
/** Demande la fermeture, comme la croix de la fenêtre. */
const fermer = (cible) => { const h = principale(cible); return !!h && fermerFenetre(h); }, fermerFenetre = (h) => PostMessageW(h, 0x10, 0, 0);
const F4 = 0x73, F17 = 0x80, F18 = 0x81, F19 = 0x82, F20 = 0x83, F21 = 0x84, F22 = 0x85, F23 = 0x86, F7 = 0x76;
module.exports = { viser, aBordure, toutes, titre, presser, avecMaj, codeDe, fermerFenetre, F7, pid, principale, touche, fermer, F23, F4, F17, F18, F19, F20, F21, F22 };
