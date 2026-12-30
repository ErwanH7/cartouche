import { agir } from "../pont";
import { t } from "../../electron/lib/langue.cjs";

export type Attaque = { id: number; nom: string; type: string; pp: number; ppMax: number };

/** Les listes de six nombres suivent l'ordre PV, attaque, défense, spéciales, vitesse. */
export type Pokemon = {
  generation: number;
  espece: number;
  nom: string;
  surnom: string | null;
  niveau: number;
  sexe: string | null;
  shiny: boolean;
  /** Le nombre qui décide s'il est shiny : il l'est sous le seuil du jeu. */
  eclat: number;
  oeuf: boolean;
  types: string[];
  talent: string;
  nature: string;
  effetNature: { haut: number; bas: number } | null;
  objet: string | null;
  ball: string;
  attaques: Attaque[];
  base: number[];
  individuelles: number[];
  effort: number[];
  stats: number[];
  dresseur: string;
  numeroDresseur: number;
  origine: string;
  lieu: string;
  niveauRencontre: number;
  date: string | null;
  image: { jeu: string | null; nom: string };
  /** Le jeu modifié d'où il vient, ou null : il ne va que là. */
  monde: string | null;
  /** Dans une partie : il est déjà dans la banque, tel quel. */
  garde?: boolean;
  /** Dans la banque : la partie d'où il vient. */
  venu?: { jeu: string | null; run: string | null; date: number };
};

export type Boite = { nom: string; places: (Pokemon | null)[] };

export type Partie = {
  run: string;
  jeu: string;
  monde: string | null;
  nom: string;
  dresseur: string;
  generation: number;
  seuilShiny: number;
  /** Pourquoi elle ne peut pas recevoir de Pokémon, ou null. */
  refus: string | null;
  reprise: boolean;
  equipe: Pokemon[];
  boites: Boite[];
};

export type Banque = { boites: Boite[]; parties: Partie[] };

export type Place = { boite: number; place: number };

export type Notice = { categorie: string; texte: string; jeu: string };

export const compte = (places: (Pokemon | null)[]) => places.filter(Boolean).length;

export const nomBoite = (boite: Boite, numero: number) => boite.nom || t`Boîte ${numero + 1}`;

export const ouvrir = (): Promise<Banque | undefined> => agir("ouvrirBanque");

/** « boite » null : l'équipe. « place » null : toute la boîte. */
export const copier = (
  run: string,
  boite: number | null,
  place: number | null,
): Promise<{ copies: number; vue: Banque } | undefined> => agir("copierBanque", run, boite, place);

/** « place » null : toute la boîte. */
export const envoyer = (
  run: string,
  boite: number,
  place: number | null,
): Promise<{ texte: string; vue: Banque } | undefined> => agir("envoyerPokemon", run, boite, place);

/** « true » si le joueur ferme la fenêtre sans choisir. */
export const importer = (): Promise<{ copies: number; vue: Banque } | true | undefined> =>
  agir("importerPokemon");

export const exporter = (
  boite: number,
  place: number | null,
): Promise<{ exportes: number } | true | undefined> => agir("exporterPokemon", boite, place);

export const notice = (espece: number, jeu: string | null): Promise<Notice | true | undefined> =>
  agir("noticePokemon", espece, jeu);

export const deplacer = (de: Place, vers: Place): Promise<Banque | undefined> =>
  agir("deplacerBanque", de, vers);

export const relacher = (ou: Place): Promise<Banque | undefined> => agir("relacherBanque", ou);

export const nommer = (boite: number, nom: string): Promise<Banque | undefined> =>
  agir("nommerBoite", boite, nom);
