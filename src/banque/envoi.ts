import { t } from "../../electron/lib/langue.cjs";
import type { Partie, Pokemon } from "./modele";

/** Pourquoi cette partie ne peut pas les recevoir, ou null. */
export function refusDe(partie: Partie, envoyes: Pokemon[]) {
  if (partie.refus) return partie.refus;
  if (envoyes.every((pokemon) => pokemon.dans?.run === partie.run)) return t("Il y est déjà.");
  if (envoyes.every((pokemon) => pokemon.monde !== partie.monde))
    return t("Un Pokémon d'un jeu modifié ne va que dans ce même jeu, qui ne reçoit que les siens.");
  if (envoyes.every((pokemon) => pokemon.generation > partie.generation))
    return t("Ce jeu est trop ancien pour lui.");
  return null;
}

/** Ce que le joueur doit savoir avant d'envoyer. */
export function avertissements(partie: Partie, envoyes: Pokemon[]) {
  // Le taux de shiny d'une run peut rendre shiny un Pokémon qui ne l'est pas ailleurs.
  const perdSonEclat = envoyes.some((pokemon) => pokemon.shiny && pokemon.eclat >= partie.seuilShiny);
  return [
    partie.reprise && t("« Continuer » repartira de ta dernière sauvegarde faite dans le jeu."),
    perdSonEclat && t("Il ne sera pas shiny dans ce jeu."),
  ].filter((texte) => typeof texte === "string");
}
