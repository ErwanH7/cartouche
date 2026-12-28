// La page Options.
import CREDITS from "../electron/lib/credits.json";
import { useState } from "react";
import { agir, pluriel, quand, type Etat, type Jeu, type Nouveaute, type Question } from "./pont";
import { t } from "../electron/lib/langue.cjs";
import { Choix } from "./Choix";
import { couper, phraseMaj, QuoiDeNeuf } from "./Habillage";
import { LigneDossier } from "./Dossier";
import { Raccourcis } from "./Partie";

export function OptionsPage({
  etat,
  jeu,
  fermer,
  demander,
  regler,
  touches,
  dossier,
  relire,
}: {
  etat: Etat;
  jeu?: Jeu;
  fermer: () => void;
  demander: (q: Question) => void;
  regler: (k: any, v: any) => void;
  touches: () => void;
  dossier: () => void;
  relire: () => void;
}) {
  const g = etat.reglages;
  const m = etat.maj;
  const [cherche, setCherche] = useState(false);
  const [historique, setHistorique] = useState<Nouveaute[] | null>(null);
  return (
    <section className="page">
      <h1>{t("Options")}</h1>
      <Choix
        premier
        nom={t("Thème")}
        valeur={g.theme}
        choix={[
          ["nuit", t("Nuit violette")],
          ["console", t("Console")],
        ]}
        changer={(v) => v !== g.theme && couper(() => regler("theme", v))}
      />
      <LigneDossier etat={etat} choisir={dossier} relire={relire} />
      <Choix
        nom={t("Langue")}
        valeur={g.langue}
        choix={[
          ["auto", t("Automatique")],
          ["fr", "Français"],
          ["en", "English"],
        ]}
        changer={(v) => regler("langue", v)}
      />
      <Choix
        nom={t("Son")}
        valeur={g.son}
        choix={[
          [true, t("Activé")],
          [false, t("Coupé")],
        ]}
        changer={(v) => regler("son", v)}
      />
      <Choix
        nom={t("Volume")}
        valeur={g.volume}
        choix={[
          ["faible", t("Faible")],
          ["moyen", t("Moyen")],
          ["fort", t("Fort")],
        ]}
        changer={(v) => regler("volume", v)}
      />
      <Choix
        nom={t("Écrans du jeu")}
        valeur={g.disposition}
        choix={[
          ["large", t("Grand et petit")],
          ["cote", t("Côte à côte")],
          ["hybride", jeu?.console === "ds" ? t("L'un sur l'autre") : t("Hybride")],
          ["unique", t("Un seul")],
        ]}
        changer={(v) => regler("disposition", v)}
      />
      <Choix
        nom={t("Fiche du Pokémon")}
        valeur={g.fiche}
        choix={[
          [true, t("Affichée")],
          [false, t("Cachée")],
        ]}
        changer={(v) => regler("fiche", v)}
      />
      <Choix
        nom={t("Images des Pokémon")}
        valeur={g.images}
        choix={[
          ["3d", "3D"],
          ["2d", "2D"],
        ]}
        changer={(v) => regler("images", v)}
      />
      <Choix
        nom={t("Prévenir avant d'effacer une run IronMon")}
        valeur={g.prevenir}
        choix={[
          [true, t("Oui")],
          [false, t("Non")],
        ]}
        changer={(v) => regler("prevenir", v)}
      />
      <Choix
        nom={t("Commandes en jeu")}
        valeur={g.commandes}
        choix={[
          ["auto", t("Automatique")],
          ["clavier", t("Clavier")],
          ["manette", t("Manette")],
        ]}
        changer={(v) => regler("commandes", v)}
      />
      <div className="ligne">
        <div>
          <strong>{t("Touches du jeu")}</strong>
        </div>
        <button onClick={touches}>{t("Changer les touches")}</button>
      </div>
      <Choix
        nom={t("Affichage pour OBS")}
        aide={g.obs ? t`Source Navigateur : ${etat.adresseObs}` : undefined}
        valeur={g.obs}
        choix={[
          [true, t("Activé")],
          [false, t("Coupé")],
        ]}
        changer={(v) => regler("obs", v)}
      />
      <h2>{t("Image du jeu")}</h2>
      <p>{t("Au prochain lancement du jeu.")}</p>
      <Choix
        nom={t("Résolution")}
        valeur={g.nettete}
        choix={[
          [1, "x1"],
          [2, "x2"],
          [4, "x4"],
          [6, "x6"],
          [8, "x8"],
        ]}
        changer={(v) => regler("nettete", v)}
      />
      <Choix
        nom={t("Lissage des dessins")}
        valeur={g.filtre}
        choix={[
          ["aucun", t("D'origine")],
          ["anime4k", t("Net")],
          ["xbrz", t("Lisse")],
          ["bicubique", t("Très lisse")],
        ]}
        changer={(v) => regler("filtre", v)}
      />
      <Choix
        nom={t("Contours lisses")}
        valeur={g.contours}
        choix={[
          [0, t("Non")],
          [2, "x2"],
          [4, "x4"],
          [8, "x8"],
        ]}
        changer={(v) => regler("contours", v)}
      />
      <Choix
        nom={t("Carte graphique")}
        aide={etat.carte?.nom ?? undefined}
        valeur={g.rendu}
        choix={[
          ["auto", t("Automatique")],
          ["vulkan", "Vulkan"],
          ["opengl", "OpenGL"],
        ]}
        changer={(v) => regler("rendu", v)}
      />
      {jeu && (
        <>
          <h2>{jeu.nom}</h2>
          <Choix
            nom={t("Arrière-plan")}
            valeur={jeu.choixFond === "image" && !jeu.illustration ? "auto" : jeu.choixFond}
            choix={[
              ["auto", t("Légendaire en 3D")],
              ...(jeu.illustration ? [["image", t("Illustration 2D")] as [string, string]] : []),
              ["partie", t("Dernière partie")],
              ["perso", t("Mon image")],
              ["dessin", t("Paysage")],
            ]}
            changer={(v) => agir("choisirFond", jeu.cle, v)}
          />
          <div className="ligne">
            <div>
              <strong>{t("Partie sans randomisation")}</strong>
            </div>
            <button disabled={!true} onClick={() => agir("nouvelleRun", { cle: jeu.cle, normale: true })}>
              {t("Commencer")}
            </button>
          </div>
          <div className="ligne">
            <div>
              <strong>{t("Retirer de la liste")}</strong>
              <p>{t("Ta ROM et tes runs sont conservées.")}</p>
            </div>
            <button
              onClick={() =>
                demander({
                  titre: t`Retirer ${jeu.nom} ?`,
                  texte: t("Ta ROM et tes runs sont conservées."),
                  oui: t("Retirer"),
                  faire: () => {
                    agir("retirerJeu", jeu.cle);
                    fermer();
                  },
                })
              }
            >
              {t("Retirer")}
            </button>
          </div>
        </>
      )}
      <h2>{t("Raccourcis")}</h2>
      <Raccourcis />
      <h2>{t("Captures et copies")}</h2>
      <div className="ligne">
        <div>
          <strong>{t("Captures d'écran")}</strong>
          <p>{t("Dans Images, Cartouche.")}</p>
        </div>
        <button onClick={() => agir("ouvrirCaptures")}>{t("Ouvrir le dossier")}</button>
      </div>
      {etat.supprimees.map((c) => (
        <div className="ligne" key={c.dossier}>
          <div>
            <strong>{c.nom}</strong>
            <p>{t`Run supprimée le ${quand(c.date)}`}</p>
          </div>
          <button onClick={() => agir("restaurerRun", c.dossier)}>{t("Restaurer")}</button>
        </div>
      ))}
      {!!etat.supprimees.length && (
        <div className="ligne">
          <div>
            <strong>{t("Libérer de la place")}</strong>
          </div>
          <button
            onClick={() =>
              demander({
                titre: t("Effacer les runs supprimées ?"),
                texte: t`${pluriel(etat.supprimees.length, "run")} : effacement définitif.`,
                oui: t("Effacer"),
                faire: () => agir("viderSupprimees"),
              })
            }
          >
            {t("Effacer")}
          </button>
        </div>
      )}
      <h2>{t("Mise à jour")}</h2>
      <div className="ligne">
        <div>
          <strong>{m.version ? phraseMaj(m) : t`Tu as la version ${etat.version}`}</strong>
          <p className="notes">{m.version ? m.notes : m.vuLe ? t("Aucune version plus récente.") : ""}</p>
        </div>
        {m.version ? (
          m.phase === "repos" && <button onClick={() => agir("installerMaj")}>{t("Mettre à jour")}</button>
        ) : (
          <button
            disabled={cherche}
            onClick={async () => {
              setCherche(true);
              await agir("verifierMaj");
              setCherche(false);
            }}
          >
            {cherche ? t("Recherche…") : t("Rechercher")}
          </button>
        )}
      </div>
      <div className="ligne">
        <div>
          <strong>{t("Quoi de neuf")}</strong>
        </div>
        <button onClick={async () => setHistorique(await agir("nouveautes"))}>{t("Voir")}</button>
      </div>
      {historique && <QuoiDeNeuf versions={historique} fermer={() => setHistorique(null)} />}
      <h2>{t("Logiciels utilisés")}</h2>
      {etat.outils.map((o, i) => (
        <div className="ligne" key={o.nom}>
          <div>
            <strong>
              {o.nom} {o.version}
            </strong>
            <p>{t`Logiciel libre, licence ${o.licence}`}</p>
          </div>
          <button onClick={() => agir("ouvrirDepot", i)}>{t("Voir le projet")}</button>
        </div>
      ))}
      <h2>{t("Merci à")}</h2>
      {CREDITS.map((c, i) => (
        <div className="ligne" key={c.nom}>
          <div>
            <strong>{c.nom}</strong>
            <p>{t(c.role)}</p>
          </div>
          <button onClick={() => agir("ouvrirCredit", i)}>{t("Voir le projet")}</button>
        </div>
      ))}
      <div className="barre">
        <button data-retour onClick={fermer}>
          {t("Retour")}
        </button>
      </div>
    </section>
  );
}
