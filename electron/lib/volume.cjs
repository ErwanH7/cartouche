// Volume d'un programme dans le mélangeur de Windows : melonDS n'a pas de touche pour couper le son.
const { execFile } = require("child_process");
const koffi = require("koffi");
const ole = koffi.load("ole32.dll");
const CoInitializeEx = ole.func("int __stdcall CoInitializeEx(void* r, uint32_t m)");

const CoCreateInstance = ole.func(
  "int __stdcall CoCreateInstance(uint8_t* c, void* o, uint32_t ctx, uint8_t* i, _Out_ void** p)",
);

const CoTaskMemFree = ole.func("void __stdcall CoTaskMemFree(void* p)");

const guid = (s) => {
  const [a, b, c, d, e] = s.split("-");
  const r = Buffer.alloc(16);
  r.writeUInt32LE(parseInt(a, 16), 0);
  r.writeUInt16LE(parseInt(b, 16), 4);
  r.writeUInt16LE(parseInt(c, 16), 6);
  Buffer.from(d + e, "hex").copy(r, 8);
  return r;
};

const ENUM = guid("bcde0395-e52f-467c-8e3d-c4579291692e");
const I_ENUM = guid("a95664d2-9614-4f35-a746-de8db63617e6");
const I_GESTION = guid("77aa99a0-1bd6-484f-8bc7-2c654c9a9b6f");
const I_SESSION = guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d");
const I_VOLUME = guid("87ce5498-68d6-44e5-9215-6da47ef883d8");

const P = {
  un: koffi.proto("int __stdcall ComObjet(void* t, _Out_ void** r)"),
  demander: koffi.proto("int __stdcall ComDemander(void* t, uint8_t* i, _Out_ void** r)"),
  rendre: koffi.proto("uint32_t __stdcall ComRendre(void* t)"),
  sortie: koffi.proto("int __stdcall ComSortie(void* t, int sens, int role, _Out_ void** r)"),
  activer: koffi.proto(
    "int __stdcall ComActiver(void* t, uint8_t* i, uint32_t ctx, void* p, _Out_ void** r)",
  ),
  nombre: koffi.proto("int __stdcall ComNombre(void* t, _Out_ int* n)"),
  prendre: koffi.proto("int __stdcall ComPrendre(void* t, int i, _Out_ void** r)"),
  pid: koffi.proto("int __stdcall ComPid(void* t, _Out_ uint32_t* n)"),
  niveau: koffi.proto("int __stdcall ComNiveau(void* t, float v, void* c)"),
  muet: koffi.proto("int __stdcall ComMuet(void* t, bool v, void* c)"),
};

/** Appelle la fonction n° « i » d'un objet de Windows. */
function appeler(o, i, proto, ...args) {
  const table = koffi.decode(o, "void*");
  const f = koffi.decode(table, i * 8, "void*");
  return koffi.call(f, proto, o, ...args);
}

function sortie(o, i, proto, ...args) {
  const r = [null];
  const e = appeler(o, i, proto, ...args, r);
  if (e < 0 || r[0] === null) throw new Error("Son : " + (e >>> 0).toString(16));
  return r[0];
}

const rendre = (o) => appeler(o, 2, P.rendre);

/** « v » de 0 à 1. Rend vrai si le programme a bien une sortie de son à régler. */
function regler(pid, v, muet) {
  if (process.env.CARTOUCHE_MUET) muet = true; // pendant les essais, rien ne remet le son
  const pile = [];
  const garder = (o) => {
    pile.push(o);
    return o;
  };
  try {
    CoInitializeEx(null, 2);
    const r = [null];
    if (CoCreateInstance(ENUM, null, 23, I_ENUM, r) < 0) return false;
    const enumerateur = garder(r[0]);
    const liste = garder(
      sortie(
        garder(sortie(garder(sortie(enumerateur, 4, P.sortie, 0, 0)), 3, P.activer, I_GESTION, 23, null)),
        5,
        P.un,
      ),
    );
    const n = [0];
    appeler(liste, 3, P.nombre, n);
    let vu = false;
    for (let i = 0; i < n[0]; i++) {
      const s = garder(sortie(liste, 4, P.prendre, i));
      const p = [0];
      appeler(garder(sortie(s, 0, P.demander, I_SESSION)), 14, P.pid, p);
      if (p[0] !== pid) continue;
      const vol = garder(sortie(s, 0, P.demander, I_VOLUME));
      appeler(vol, 3, P.niveau, v, null);
      appeler(vol, 5, P.muet, muet, null);
      vu = true;
    }
    return vu;
  } catch (e) {
    console.error(e.message);
    return false;
  } finally {
    for (const o of pile.reverse())
      try {
        rendre(o);
      } catch {}
  }
}

/** Le nom de l'appareil qui joue le son de Windows, ou une chaîne vide. */
function nomSortie() {
  const pile = [];
  let id = "";
  try {
    CoInitializeEx(null, 2);
    const r = [null];
    if (CoCreateInstance(ENUM, null, 23, I_ENUM, r) < 0) return Promise.resolve("");
    pile.push(r[0]);
    pile.push(sortie(r[0], 4, P.sortie, 0, 0));
    const texte = sortie(pile[1], 5, P.un);
    id = koffi.decode(texte, "char16_t", 55).split(".").pop();
    CoTaskMemFree(texte);
  } catch (e) {
    console.error(e.message);
  } finally {
    pile.reverse().forEach(rendre);
  }
  if (!/^\{[0-9a-f-]{36}\}$/i.test(id)) return Promise.resolve("");
  const cle = `HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Render\\${id}\\Properties`;
  return new Promise((ok) =>
    execFile(
      "reg",
      ["query", cle, "/v", "{b3f8fa53-0004-438e-9003-51a46e139bfc},6"],
      { windowsHide: true },
      (e, out) => ok(e ? "" : (/REG_SZ\s+(.*\S)/.exec(out)?.[1] ?? "")),
    ),
  );
}

/** Branchée, une manette PlayStation devient souvent la sortie de son de Windows : le jeu paraît alors muet. */
const surManette = async () => /dualsense|dualshock|wireless controller/i.test(await nomSortie());

module.exports = { regler, nomSortie, surManette };
