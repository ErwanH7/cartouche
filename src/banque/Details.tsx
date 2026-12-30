// Tout ce qu'on sait du Pokémon choisi : un grand portrait, puis trois onglets.
import { useEffect, useState, type CSSProperties } from "react";
import { region, t } from "../../electron/lib/langue.cjs";
import type { Etat } from "../pont";
import { Icone } from "../icones";
import { jouerCri } from "../sons";
import { STATS } from "../tracker/commun";
import { Vivant } from "../modele3d/Vivant";
import { IconeType, TraceType, TYPES } from "../types";
import { court } from "../Vignette";
import { Oeuf } from "./Grille";
import { Radar } from "./Radar";
import { notice, type Notice, type Pokemon } from "./modele";

const BASE_MAX = 255;

const jour = (date: string | number) => new Date(date).toLocaleDateString(region(), { dateStyle: "medium" });

type Onglet = "infos" | "stats" | "attaques";
const ONGLETS: [Onglet, string][] = [
  ["infos", "Infos"],
  ["stats", "Stats"],
  ["attaques", "Attaques"],
];

/** Ce que le Pokédex d'un jeu 3DS du joueur en dit. */
function useNotice({ espece, image, oeuf }: Pokemon, langue: string) {
  const [lue, setLue] = useState<{ espece: number; notice: Notice } | null>(null);
  useEffect(() => {
    if (oeuf) return;
    let voulue = true;
    notice(espece, image.jeu).then((recue) => {
      if (voulue && typeof recue === "object") setLue({ espece, notice: recue });
    });
    return () => {
      voulue = false;
    };
  }, [espece, image.jeu, oeuf, langue]);
  return lue?.espece === espece ? lue.notice : null;
}

export function Details({ pokemon, etat }: { pokemon: Pokemon; etat: Etat }) {
  const [onglet, setOnglet] = useState<Onglet>("infos");
  const dex = useNotice(pokemon, etat.langue);
  if (pokemon.oeuf)
    return (
      <div className="portrait">
        <div className="identite">
          <NomDuPokemon nom={t("Œuf")} />
        </div>
        <Oeuf />
      </div>
    );
  return (
    <>
      <Portrait pokemon={pokemon} categorie={dex?.categorie} />
      <div className="fiche-b">
        <div className="onglets-b" data-onglets={t("Fiche")} data-hors-parcours>
          {ONGLETS.map(([id, nom]) => (
            <button key={id} aria-current={id === onglet} onClick={() => setOnglet(id)}>
              {t(nom)}
            </button>
          ))}
        </div>
        <div className="contenu-b">
          {onglet === "infos" && <Infos pokemon={pokemon} dex={dex} etat={etat} />}
          {onglet === "stats" && <Statistiques pokemon={pokemon} />}
          {onglet === "attaques" && <Attaques pokemon={pokemon} />}
        </div>
      </div>
    </>
  );
}

/** Le nombre de lettres règle la taille : un nom long doit tenir sur une ligne. */
const NomDuPokemon = ({ nom, shiny }: { nom: string; shiny?: boolean }) => (
  <h2 style={{ "--lettres": nom.length + (shiny ? 2 : 0) } as CSSProperties}>
    {nom}
    {shiny && <i className="shiny" title="Shiny" />}
  </h2>
);

