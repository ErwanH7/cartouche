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
/** Demande la fermeture, comme la croix de la fenêtre. */
const fermer = (cible) => { const h = principale(cible); return !!h && PostMessageW(h, 0x10, 0, 0); };
const F4 = 0x73, F17 = 0x80, F18 = 0x81, F19 = 0x82, F20 = 0x83, F21 = 0x84, F22 = 0x85, F23 = 0x86;
module.exports = { pid, principale, touche, fermer, F23, F4, F17, F18, F19, F20, F21, F22 };
