// Regarde un programme lancé par Cartouche : mémoire (lecture seule) et image de sa fenêtre. melonDS n'a pas d'interface de pilotage, contrairement à Azahar.
const koffi = require("koffi");
const k = koffi.load("kernel32.dll");
const u = koffi.load("user32.dll");
const g = koffi.load("gdi32.dll");
const OpenProcess = k.func("void* __stdcall OpenProcess(uint32_t droits, bool h, uint32_t pid)");
const CloseHandle = k.func("bool __stdcall CloseHandle(void* h)");

const ReadProcessMemory = k.func(
  "bool __stdcall ReadProcessMemory(void* p, uintptr_t a, _Out_ uint8_t* b, uintptr_t n, _Out_ uintptr_t* lu)",
);

const INFO = koffi.struct("INFO_MEMOIRE", {
  base: "uintptr_t",
  alloc: "uintptr_t",
  protAlloc: "uint32_t",
  part: "uint32_t",
  taille: "uintptr_t",
  etat: "uint32_t",
  prot: "uint32_t",
  genre: "uint32_t",
  _: "uint32_t",
});

const VirtualQueryEx = k.func(
  "uintptr_t __stdcall VirtualQueryEx(void* p, uintptr_t a, _Out_ INFO_MEMOIRE* i, uintptr_t n)",
);

const PrintWindow = u.func("bool __stdcall PrintWindow(void* h, void* dc, uint32_t f)");
const GetClientRect = u.func("bool __stdcall GetClientRect(void* h, _Out_ int32_t* r)");
const GetDC = u.func("void* __stdcall GetDC(void* h)");
const ReleaseDC = u.func("int __stdcall ReleaseDC(void* h, void* dc)");
const CreateCompatibleDC = g.func("void* __stdcall CreateCompatibleDC(void* dc)");
const CreateCompatibleBitmap = g.func("void* __stdcall CreateCompatibleBitmap(void* dc, int l, int h)");
const SelectObject = g.func("void* __stdcall SelectObject(void* dc, void* o)");
const DeleteObject = g.func("bool __stdcall DeleteObject(void* o)");
const DeleteDC = g.func("bool __stdcall DeleteDC(void* dc)");

const GetDIBits = g.func(
  "int __stdcall GetDIBits(void* dc, void* bmp, uint32_t debut, uint32_t n, _Out_ uint8_t* b, _Inout_ uint8_t* info, uint32_t mode)",
);

const LIRE = 0x10 | 0x400;
const PRISE = 0x1000;
const LISIBLE = 0x04;

function ouvrir(pid) {
  const p = OpenProcess(LIRE, false, pid);
  if (!p) throw new Error("Programme illisible");
  return p;
}

function lire(p, adresse, taille) {
  const b = Buffer.alloc(taille);
  return ReadProcessMemory(p, adresse, b, taille, [0]) ? b : null;
}

/** Zones de mémoire accessibles d'au moins « mini » octets. */
function* zones(p, mini) {
  const i = {};
  let a = 0;
  while (VirtualQueryEx(p, a, i, koffi.sizeof(INFO))) {
    const base = Number(i.base);
    const t = Number(i.taille);
    if (i.etat === PRISE && i.prot === LISIBLE && t >= mini) yield { base, taille: t };
    const suite = base + t;
    if (suite <= a) return;
    a = suite;
  }
}

/** Image d'une fenêtre, même en partie recouverte : { l, h, px } en BVRA. */
function photographier(h) {
  const r = [0, 0, 0, 0];
  if (!h || !GetClientRect(h, r)) return null;
  const [, , l, ht] = r;
  if (!l || !ht) return null;
  const ecran = GetDC(h);
  const dc = CreateCompatibleDC(ecran);
  const bmp = CreateCompatibleBitmap(ecran, l, ht);
  const avant = SelectObject(dc, bmp);
  try {
    if (!PrintWindow(h, dc, 3)) return null; // surface client, composition de Windows comprise
    SelectObject(dc, avant);
    const info = Buffer.alloc(44);
    const px = Buffer.alloc(l * ht * 4);
    info.writeUInt32LE(40, 0);
    info.writeInt32LE(l, 4);
    info.writeInt32LE(-ht, 8);
    info.writeUInt16LE(1, 12);
    info.writeUInt16LE(32, 14);
    if (!GetDIBits(dc, bmp, 0, ht, px, info, 0)) return null;
    for (let i = 3; i < px.length; i += 4) px[i] = 255;
    return { l, h: ht, px };
  } finally {
    DeleteObject(bmp);
    DeleteDC(dc);
    ReleaseDC(h, ecran);
  }
}

module.exports = { ouvrir, fermer: CloseHandle, lire, zones, photographier };
