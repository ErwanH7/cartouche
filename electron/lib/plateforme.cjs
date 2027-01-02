// Ce qui change d'un système à l'autre. Les appels à Linux sont rangés dans linux/ : même nom de fichier
// et mêmes fonctions que la version Windows.
const LINUX = process.platform === "linux";

module.exports = { LINUX, EXE: LINUX ? "" : ".exe" };
