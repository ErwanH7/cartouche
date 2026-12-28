// Nouvelle version :  npm run release -- minor "Ce qui change"   (ou patch, major, 1.4.0)
// Cartouche installé sur ce PC propose alors « Mettre à jour ». Une fois essayé :  npm run release -- envoyer
// met en ligne l'installateur sur GitHub, et l'appli de tout le monde le propose. Aucune ROM ni aucune partie n'est envoyée.
const { execFileSync, execSync } = require("child_process"), fs = require("fs"), path = require("path");
const R = path.join(__dirname, ".."), sortie = path.join(R, "release"), fiche = path.join(sortie, "version.json"), { DEPOT } = require("../electron/lib/maj.cjs");
// « \\n » dans le texte = nouvelle ligne : npm coupe les vraies.
const [genre, texte] = process.argv.slice(2), notes = texte?.replaceAll("\\n", "\n"), [a, b, c] = require("../package.json").version.split(".").map(Number);
if (genre === "envoyer") {
  const v = JSON.parse(fs.readFileSync(fiche, "utf8"));
  execFileSync("gh", ["release", "create", "v" + v.version, path.join(sortie, `Installer-Cartouche-${v.version}.exe`), "--repo", DEPOT, "--title", `Cartouche ${v.version}`, "--notes", v.notes], { stdio: "inherit" });
  process.exit(0);
}
const version = /^\d+\.\d+\.\d+$/.test(genre ?? "") ? genre : { major: `${a + 1}.0.0`, minor: `${a}.${b + 1}.0`, patch: `${a}.${b}.${c + 1}` }[genre];
if (!version || !notes) { console.error('Utilisation : npm run release -- patch|minor|major|1.2.3 "Ce qui change"  puis : npm run release -- envoyer'); process.exit(1); }
const run = (l) => { console.log("> " + l); execSync(l, { stdio: "inherit", cwd: R }); };
fs.rmSync(fiche, { force: true }); // rien n'est proposé pendant la fabrication
run(`npm version ${version} --allow-same-version --no-git-tag-version`);
run("npm run dist");
fs.writeFileSync(fiche, JSON.stringify({ version, notes, date: new Date().toISOString() }, null, 2));
console.log(`Cartouche ${version} est prêt : l'application installée proposera la mise à jour.`);
