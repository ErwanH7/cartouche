// Fabrique release/Installer-Cartouche-<version>.exe à partir de release/win-unpacked.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const racine = path.join(__dirname, "..");
const appli = path.join(racine, "release", "win-unpacked");
const tmp = path.join(racine, "release", "tmp");
const { version } = require("../package.json");
const csc = path.join(process.env.WINDIR, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
if (!fs.existsSync(path.join(appli, "Cartouche.exe"))) throw new Error("Lance d'abord electron-builder.");
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });

fs.writeFileSync(
  path.join(tmp, "Infos.cs"),
  `static class Infos { public const string Version = "${version}.0", Affichee = "${version}"; }`,
);

const compiler = (sortie, plus = []) =>
  execFileSync(
    csc,
    [
      "/nologo",
      "/target:winexe",
      "/optimize",
      "/codepage:65001",
      `/win32icon:${path.join(racine, "build", "icon.ico")}`,
      `/win32manifest:${path.join(racine, "installateur", "manifeste.xml")}`,
      ...[
        "System.dll",
        "System.Core.dll",
        "System.Drawing.dll",
        "System.Windows.Forms.dll",
        "System.IO.Compression.dll",
        "System.IO.Compression.FileSystem.dll",
        "Microsoft.CSharp.dll",
      ].map((r) => "/reference:" + r),
      `/out:${sortie}`,
      ...plus,
      path.join(racine, "installateur", "Installateur.cs"),
      path.join(tmp, "Infos.cs"),
    ],
    { stdio: "inherit" },
  );

compiler(path.join(appli, "Retirer Cartouche.exe"), ["/define:DESINSTALLER"]);
const zip = path.join(tmp, "appli.zip");

// Le tar de Windows : celui de Git ne sait pas faire de zip.
execFileSync(
  path.join(process.env.WINDIR, "System32", "tar.exe"),
  ["-a", "-c", "-f", zip, "-C", appli, "."],
  { stdio: "inherit" },
);

const sortie = path.join(racine, "release", `Installer-Cartouche-${version}.exe`);
compiler(sortie, [`/resource:${zip},appli.zip`]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(sortie, Math.round(fs.statSync(sortie).size / 1048576) + " Mo");
