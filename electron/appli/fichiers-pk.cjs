// Les fichiers .pk3 à .pk7 : ceux que PKHeX et PKForge s'échangent.
const fs = require("fs");
const path = require("path");
const banque = require("../lib/banque.cjs");
const { langue, t } = require("../lib/langue.cjs");
const { Souci } = require("../lib/util.cjs");
const page = require("./banque.cjs");
const { demanderChemin, demanderChemins } = require("./dialogues.cjs");

const GENERATIONS = [3, 4, 5, 6, 7];

async function importer(fichiers) {
  const { imports } = await banque.interroger({
    langue: langue(),
    sauvegardes: [],
    pokemon: [],
    imports: fichiers.map((chemin, i) => ({ id: String(i), chemin })),
  });
  const lus = imports.filter(Boolean);
  if (!lus.length) throw new Souci("Aucun Pokémon lisible dans ces fichiers.");
  const copies = banque.ranger(
    lus.map(({ octets, generation }) => ({ octets, generation, date: Date.now(), propre: null })),
  );
  return { copies, vue: await page.relire() };
}

async function choisirPuisImporter() {
  const fichiers = await demanderChemins({
    title: t("Choisis des fichiers .pk"),
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "Pokémon", extensions: GENERATIONS.map((n) => `pk${n}`) }],
  });
  return fichiers.length ? importer(fichiers) : null;
}

const nomDeFichier = ({ espece, nom, surnom }) =>
  `${String(espece).padStart(3, "0")} - ${surnom ?? nom}`.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").trim();

/** Un fichier du même nom n'est jamais remplacé. */
function cheminLibre(dossier, nom, extension) {
  for (let numero = 1; ; numero++) {
    const chemin = path.join(dossier, `${nom}${numero > 1 ? ` (${numero})` : ""}.${extension}`);
    if (!fs.existsSync(chemin)) return chemin;
  }
}

/** « place » null : toute la boîte. */
function exporter(dossier, boite, place) {
  const places = page.vue().boites[boite]?.places ?? [];
  const octets = banque.boites()[boite]?.places ?? [];
  const choisies = place === null ? [...places.keys()] : [place];
  const presentes = choisies.filter((i) => places[i]);
  for (const i of presentes)
    fs.writeFileSync(
      cheminLibre(dossier, nomDeFichier(places[i]), `pk${octets[i].generation}`),
      Buffer.from(octets[i].octets, "base64"),
    );
  return presentes.length;
}

async function choisirPuisExporter(boite, place) {
  const dossier = await demanderChemin({
    title: t("Où ranger les fichiers .pk ?"),
    properties: ["openDirectory", "createDirectory"],
  });
  return dossier && { exportes: exporter(dossier, boite, place) };
}

module.exports = { importer, exporter, choisirPuisImporter, choisirPuisExporter };