function Portrait({ pokemon, categorie }: { pokemon: Pokemon; categorie?: string }) {
  const { image } = pokemon;
  return (
    <div className="portrait">
      <TraceType nom={pokemon.types[0]} />
      <div className="identite">
        <p>
          {t`N° ${String(pokemon.espece).padStart(3, "0")}`} {pokemon.surnom && <b>{pokemon.nom}</b>}
        </p>
        <p>{categorie}</p>
        <div className="types-b">
          {pokemon.types.map((type) => (
            <span key={type} className={`t-${type.toLowerCase()}`}>
              <IconeType nom={type} />
              {t(TYPES[type] ?? type)}
            </span>
          ))}
        </div>
        <NomDuPokemon nom={pokemon.surnom ?? pokemon.nom} shiny={pokemon.shiny} />
        <strong>
          <small>{t("Niv.")}</small> {pokemon.niveau}
          {pokemon.sexe && <i className={pokemon.sexe === "♀" ? "femelle" : "male"}>{pokemon.sexe}</i>}
        </strong>
      </div>
      {image.jeu && <Vivant key={image.nom} jeu={image.jeu} nom={image.nom} texte={pokemon.nom} />}
      <button
        className="cri-b"
        data-cri={t("Cri")}
        aria-label={t("Cri")}
        title={t("Cri")}
        onClick={() => jouerCri(`etat://cri/${image.jeu}/${pokemon.espece}`)}
      >
        <Icone nom="cri" />
      </button>
    </div>
  );
}

function Infos({ pokemon, dex, etat }: { pokemon: Pokemon; dex: Notice | null; etat: Etat }) {
  const { venu } = pokemon;
  const jeuDuDex = etat.jeux.find((jeu) => jeu.cle === dex?.jeu);
  const longues = [t("Rencontre"), t("Copié de")];
  const lignes: [string, string | null][] = [
    [t("Objet"), pokemon.objet ?? t("Aucun")],
    [t("Ball"), pokemon.ball],
    [t("Talent"), pokemon.talent],
    [t("Nature"), pokemon.nature],
    [t("Dresseur"), pokemon.dresseur],
    [t("N° ID"), String(pokemon.numeroDresseur).padStart(5, "0")],
    [t("Jeu"), pokemon.origine],
    [t("Rencontre"), [pokemon.lieu, pokemon.date && jour(pokemon.date)].filter(Boolean).join(", ")],
    [t("Copié de"), venu ? [venu.run ?? t("un fichier"), jour(venu.date)].join(", ") : null],
  ];
  return (
    <>
      <dl className="infos-b">
        {lignes
          .filter(([, valeur]) => valeur)
          .map(([nom, valeur]) => (
            <div key={nom} className={longues.includes(nom) ? "large" : undefined}>
              <dt>{nom}</dt>
              <dd>{valeur}</dd>
            </div>
          ))}
      </dl>
      {dex?.texte && (
        <blockquote className="dex-b">
          <p>{dex.texte}</p>
          {jeuDuDex && <cite>{t`Pokédex de ${court(jeuDuDex)}`}</cite>}
        </blockquote>
      )}
    </>
  );
}

function Statistiques({ pokemon }: { pokemon: Pokemon }) {
  const { effetNature } = pokemon;
  const sens = (i: number) =>
    effetNature?.haut === i ? "monte" : effetNature?.bas === i ? "baisse" : undefined;
  return (
    <div className="duo-b">
      <Radar pokemon={pokemon} />
      <table className="stats-b">
        <thead>
          <tr>
            <th />
            <th>{t("Stat")}</th>
            <th colSpan={2}>{t("Base")}</th>
            <th>{t("IV")}</th>
            <th>{t("EV")}</th>
          </tr>
        </thead>
        <tbody>
          {STATS.map((nom, i) => (
            <tr key={nom} className={sens(i)}>
              <th>{t(nom)}</th>
              <td>
                <b>{pokemon.stats[i]}</b>
              </td>
              <td>{pokemon.base[i]}</td>
              <td className="jauge">
                <i style={{ width: `${(100 * Math.min(pokemon.base[i], BASE_MAX)) / BASE_MAX}%` }} />
              </td>
              <td>{pokemon.individuelles[i]}</td>
              <td>{pokemon.effort[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Attaques = ({ pokemon }: { pokemon: Pokemon }) => (
  <ul className="attaques-b">
    {pokemon.attaques.map((attaque) => (
      <li key={attaque.id} className={`t-${attaque.type.toLowerCase()}`}>
        <IconeType nom={attaque.type} />
        <span>{attaque.nom}</span>
        <small>
          {attaque.pp}/{attaque.ppMax}
        </small>
      </li>
    ))}
  </ul>
);
