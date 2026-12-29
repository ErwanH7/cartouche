// Le fil qui place les fenêtres du jeu et donne le premier plan. Ces appels font rappeler Cartouche par
// Windows avant de finir :
// lancés depuis le fil principal, ils y relancent du code au milieu de l'appel, et le programme s'arrête
// net.
const { parentPort } = require("worker_threads");
const koffi = require("koffi");
const user32 = koffi.load("user32.dll");
const gdi32 = koffi.load("gdi32.dll");
const HANDLE = "intptr_t";

const SetWindowPos = user32.func(
  `bool __stdcall SetWindowPos(${HANDLE} h, ${HANDLE} apres, int x, int y, int l, int ht, uint32_t f)`,
);

const SetWindowLongPtrW = user32.func(
  `${HANDLE} __stdcall SetWindowLongPtrW(${HANDLE} h, int i, ${HANDLE} v)`,
);
const GetWindowLongPtrW = user32.func(`${HANDLE} __stdcall GetWindowLongPtrW(${HANDLE} h, int i)`);
const SetWindowRgn = user32.func(`int __stdcall SetWindowRgn(${HANDLE} h, void* r, bool redessine)`);
const IsWindow = user32.func(`bool __stdcall IsWindow(${HANDLE} h)`);
const CreateRectRgn = gdi32.func("void* __stdcall CreateRectRgn(int x, int y, int d, int b)");
const CombineRgn = gdi32.func("int __stdcall CombineRgn(void* r, void* a, void* b, int mode)");
const DeleteObject = gdi32.func("bool __stdcall DeleteObject(void* o)");
koffi.struct("RECT_CADRE", { x: "int", y: "int", d: "int", b: "int" });
const GetWindowRect = user32.func(`bool __stdcall GetWindowRect(${HANDLE} h, _Out_ RECT_CADRE* r)`);
const GetForegroundWindow = user32.func(`${HANDLE} __stdcall GetForegroundWindow()`);

const GetWindowThreadProcessId = user32.func(
  `uint32_t __stdcall GetWindowThreadProcessId(${HANDLE} h, _Out_ uint32_t* pid)`,
);

const SetForegroundWindow = user32.func(`bool __stdcall SetForegroundWindow(${HANDLE} h)`);
const AttachThreadInput = user32.func("bool __stdcall AttachThreadInput(uint32_t a, uint32_t b, bool oui)");
const GetCurrentThreadId = koffi.load("kernel32.dll").func("uint32_t __stdcall GetCurrentThreadId()");
const STYLE = -16;
const PARENT = -8;
const BORDURES = 0x00cf0000;
const POPUP = 0x80000000;
const POSE = 0x4000 | 0x20 | 0x10 | 0x4;
const OTER = 4;
const dernier = new Map(); // fenêtre → dernière région posée

/**
 * « zone » : { l, h, trou } en pixels, ou null pour tout cacher. La région donnée à Windows lui
 * appartient ensuite : on ne la libère pas.
 */
function region(zone) {
  if (!zone) return CreateRectRgn(0, 0, 0, 0);
  const x = CreateRectRgn(0, 0, zone.l, zone.h);
  if (zone.trou) {
    const t = CreateRectRgn(...zone.trou);
    CombineRgn(x, x, t, OTER);
    DeleteObject(t);
  }
  return x;
}

const actions = {
  poser({ parent, jeux, forcer }) {
    for (const { h: fenetre, cible, decoupe } of jeux) {
      if (!IsWindow(fenetre)) continue;
      let force = forcer;
      if (cible) {
        const resultat = {};
        GetWindowRect(fenetre, resultat);
        const bouge =
          resultat.x !== cible.x ||
          resultat.y !== cible.y ||
          resultat.d - resultat.x !== cible.l ||
          resultat.b - resultat.y !== cible.h;
        const style = Number(BigInt.asUintN(32, BigInt(GetWindowLongPtrW(fenetre, STYLE))));
        if (style & BORDURES) {
          SetWindowLongPtrW(fenetre, STYLE, ((style & ~BORDURES) | POPUP) >>> 0);
          force = true;
        }
        if (Number(GetWindowLongPtrW(fenetre, PARENT)) !== parent) SetWindowLongPtrW(fenetre, PARENT, parent);
        if (bouge || force) SetWindowPos(fenetre, 0, cible.x, cible.y, cible.l, cible.h, POSE);
      }
      const cle = JSON.stringify(decoupe);
      if (force || cle !== dernier.get(fenetre)) {
        SetWindowRgn(fenetre, region(decoupe), true);
        dernier.set(fenetre, cle);
      }
    }
  },
  voiler({ h: fenetre }) {
    SetWindowRgn(fenetre, region(null), true);
    dernier.delete(fenetre);
  },
  detacher({ jeux }) {
    for (const h of jeux) if (IsWindow(h)) SetWindowLongPtrW(h, PARENT, 0);
    dernier.clear();
  },
  /**
   * Windows refuse le premier plan à un programme qui n'y est pas, sauf s'il partage l'entrée de celui
   * qui y est.
   */
  viser({ h: fenetre }) {
    SetForegroundWindow(fenetre);
    const devant = GetForegroundWindow();
    if (devant === fenetre || !devant) return;
    const fil = GetWindowThreadProcessId(devant, [0]);
    const moi = GetCurrentThreadId();
    if (!fil || fil === moi) return;
    AttachThreadInput(moi, fil, true);
    try {
      SetForegroundWindow(fenetre);
    } finally {
      AttachThreadInput(moi, fil, false);
    }
  },
};

parentPort.on("message", ({ n: numero, quoi, ...x }) => {
  try {
    actions[quoi](x);
  } catch (e) {
    console.error("Fenêtres :", e.message);
  }
  parentPort.postMessage(numero);
});
