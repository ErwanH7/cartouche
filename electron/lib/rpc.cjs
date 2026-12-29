// Client de l'interface de pilotage d'Azahar (UDP local, port 45987).
// Protocole : src/core/rpc/packet.h et dist/scripting/AzaharRPC.py, version 2127.1.1.
const dgram = require("dgram");
const crypto = require("crypto");
const PORT = 45987;
const VERSION = 2;
const TETE = 16;
const MORCEAU = 32 * 1024;

const TYPES = {
  ReadMemory: 1,
  WriteMemory: 2,
  ProcessList: 3,
  SetGetProcess: 4,
  TakeScreenshot: 5,
  ReadScreenshot: 6,
  GetPerfStats: 7,
  SaveState: 9,
  LoadState: 10,
};

function demander(type, premier, second, { delai = 1000, essais = 1, suite = Buffer.alloc(0) } = {}) {
  return new Promise((resoudre, non) => {
    const socket = dgram.createSocket("udp4");
    const id = crypto.randomBytes(4).readUInt32LE();
    const paquet = Buffer.concat([Buffer.alloc(TETE + 8), suite]);
    [VERSION, id, type, 8 + suite.length, premier, second].forEach((v, i) => paquet.writeUInt32LE(v, i * 4));
    let reste = essais;
    let minuterie;
    const fin = (conclure, valeur) => {
      clearTimeout(minuterie);
      socket.close();
      conclure(valeur);
    };
    const envoyer = () => {
      if (reste-- <= 0) return fin(non, new Error("Azahar ne répond pas"));
      socket.send(paquet, PORT, "127.0.0.1");
      minuterie = setTimeout(envoyer, delai);
    };
    socket.on("error", (e) => fin(non, e));
    socket.on("message", (message) => {
      if (
        message.length < TETE ||
        message.readUInt32LE(4) !== id ||
        message.readUInt32LE(8) !== type ||
        message.readUInt32LE(12) !== message.length - TETE
      )
        return;
      fin(resoudre, message.subarray(TETE));
    });
    envoyer();
  });
}

async function mesures() {
  try {
    const reponse = await demander(TYPES.GetPerfStats, 0, 0, { delai: 700 });
    return reponse.length >= 0x54
      ? {
          fpsSysteme: reponse.readDoubleLE(0),
          fpsJeu: reponse.readDoubleLE(8),
          vitesse: reponse.readDoubleLE(64),
        }
      : null;
  } catch {
    return null;
  }
}

// Pas de renvoi pour ces demandes : un doublon referait l'action.
const accepte = (d) => d.length >= 4 && d.readUInt32LE(0) === 1;
const sauverEtat = async (n) => accepte(await demander(TYPES.SaveState, n, 0, { delai: 20000 }));
const chargerEtat = async (n) => accepte(await demander(TYPES.LoadState, n, 0, { delai: 20000 }));

async function capture(echelle = 0) {
  const reponse = await demander(TYPES.TakeScreenshot, echelle, 0, { delai: 15000 });
  if (reponse.length < 16 || reponse.readUInt32LE(0) !== 0) throw new Error("Capture refusée");
  const taille = reponse.readUInt32LE(12);
  const blocs = [];
  for (let recus = 0; recus < taille;) {
    const morceau = await demander(TYPES.ReadScreenshot, recus, Math.min(MORCEAU, taille - recus), {
      essais: 4,
    });
    if (!morceau.length) throw new Error("Capture incomplète");
    blocs.push(morceau);
    recus += morceau.length;
  }
  return Buffer.concat(blocs);
}

/** Programme à lire : il faut le désigner une fois par lancement. */
async function choisirProcessus(titre) {
  const reponse = await demander(TYPES.ProcessList, 0, 64, { essais: 3 });
  const nombre = reponse.readUInt32LE(0);
  const voulu = BigInt("0x" + titre);
  for (let i = 0; i < nombre; i++)
    if (reponse.readBigUInt64LE(4 + i * 20 + 4) === voulu) {
      await demander(TYPES.SetGetProcess, 1, reponse.readUInt32LE(4 + i * 20), { essais: 3 });
      return true;
    }
  return false;
}

/** Lit la mémoire du jeu. Une lecture se répète sans risque, d'où les nouveaux essais. */
async function lireMemoire(adresse, taille) {
  const blocs = [];
  for (let recus = 0; recus < taille;) {
    const morceau = await demander(TYPES.ReadMemory, adresse + recus, Math.min(MORCEAU, taille - recus), {
      delai: 400,
      essais: 3,
    });
    if (!morceau.length) throw new Error("Mémoire illisible");
    blocs.push(morceau);
    recus += morceau.length;
  }
  return Buffer.concat(blocs);
}

const ecrireMemoire = (adresse, donnees) =>
  demander(TYPES.WriteMemory, adresse, donnees.length, { suite: donnees });

module.exports = { choisirProcessus, lireMemoire, ecrireMemoire, mesures, sauverEtat, chargerEtat, capture };
