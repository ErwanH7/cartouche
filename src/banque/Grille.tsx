// Une boîte : trente places en damier penché. Le premier clic choisit une place, le deuxième agit. À la
// souris, on peut aussi tirer un Pokémon d'une place à l'autre.
import { PetiteImage } from "../Pokemon";
import { useRef } from "react";
import { t } from "../../electron/lib/langue.cjs";
import type { Pokemon } from "./modele";

const PAR_RANGEE = 6;

type Choix = {
  /** Place mise en avant, ou null si elle est ailleurs. */
  choisie: number | null;
  /** Place d'où vient le Pokémon tenu, si elle est dans cette boîte. */
  tenue?: number | null;
  /** Le Pokémon tenu, en attendant qu'on le pose. */
  porte?: Pokemon | null;
  choisir: (place: number) => void;
  agir: (place: number) => void;
};

export function Grille({
  places,
  glisser,
  ...choix
}: { places: (Pokemon | null)[]; glisser?: boolean } & Choix) {
  /** Place où le bouton de la souris a été enfoncé. */
  const depart = useRef<number | null>(null);
  const rangees = Array.from({ length: Math.ceil(places.length / PAR_RANGEE) }, (_, i) =>
    places.slice(i * PAR_RANGEE, (i + 1) * PAR_RANGEE),
  );
  const { porte, choisir, agir } = choix;
  const entrer = (place: number, enfonce: boolean) => {
    if (!enfonce) depart.current = null;
    const tire = depart.current !== null && depart.current !== place;
    if (tire && !porte) agir(depart.current!);
    if (tire || porte) choisir(place);
  };
  const relever = (place: number) => {
    if (porte && depart.current !== null && depart.current !== place) agir(place);
    depart.current = null;
  };
  return (
    <div className="damier">
      {rangees.map((rangee, i) => (
        <div className="rangee" key={i}>
          {rangee.map((pokemon, j) => {
            const place = i * PAR_RANGEE + j;
            return (
              <Case
                key={j}
                numero={place}
                pokemon={pokemon}
                {...choix}
                {...(glisser && {
                  onPointerDownCapture: () => void (depart.current = place),
                  onPointerEnter: (evenement) => entrer(place, evenement.buttons === 1),
                  onPointerUp: () => relever(place),
                })}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

export const Equipe = ({ equipe, ...choix }: { equipe: Pokemon[] } & Choix) => (
  <div className="equipe-b" aria-label={t("Équipe")}>
    {equipe.map((pokemon, i) => (
      <Case key={i} numero={i} pokemon={pokemon} {...choix} />
    ))}
  </div>
);

type Souris = Pick<React.ComponentProps<"button">, "onPointerDownCapture" | "onPointerEnter" | "onPointerUp">;

function Case({
  numero,
  pokemon,
  choisie,
  tenue,
  porte,
  choisir,
  agir,
  ...souris
}: { numero: number; pokemon: Pokemon | null } & Choix & Souris) {
  const dejaChoisie = useRef(false);
  const type = pokemon && !pokemon.oeuf ? ` prise t-${pokemon.types[0].toLowerCase()}` : "";
  return (
    <button
      className={`place${type}${tenue === numero ? " tenue" : ""}`}
      aria-label={pokemon ? `${pokemon.nom}, ${t`Niveau ${pokemon.niveau}`}` : t("Place vide")}
      aria-current={choisie === numero}
      data-premier={choisie === numero ? "" : undefined}
      {...souris}
      onPointerDown={() => {
        dejaChoisie.current = choisie === numero;
      }}
      onFocus={() => choisir(numero)}
      onClick={(evenement) => {
        // « detail » vaut 0 au clavier et à la manette : la place est alors déjà choisie.
        if (evenement.detail === 0 || dejaChoisie.current) agir(numero);
      }}
    >
      {pokemon && <Dessin pokemon={pokemon} />}
      {pokemon?.shiny && !pokemon.oeuf && <i className="shiny" />}
      {pokemon?.garde && <i className="garde" title={t("Dans la banque")} />}
      {porte && choisie === numero && (
        <span className="porte">
          <Dessin pokemon={porte} />
        </span>
      )}
    </button>
  );
}

export function Dessin({ pokemon }: { pokemon: Pokemon }) {
  if (pokemon.oeuf) return <Oeuf />;
  if (!pokemon.image.jeu) return <span>{pokemon.nom}</span>;
  const { jeu, nom } = pokemon.image;
  return <PetiteImage jeu={jeu} nom={nom} />;
}

export const Oeuf = () => (
  <svg className="oeuf" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3c3.600 0 6.500 5.600 6.500 10.500a6.500 6.500 0 0 1-13 0C5.500 8.600 8.400 3 12 3z" />
  </svg>
);
