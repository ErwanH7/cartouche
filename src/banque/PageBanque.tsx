import { useEffect, useState } from "react";
import { agir, type Etat, type Question } from "../pont";
import { t } from "../../electron/lib/langue.cjs";
import { premier } from "../navigation";
import { court } from "../Vignette";
import { ToutesLesBoites } from "./Boites";
import { Chercher, type Lieu } from "./Chercher";
import { Details } from "./Details";
import { Envoyer } from "./Envoyer";
import { Equipe, Grille } from "./Grille";
import { Lieux } from "./Lieux";
import { Voisines } from "./Minis";
import { Outil } from "./Outil";
import { Titre } from "./Titre";
import {
  compte,
  copier,
  deplacer,
  envoyer,
  exporter,
  importer,
  nommer,
  ouvrir,
  relacher,
  type Banque,
  type Place,
} from "./modele";

export function PageBanque({
  etat,
  fermer,
  demander,
  dire,
}: {
  etat: Etat;
  fermer: () => void;
  demander: (q: Question) => void;
  dire: (texte: string) => void;
}) {
  const [banque, setBanque] = useState<Banque | null>(null);
  const [lue, setLue] = useState(false);
  /** Le lieu affiché : une partie, ou null pour la banque. */
  const [lieu, setLieu] = useState<string | null>(null);
  const [numero, setNumero] = useState(0);
  const [choisie, setChoisie] = useState({ equipe: false, place: 0 });
  const [tenue, setTenue] = useState<Place | null>(null);
  const porte = tenue ? banque?.boites[tenue.boite]?.places[tenue.place] : null;
  const [fenetre, setFenetre] = useState<"boites" | "chercher" | "envoyer" | null>(null);
  useEffect(() => {
    ouvrir().then((ouverte) => {
      setBanque(ouverte ?? null);
      setLue(true);
    });
  }, [etat.langue]);
  useEffect(() => () => void agir("fermerBanque"), []);
  useEffect(() => {
    if (lue && !fenetre) requestAnimationFrame(premier);
  }, [lue, fenetre]);

  const partie = banque?.parties.find((p) => p.run === lieu);
  const boites = partie?.boites ?? banque?.boites ?? [];
  const rang = Math.min(numero, Math.max(0, boites.length - 1));
  const boite = boites[rang];
  const pokemon = choisie.equipe ? partie?.equipe[choisie.place] : boite?.places[choisie.place];
  /** La fiche suit le Pokémon tenu. */
  const montre = porte ?? pokemon;
  const nomDe = (run: string) => {
    const cherchee = banque?.parties.find((p) => p.run === run);
    const jeu = etat.jeux.find((j) => j.cle === cherchee?.jeu);
    return jeu ? court(jeu) : (cherchee?.nom ?? "");
  };
  const aller = (nouveau: string | null) => {
    const ouverte = banque?.parties.find((p) => p.run === nouveau);
    // Au début d'une partie, les boîtes sont vides : on montre l'équipe.
    const equipe = !!ouverte?.equipe.length && !compte(ouverte.boites[0]?.places ?? []);
    setLieu(nouveau);
    setNumero(0);
    setTenue(null);
    setChoisie({ equipe, place: 0 });
  };
  const allerA = ({ run, boite: laBoite, place }: Lieu) => {
    setLieu(run);
    setNumero(laBoite ?? 0);
    setTenue(null);
    setChoisie({ equipe: laBoite === null, place });
    setFenetre(null);
  };
  const recevoir = (nouvelle: Banque | undefined) => nouvelle && setBanque(nouvelle);

  const garder = async (deBoite: number | null, place: number | null) => {
    const resultat = await copier(partie!.run, deBoite, place);
    if (!resultat) return;
    setBanque(resultat.vue);
    dire(resultat.copies ? t`${resultat.copies} Pokémon dans la banque.` : t("Déjà dans la banque."));
  };
  const prendreOuPoser = async (place: number) => {
    const ici = { boite: rang, place };
    if (!tenue) return void (boite.places[place] && setTenue(ici));
    setTenue(null);
    if (tenue.boite !== ici.boite || tenue.place !== ici.place) recevoir(await deplacer(tenue, ici));
  };
  const demanderRelacher = () =>
    demander({
      titre: t`Relâcher ${pokemon!.surnom ?? pokemon!.nom} ?`,
      texte: t("Il quitte la banque pour toujours."),
      oui: t("Relâcher"),
      faire: async () => recevoir(await relacher({ boite: rang, place: choisie.place })),
    });
  const importerFichiers = async () => {
    const resultat = await importer();
    if (typeof resultat !== "object") return;
    setBanque(resultat.vue);
    dire(resultat.copies ? t`${resultat.copies} Pokémon dans la banque.` : t("Déjà dans la banque."));
  };
  const exporterFichier = async () => {
    const resultat = await exporter(rang, choisie.place);
    if (typeof resultat === "object") dire(t("Fichier enregistré."));
  };
  const envoyerVers = async (run: string, toute: boolean) => {
    setFenetre(null);
    const resultat = await envoyer(run, rang, toute ? null : choisie.place);
    if (!resultat) return;
    setBanque(resultat.vue);
    dire(resultat.texte);
  };
  /** Échap repose d'abord le Pokémon tenu. */
  const revenir = () => (tenue ? setTenue(null) : fermer());

  return (
    <section className="page banque">
      <nav>
        <h1>{t("Banque")}</h1>
        {banque && <Lieux banque={banque} lieu={lieu} nomDe={nomDe} aller={aller} />}
        <div className="barre">
          <button data-retour onClick={revenir}>
            {tenue ? t("Reposer") : t("Retour")}
          </button>
        </div>
      </nav>
      {!lue && <p role="status">{t("Lecture de tes sauvegardes")}</p>}
      {boite && (
        <div className="rangement">
          <Titre
            boites={boites}
            rang={rang}
            choisir={setNumero}
            nommer={partie ? undefined : async (nom) => recevoir(await nommer(rang, nom))}
          />
          <Grille
            places={boite.places}
            choisie={choisie.equipe ? null : choisie.place}
            tenue={tenue?.boite === rang ? tenue.place : null}
            porte={porte}
            glisser={!partie}
            choisir={(place) => setChoisie({ equipe: false, place })}
            agir={(place) => (partie ? boite.places[place] && garder(rang, place) : prendreOuPoser(place))}
          />
          {!partie && <Voisines boites={boites} rang={rang} choisir={setNumero} />}
          {partie && partie.equipe.length > 0 && (
            <Equipe
              equipe={partie.equipe}
              choisie={choisie.equipe ? choisie.place : null}
              choisir={(place) => setChoisie({ equipe: true, place })}
              agir={(place) => garder(null, place)}
            />
          )}
          <div className="outils-b">
            <Outil icone="banque" nom={t("Boîtes")} faire={() => setFenetre("boites")} />
            <Outil icone="chercher" nom={t("Chercher")} start faire={() => setFenetre("chercher")} />
            {partie ? (
              <>
                <Outil
                  icone="copier"
                  nom={pokemon?.garde ? t("Dans la banque") : t("Copier")}
                  bloque={!pokemon || pokemon.garde}
                  faire={() => garder(choisie.equipe ? null : rang, choisie.place)}
                />
                <Outil
                  icone="copier"
                  nom={choisie.equipe ? t("Copier l'équipe") : t("Copier la boîte")}
                  y
                  bloque={!compte(choisie.equipe ? partie.equipe : boite.places)}
                  faire={() => garder(choisie.equipe ? null : rang, null)}
                />
              </>
            ) : (
              <>
                <Outil icone="importer" nom={t("Importer")} faire={importerFichiers} />
                <Outil
                  icone="deplacer"
                  nom={tenue ? t("Poser ici") : t("Déplacer")}
                  bloque={!pokemon && !tenue}
                  faire={() => prendreOuPoser(choisie.place)}
                />
                <Outil
                  icone="envoyer"
                  nom={t("Envoyer")}
                  y
                  bloque={!pokemon || !!tenue || !banque!.parties.length}
                  faire={() => setFenetre("envoyer")}
                />
                <Outil
                  icone="exporter"
                  nom={t("Exporter")}
                  bloque={!pokemon || !!tenue}
                  faire={exporterFichier}
                />
                <Outil
                  icone="relacher"
                  nom={t("Relâcher")}
                  bloque={!pokemon || !!tenue}
                  faire={demanderRelacher}
                />
              </>
            )}
          </div>
        </div>
      )}
      {boite && (
        <aside className={montre && !montre.oeuf ? `t-${montre.types[0].toLowerCase()}` : "t-vide"}>
          {montre ? (
            <Details pokemon={montre} etat={etat} />
          ) : (
            <div className="portrait vide-b">
              {!partie && !banque!.boites.some((b) => compte(b.places)) && (
                <p>{t("Copie ici les Pokémon de tes parties.")}</p>
              )}
            </div>
          )}
        </aside>
      )}
      {fenetre === "boites" && (
        <ToutesLesBoites
          boites={boites}
          rang={rang}
          choisir={(choix) => {
            setNumero(choix);
            setFenetre(null);
          }}
          fermer={() => setFenetre(null)}
        />
      )}
      {fenetre === "chercher" && (
        <Chercher banque={banque!} nomDe={nomDe} choisir={allerA} fermer={() => setFenetre(null)} />
      )}
      {fenetre === "envoyer" && pokemon && (
        <Envoyer
          pokemon={pokemon}
          boite={boite}
          parties={banque!.parties}
          nomDe={nomDe}
          envoyer={envoyerVers}
          fermer={() => setFenetre(null)}
        />
      )}
    </section>
  );
}
