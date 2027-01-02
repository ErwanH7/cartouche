const fs = require("fs"),
  path = require("path");
const LINUX = process.argv.includes("--linux");
module.exports = {
  appId: "fr.ismalav.cartouche",
  productName: "Cartouche",
  directories: { output: "release" },
  files: [
    "dist/**",
    "electron/**",
    // L'outil de la banque de l'autre système, s'il a été fabriqué aussi.
    LINUX ? "!electron/outil-banque.exe" : "!electron/outil-banque",
    "package.json",
    "LICENSE",
    "LICENCES-TIERCES.md",
    "!**/node_modules/**/*.{map,ts,mts,cts,md}",
  ],
  // Ces fichiers sont ouverts directement : ils doivent rester hors de l'archive.
  asarUnpack: [
    "electron/outil-cartouche.jar",
    "electron/outil-banque*",
    "electron/SDL3.dll",
    "**/*.node",
  ],
  electronLanguages: ["fr", "en-US"],
  win: { target: ["dir"], icon: "build/icon.ico" },
  // Cette version se lance sans rien installer, et sans bac à sable là où le système le refuse.
  toolsets: { appimage: "1.0.3" },
  linux: {
    target: ["AppImage"],
    icon: "build/icon.png",
    category: "Game",
    desktop: { entry: { StartupWMClass: "cartouche" } },
  },
  appImage: { artifactName: "Cartouche-${version}.AppImage" },
  afterPack: async (c) => {
    for (const f of ["dxcompiler.dll", "dxil.dll"]) fs.rmSync(path.join(c.appOutDir, f), { force: true });
  },
};
