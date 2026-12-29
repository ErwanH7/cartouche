// Essai réel : installe les outils, écrit des réglages FVX, puis lance et pilote Azahar avec un
// programme libre (.3dsx).
// Usage : CARTOUCHE_DATA_DIR=<dossier d'essai> node scripts/essai-azahar.cjs <programme.3dsx> <titre>
const fs = require("fs");
const path = require("path");
if (!process.env.CARTOUCHE_DATA_DIR) throw new Error("CARTOUCHE_DATA_DIR est obligatoire pour les essais.");
const { base } = require("../electron/lib/chemins.cjs");
const outils = require("../electron/lib/outils.cjs");
const session = require("../electron/lib/session.cjs");
const runs = require("../electron/lib/runs.cjs");
const rpc = require("../electron/lib/rpc.cjs");
const { attendre } = require("../electron/lib/util.cjs");

const attente = async (condition, s) => {
  for (let i = 0; i < s * 5; i++) {
    if (await condition()) return true;
    await attendre(200);
  }
  return false;
};

(async () => {
  let dernier = "";
  await outils.installer((t) => {
    if (t.texte !== dernier) console.log("-", (dernier = t.texte));
  }, "3ds");
  console.log("outils prêts :", outils.prets("3ds"));
  const [rom, titre] = process.argv.slice(2);
  const id = "essai-" + Date.now().toString(36);
  let run = runs.enregistrer({
    id,
    jeu: "essai",
    titre,
    nom: "Essai",
    mod: "origine",
    temps: 0,
    creee: Date.now(),
  });
  session.ev.on("souci", (t) => console.log("SOUCI", t));
  let fini;
  const fin = new Promise((r) => (fini = r));
  session.ev.on("fin", (e) => {
    console.log("fin :", e || "normale");
    fini();
  });
  await session.lancer(run, rom);
  console.log("prêt :", await attente(() => session.courante()?.pret, 40), await rpc.mesures());
  await attendre(4000);
  console.log("états sur disque avant :", fs.readdirSync(path.join(runs.dossierUser(id), "states")));
  try {
    await session.sauver(1);
    console.log("sauvé");
  } catch (erreur) {
    console.log("sauver :", erreur.message, fs.readdirSync(path.join(runs.dossierUser(id), "states")));
  }
  try {
    await session.charger(1);
    await attendre(2500);
    console.log("chargé, mesures :", await rpc.mesures());
  } catch (e) {
    console.log("charger :", e.message);
  }
  try {
    console.log("capture :", await session.capturer(path.join(base, "captures")));
  } catch (e) {
    console.log(e.message);
  }
  await session.quitter();
  await fin;
  run = runs.obtenir(id);
  console.log("temps", run.temps, "reprise", run.reprise, runs.emplacements(run));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
