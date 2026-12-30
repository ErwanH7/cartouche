// Fabrique release/Installer-Cartouche-Boundless-<version>.exe, depuis Windows ou depuis Linux (avec Wine).
// Une copie de travail reçoit les modules de Windows : ceux de ce PC ne bougent pas.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const racine = path.join(__dirname, "..");
const paquet = require("../package.json");
const lancer = (programme, args, cwd) =>
  execFileSync(programme, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });

if (!fs.existsSync(path.join(racine, "dist", "index.html"))) throw new Error("Lance d'abord vite build.");
if (!fs.existsSync(path.join(racine, "electron", "outil-banque.exe")))
  console.warn(
    "Sans electron/outil-banque.exe, la banque ne marchera pas : npm run build:banque (SDK .NET 10).",
  );
const copie = fs.mkdtempSync(path.join(os.tmpdir(), "cartouche-exe-"));
try {
  for (const x of [
    "build",
    "dist",
    "electron",
    "electron-builder.config.cjs",
    "LICENSE",
    "LICENCES-TIERCES.md",
    "package-lock.json",
  ])
    fs.cpSync(path.join(racine, x), path.join(copie, x), { recursive: true });
  const { devDependencies, scripts: _s, ...reste } = paquet;
  fs.writeFileSync(path.join(copie, "package.json"), JSON.stringify(reste, null, 2));
  // Koffi arrive déjà compilé pour Windows : son script voudrait l'essayer sur ce PC.
  lancer(
    "npm",
    ["install", "--omit=dev", "--ignore-scripts", "--os=win32", "--cpu=x64", "--no-audit", "--no-fund"],
    copie,
  );
  lancer(
    process.execPath,
    [
      path.join(racine, "node_modules", "electron-builder", "cli.js"),
      ...["--win", "nsis", "--x64", "--publish", "never", "--projectDir", copie],
      ...["--config", "electron-builder.config.cjs", "-c.npmRebuild=false"],
      `-c.electronVersion=${devDependencies.electron.replace(/^\D+/, "")}`,
      `-c.directories.output=${path.join(racine, "release")}`,
    ],
    copie,
  );
} finally {
  fs.rmSync(copie, { recursive: true, force: true });
}
