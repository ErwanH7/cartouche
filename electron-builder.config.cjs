const edition = require("./electron/lib/edition.json");
const fs = require("fs"),
  path = require("path");
module.exports = {
  appId: edition.identifiant,
  productName: edition.nom,
  directories: { output: "release" },
  files: [
    "dist/**",
    "electron/**",
    "package.json",
    "LICENSE",
    "LICENCES-TIERCES.md",
    "!**/node_modules/**/*.{map,ts,mts,cts,md}",
  ],
  // Ces fichiers sont ouverts directement : ils doivent rester hors de l'archive.
  asarUnpack: ["electron/outil-cartouche.jar", "electron/outil-banque.exe", "**/*.node"],
  electronLanguages: ["fr", "en-US"],
  win: { target: ["dir"], icon: "build/icon.ico" },
  // Installe sans droits d'administrateur. Les parties restent si l'appli est retirée.
  nsis: {
    oneClick: true,
    perMachine: false,
    deleteAppDataOnUninstall: false,
    artifactName: "Installer-Cartouche-Boundless-${version}.${ext}",
  },
  afterPack: async (c) => {
    for (const f of ["dxcompiler.dll", "dxil.dll"]) fs.rmSync(path.join(c.appOutDir, f), { force: true });
  },
};
