// Choix de la carte graphique du jeu : la vraie carte (Nvidia, AMD, Intel Arc) avant la puce du processeur. Sans Vulkan 1.1, le jeu passe en OpenGL.
const path = require("path");
const { execFile } = require("child_process");
const V11 = (1 << 22) | (1 << 12);
const ORDRE = { 2: 0, 1: 1, 3: 2 }; // VkPhysicalDeviceType : 2 = carte dédiée, 1 = intégrée, 3 = virtuelle

function choisir(cartes) {
  const l = cartes
    .map((c, i) => ({ ...c, i }))
    .filter((c) => c.version >= V11 && c.genre in ORDRE)
    .sort((a, b) => ORDRE[a.genre] - ORDRE[b.genre]);
  return l[0]
    ? { rendu: "vulkan", numero: l[0].i, nom: l[0].nom, dediee: l[0].genre === 2 }
    : { rendu: "opengl", numero: 0, nom: null, dediee: false };
}

let memo = null;

const detecter = () =>
  (memo ??= new Promise((ok) =>
    execFile(
      process.execPath,
      [path.join(__dirname, "sonde-vulkan.cjs")],
      { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, windowsHide: true, timeout: 10000 },
      (e, out) => {
        try {
          ok(choisir(JSON.parse(out)));
        } catch {
          ok(choisir([]));
        }
      },
    ),
  ));

module.exports = { detecter, choisir };
