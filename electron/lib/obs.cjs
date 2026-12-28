// Affichage pour OBS : une petite page servie sur ce PC seulement, à ajouter comme « source navigateur ».
const http = require("http");
const fs = require("fs");
const path = require("path");
const PORT = 47823;
const ADRESSE = `http://127.0.0.1:${PORT}/`;
let serveur = null;
let panne = null;

function regler(actif, lire, surPanne) {
  if (!actif) {
    serveur?.close();
    serveur?.closeAllConnections();
    serveur = null;
    panne = null;
    return;
  }
  if (serveur) return;
  serveur = http.createServer((req, rep) => {
    // Une page web ouverte ailleurs ne doit pas pouvoir lire ces données.
    if (req.headers.host !== `127.0.0.1:${PORT}`) {
      rep.writeHead(403);
      return rep.end();
    }
    if (req.url === "/etat") {
      rep.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      return rep.end(JSON.stringify(lire()));
    }
    if (req.url !== "/") {
      rep.writeHead(404);
      return rep.end();
    }
    rep.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    rep.end(fs.readFileSync(path.join(__dirname, "..", "obs.html")));
  });
  serveur.on("error", () => {
    serveur = null;
    panne = "L'affichage OBS n'a pas pu démarrer : un autre programme utilise déjà son adresse.";
    surPanne(panne);
  });
  serveur.listen(PORT, "127.0.0.1");
}

module.exports = { ADRESSE, regler };
