// Compile l'outil qui lit les sauvegardes (dossier banque) vers electron/outil-banque.exe, ou
// electron/outil-banque sous Linux.
// Il faut le SDK .NET 10, rangé dans .dotnet ou installé sur le PC. Usage : node scripts/banque.cjs
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const { EXE, LINUX } = require("../electron/lib/plateforme.cjs");

const racine = path.join(__dirname, "..");
const local = path.join(racine, ".dotnet", `dotnet${EXE}`);
const sortie = path.join(racine, "banque", "sortie");
const nom = `outil-banque${EXE}`;

execFileSync(
  fs.existsSync(local) ? local : "dotnet",
  [
    ...["publish", path.join(racine, "banque"), "-c", "Release", "-o", sortie, "--nologo", "-v", "quiet"],
    ...["-r", LINUX ? "linux-x64" : "win-x64"],
  ],
  { stdio: "inherit", env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1" } },
);
fs.copyFileSync(path.join(sortie, nom), path.join(racine, "electron", nom));
console.log("Outil de la banque prêt.");
