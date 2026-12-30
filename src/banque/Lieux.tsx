// Les onglets de gauche : la banque, puis chaque partie sauvegardée.
import { t } from "../../electron/lib/langue.cjs";
import { Icone } from "../icones";
import { Dessin } from "./Grille";
import { compte, type Banque, type Boite, type Partie } from "./modele";

const total = (boites: Boite[]) => boites.reduce((somme, boite) => somme + compte(boite.places), 0);

/** Le Pokémon qui représente une partie : le premier de son équipe, sinon de ses boîtes. */
const meneur = (partie: Partie) =>
  partie.equipe[0] ?? partie.boites.flatMap((boite) => boite.places).find(Boolean) ?? null;

export const Lieux = ({
  banque,
  lieu,
  nomDe,
  aller,
}: {
  banque: Banque;
  lieu: string | null;
  nomDe: (run: string) => string;
  aller: (lieu: string | null) => void;
}) => (
  <ul className="lieux-b">
    <li>
      <button aria-current={!lieu} onClick={() => aller(null)}>
        <i>
          <Icone nom="banque" />
        </i>
        <strong>{t("Banque")}</strong>
        <span>{`${total(banque.boites)} Pokémon`}</span>
      </button>
    </li>
    {banque.parties.map((partie) => {
      const premier = meneur(partie);
      return (
        <li key={partie.run}>
          <button aria-current={lieu === partie.run} onClick={() => aller(partie.run)}>
            <i>{premier && <Dessin pokemon={premier} />}</i>
            <strong>{nomDe(partie.run)}</strong>
            <span>{partie.nom}</span>
          </button>
        </li>
      );
    })}
  </ul>
);
