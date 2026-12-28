// Le fil qui place les fenêtres du jeu et donne le premier plan. Ces appels font rappeler Cartouche par Windows avant de finir :
// lancés depuis le fil principal, ils y relancent du code au milieu de l'appel, et le programme s'arrête net.
const { parentPort } = require("worker_threads");
const koffi = require("koffi");
const u = koffi.load("user32.dll");
const g = koffi.load("gdi32.dll");
const H = "intptr_t";

const SetWindowPos = u.func(
  `bool __stdcall SetWindowPos(${H} h, ${H} apres, int x, int y, int l, int ht, uint32_t f)`,
);

const SetWindowLongPtrW = u.func(`${H} __stdcall SetWindowLongPtrW(${H} h, int i, ${H} v)`);
const GetWindowLongPtrW = u.func(`${H} __stdcall GetWindowLongPtrW(${H} h, int i)`);
const SetWindowRgn = u.func(`int __stdcall SetWindowRgn(${H} h, void* r, bool redessine)`);
const IsWindow = u.func(`bool __stdcall IsWindow(${H} h)`);
const CreateRectRgn = g.func("void* __stdcall CreateRectRgn(int x, int y, int d, int b)");
const CombineRgn = g.func("int __stdcall CombineRgn(void* r, void* a, void* b, int mode)");
const DeleteObject = g.func("bool __stdcall DeleteObject(void* o)");
const RECT = koffi.struct("RECT_CADRE", { x: "int", y: "int", d: "int", b: "int" });
const GetWindowRect = u.func(`bool __stdcall GetWindowRect(${H} h, _Out_ RECT_CADRE* r)`);
const GetForegroundWindow = u.func(`${H} __stdcall GetForegroundWindow()`);

const GetWindowThreadProcessId = u.func(
  `uint32_t __stdcall GetWindowThreadProcessId(${H} h, _Out_ uint32_t* pid)`,
);

const SetForegroundWindow = u.func(`bool __stdcall SetForegroundWindow(${H} h)`);
const AttachThreadInput = u.func("bool __stdcall AttachThreadInput(uint32_t a, uint32_t b, bool oui)");
const GetCurrentThreadId = koffi.load("kernel32.dll").func("uint32_t __stdcall GetCurrentThreadId()");
const STYLE = -16;
const PARENT = -8;
const BORDURES = 0x00cf0000;
const POPUP = 0x80000000;
const POSE = 0x4000 | 0x20 | 0x10 | 0x4;
const OTER = 4;
const dernier = new Map(); // fenêtre → dernière région posée

/** « r » : { l, h, trou } en pixels, ou null pour tout cacher. La région donnée à Windows lui appartient ensuite : on ne la libère pas. */
function region(r) {
  if (!r) return CreateRectRgn(0, 0, 0, 0);
  const x = CreateRectRgn(0, 0, r.l, r.h);
  if (r.trou) {
    const t = CreateRectRgn(...r.trou);
    CombineRgn(x, x, t, OTER);
    DeleteObject(t);
  }
  return x;
}

const actions = {
  /** Ne fait rien pour une fenêtre déjà bien placée. */
  poser({ parent, jeux, forcer }) {
    for (const { h, cible, decoupe } of jeux) {
      if (!IsWindow(h)) continue;
      let force = forcer;
      if (cible) {
        const r = {};
        GetWindowRect(h, r);
        const bouge = r.x !== cible.x || r.y !== cible.y || r.d - r.x !== cible.l || r.b - r.y !== cible.h;
        const style = Number(BigInt.asUintN(32, BigInt(GetWindowLongPtrW(h, STYLE))));
        if (style & BORDURES) {
          SetWindowLongPtrW(h, STYLE, ((style & ~BORDURES) | POPUP) >>> 0);
          force = true;
        }
        if (Number(GetWindowLongPtrW(h, PARENT)) !== parent) SetWindowLongPtrW(h, PARENT, parent);
        if (bouge || force) SetWindowPos(h, 0, cible.x, cible.y, cible.l, cible.h, POSE);
      }
      const cle = JSON.stringify(decoupe);
      if (force || cle !== dernier.get(h)) {
        SetWindowRgn(h, region(decoupe), true);
        dernier.set(h, cle);
      }
    }
  },
  voiler({ h }) {
    SetWindowRgn(h, region(null), true);
    dernier.delete(h);
  },
  detacher({ jeux }) {
    for (const h of jeux) if (IsWindow(h)) SetWindowLongPtrW(h, PARENT, 0);
    dernier.clear();
  },
  /** Windows refuse le premier plan à un programme qui n'y est pas, sauf s'il partage l'entrée de celui qui y est. */
  viser({ h }) {
    SetForegroundWindow(h);
    const devant = GetForegroundWindow();
    if (devant === h || !devant) return;
    const fil = GetWindowThreadProcessId(devant, [0]);
    const moi = GetCurrentThreadId();
    if (!fil || fil === moi) return;
    AttachThreadInput(moi, fil, true);
    try {
      SetForegroundWindow(h);
    } finally {
      AttachThreadInput(moi, fil, false);
    }
  },
};

parentPort.on("message", ({ n, quoi, ...x }) => {
  try {
    actions[quoi](x);
  } catch (e) {
    console.error("Fenêtres :", e.message);
  }
  parentPort.postMessage(n);
});
