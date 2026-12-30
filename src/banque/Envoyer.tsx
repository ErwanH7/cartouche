// Envoyer un Pokémon, ou toute sa boîte, dans la sauvegarde d'un jeu.
import { useState } from "react";
import { t } from "../../electron/lib/langue.cjs";
import { Fenetre } from "./Fenetre";
import { compte, type Boite, type Partie, type Pokemon } from "./modele";

function refusDe(partie: Partie, envoyes: Pokemon[]) {
  if (partie.refus) return partie.refus;
  if (envoyes.every((pokemon) => pokemon.monde !== partie.monde))
    return t("Un Pokémon d'un jeu modifié ne va que dans ce même jeu, qui ne reçoit que les siens.");
  if (envoyes.every((pokemon) => pokemon.generation > partie.generation))
    return t("Ce jeu est trop ancien pour lui.");
  return null;
}

/** Le taux de shiny d'une run peut rendre shiny un Pokémon qui ne l'est pas ailleurs. */
const perdSonEclat = (partie: Partie, envoyes: Pokemon[]) =>
  envoyes.some((pokemon) => pokemon.shiny && pokemon.eclat >= partie.seuilShiny);

export function Envoyer({
  pokemon,
  boite,
  parties,
  nomDe,
  envoyer,
  fermer,
}: {
  pokemon: Pokemon;
  boite: Boite;
  parties: Partie[];
  nomDe: (run: string) => string;
  envoyer: (run: string, toute: boolean) => void;
  fermer: () => void;
}) {
  const [toute, setToute] = useState(false);
  const [choisie, setChoisie] = useState<string | null>(null);
  const envoyes = toute ? boite.places.filter((place) => place !== null) : [pokemon];
  const partie = parties.find((p) => p.run === choisie);
  const nombre = compte(boite.places);
  const possible = !!partie && !refusDe(partie, envoyes);
  return (
    <Fenetre
      titre={t("Envoyer vers un jeu")}
      genre="envoyer-b"
      fermer={fermer}
      action={
        <button className="fort" disabled={!possible} onClick={() => envoyer(choisie!, toute)}>
          {t("Envoyer")}
        </button>
      }
    >
      {nombre > 1 && (
        <div className="segments" role="radiogroup" aria-label={t("Envoyer")}>
          <button role="radio" aria-checked={!toute} onClick={() => setToute(false)}>
            {pokemon.surnom ?? pokemon.nom}
          </button>
          <button role="radio" aria-checked={toute} onClick={() => setToute(true)}>
            {t`Toute la boîte (${nombre})`}
          </button>
        </div>
      )}
      <ul className="runs">
        {parties.map((destination) => {
          const refus = refusDe(destination, envoyes);
          return (
            <li key={destination.run}>
              <button
                disabled={!!refus}
                aria-current={destination.run === choisie}
                onClick={() => setChoisie(destination.run)}
              >
                <strong>{nomDe(destination.run)}</strong>
                <span>{refus ?? `${destination.nom}, ${destination.dresseur}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p>{t("Il reste aussi dans ta banque. Ta sauvegarde est copiée avant.")}</p>
      {possible && partie.reprise && (
        <p>{t("« Continuer » repartira de ta dernière sauvegarde faite dans le jeu.")}</p>
      )}
      {possible && perdSonEclat(partie, envoyes) && <p>{t("Il ne sera pas shiny dans ce jeu.")}</p>}
    </Fenetre>
  );
}
