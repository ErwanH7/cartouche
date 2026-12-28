import LIENS from "../electron/lib/liens.json";
import { useEffect, useRef, useState } from "react";
import {
  agir,
  brancherErreurs,
  phraseEffacer,
  remplacees,
  type Bilan,
  type Entree,
  type Etat,
  type Message,
  type Question,
  type Reglages,
  type Vue,
} from "./pont";
import { AjouterJeux, BilanDossier, consolesDe, jeuxDe, Onglets, Reconnus } from "./Dossier";
import { reglerSons, son } from "./sons";
import { brancherNavigation, premier } from "./navigation";
import { definir, t } from "../electron/lib/langue.cjs";
import { BandeauMaj, Confirmer, couper, Decor, Horloge, QuoiDeNeuf } from "./Habillage";
import { fondDe } from "./Vignette";
import { Barre } from "./Barre";
import { Icone } from "./icones";
import { Accueil, Machine } from "./Accueil";
import { Randomiser } from "./Randomiser";
import { Sauvegardes } from "./Sauvegardes";
import { Statistiques } from "./Statistiques";
import { OptionsPage } from "./Options";
import { PageTouches } from "./Touches";
import { Partie } from "./Partie";

const THEMES: Reglages["theme"][] = ["nuit", "console", "pixel"];

export function App() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [vue, setVue] = useState<Vue>("accueil");
  const [cle, setCle] = useState<string>(localStorage.jeu ?? "");
  const [msg, setMsg] = useState<Message | null>(null);
  const [q, setQ] = useState<Question | null>(null);
  const [survol, setSurvol] = useState(false);
  const [console_, setConsole] = useState<string>(localStorage.console ?? "3ds");
  const [autre, setAutre] = useState("");
  const [ajout, setAjout] = useState(false);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [entree, setEntree] = useState<Entree>("clavier");
  const vivant = useRef<{ etat: Etat | null; cle: string; vue: Vue; console: string }>({
    etat: null,
    cle: "",
    vue: "accueil",
    console: "3ds",
  });
  // Une console disparaît de l'accueil quand son dernier jeu n'est plus dans le dossier.
  const lesConsoles = etat ? consolesDe(etat) : [];
  const laConsole = lesConsoles.find((c) => c.id === console_)?.id ?? lesConsoles[0]?.id ?? "3ds";
  const siens = etat ? jeuxDe(etat, laConsole) : [];
  const jeu = siens.find((j) => j.cle === cle) ?? siens[0];
  vivant.current = { etat, cle: jeu?.cle ?? "", vue, console: laConsole };
  const theme = etat?.reglages.theme ?? "nuit";
  const rattrape = useRef(false);
  useEffect(() => {
    if (etat && !etat.tache && !etat.session && !rattrape.current) {
      rattrape.current = true;
      agir("rattraperVisuels");
    }
  }, [etat]);

  const regler = <K extends keyof Reglages>(k: K, v: Reglages[K]) => agir("regler", k, v);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    reglerSons(etat?.reglages.son ?? false, theme, etat?.reglages.volume ?? "moyen");
  }, [theme, etat?.reglages.son, etat?.reglages.volume]);
  useEffect(() => {
    document.documentElement.dataset.entree = entree;
  }, [entree]);
  useEffect(() => {
    if (jeu) localStorage.jeu = jeu.cle;
  }, [jeu?.cle]);
  useEffect(() => {
    brancherErreurs(setMsg);
    window.cartouche.surEtat(setEtat);
    window.cartouche.surMessage(setMsg);
    window.cartouche
      .action("etat")
      .then((r) => (r.erreur ? setMsg({ texte: r.erreur, genre: "erreur" }) : setEtat(r.valeur)));
    brancherNavigation({
      enJeu: () => !!vivant.current.etat?.session?.pret && !document.hasFocus(),
      relais: () => {
        const e = vivant.current.etat;
        return e?.session?.relais && !e.session.menu && e.reglages.commandes !== "clavier"
          ? { touches: e.reglages.touches, ds: e.session.console === "ds" }
          : null;
      },
      tenir: (m) => agir("boutons", m),
      raccourci: (n) => agir("raccourci", n),
      surManette: (n) => {
        if (n) setMsg({ genre: "info", texte: t("Manette branchée.") });
      },
      servie: (oui) => agir("manette", oui),
      surEntree: setEntree,
      basculerSon: () => {
        const e = vivant.current.etat;
        if (e) regler("son", !e.reglages.son);
      },
    });
  }, []);
  useEffect(() => {
    if (msg?.genre === "erreur") son("erreur");
    if (msg?.genre === "info") {
      const m = setTimeout(() => setMsg(null), 5000);
      return () => clearTimeout(m);
    }
  }, [msg]);
  // Le focus suit l'écran affiché : la manette n'a jamais à le chercher.
  useEffect(() => {
    if (etat && !q) requestAnimationFrame(premier);
  }, [
    vue,
    !!etat,
    etat?.jeux.length,
    !!etat?.tache,
    etat?.session?.pret,
    !!etat?.session,
    etat?.session?.menu,
    !!q,
  ]);

  definir(etat?.langue ?? "fr");
  document.documentElement.lang = etat?.langue ?? "fr";
  if (!etat) return <main className="attente">{msg?.texte}</main>;
  const aller = (v: Vue) =>
    couper(() => {
      setVue(v);
      scrollTo(0, 0);
    });
  const accueil = () => {
    if (vue !== "accueil") aller("accueil");
  };
  const recu = (r: any) => {
    if (r?.bilan) setBilan(r.bilan);
    else if (r?.nom)
      setMsg({
        genre: "info",
        texte: r.intacte ? t`${r.nom} est prêt.` : t`${r.nom} est ajouté, mais cette ROM a été modifiée.`,
      });
  };
  const choisir = async () => recu(await agir("choisirRom"));
  const dossier = async () => recu(await agir("choisirDossier"));
  const deposer = async (e: React.DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    const f = e.dataTransfer.files[0];
    if (f) recu(await agir("ajouterRom", window.cartouche.cheminDe(f)));
  };
  const occupe = !!etat.tache || !!etat.session || etat.enchaine;

  return (
    <main
      data-depot={t("Dépose ta ROM ou ton dossier ici")}
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setSurvol(false);
      }}
      onDrop={deposer}
      // Une image de la page n'est pas une ROM déposée.
      onDragStart={(e) => e.preventDefault()}
      className={`vue-${vue}${survol ? " survol" : ""}`}
      onClickCapture={(e) => {
        const b = (e.target as HTMLElement).closest("button");
        if (b && !b.disabled) son(b.dataset.retour !== undefined ? "retour" : "valide");
      }}
    >
      <Decor
        lire={() => ({
          jeu: vivant.current.cle,
          theme: vivant.current.etat?.reglages.theme ?? "nuit",
          actif: !vivant.current.etat?.session?.pret,
          fixe: vivant.current.vue !== "accueil",
          fond: fondDe(vivant.current.etat?.jeux.find((j) => j.cle === vivant.current.cle)),
        })}
      />
      <div className="contenu" inert={occupe}>
        <header>
          <span className="marque">Cartouche</span>
          {vue === "accueil" && (
            <Onglets
              etat={etat}
              valeur={laConsole}
              changer={(c) => {
                setConsole(c);
                localStorage.console = c;
              }}
            />
          )}
          <div className="outils">
            <Horloge />
            <button
              className="rond"
              aria-label={t("Rejoindre le Discord")}
              title={t("Rejoindre le Discord")}
              onClick={() =>
                LIENS.discord
                  ? agir("ouvrirDiscord")
                  : setMsg({ genre: "info", texte: t("Le Discord arrive bientôt.") })
              }
            >
              <Icone n="discord" />
            </button>
            <button
              className="rond"
              aria-label={etat.reglages.son ? t("Couper le son") : t("Remettre le son")}
              aria-pressed={!etat.reglages.son}
              onClick={() => regler("son", !etat.reglages.son)}
            >
              <Icone n={etat.reglages.son ? "son" : "muet"} />
            </button>
            <button
              className="rond"
              aria-label={t("Changer de thème")}
              onClick={() =>
                couper(() => regler("theme", THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]))
              }
            >
              <Icone n="theme" />
            </button>
            <button
              className="rond"
              aria-label={t("Quitter Cartouche")}
              onClick={() =>
                setQ({
                  titre: t("Quitter Cartouche ?"),
                  texte: t("Tout est enregistré."),
                  oui: t("Quitter"),
                  faire: () => agir("fermer"),
                })
              }
            >
              <Icone n="quitter" />
            </button>
          </div>
        </header>
        <BandeauMaj etat={etat} />
        {vue === "accueil" &&
          (lesConsoles.length > 0 && !jeu ? (
            <Reconnus
              etat={etat}
              console={laConsole}
              cle={autre}
              setCle={setAutre}
              ajouter={() => setAjout(true)}
              options={() => aller("options")}
            />
          ) : jeu ? (
            <Accueil
              etat={etat}
              jeu={jeu}
              setCle={setCle}
              aller={aller}
              demander={setQ}
              choisir={() => setAjout(true)}
            />
          ) : (
            <section className="vide">
              <h1>{t("Insère ton premier jeu")}</h1>
              <p>{t("Choisis ton dossier de ROM, ou dépose-le ici.")}</p>
              <div className="barre">
                <button data-premier className="fort" onClick={dossier}>
                  {t("Choisir un dossier")}
                </button>
                <button onClick={choisir}>{t("Choisir un seul fichier")}</button>
              </div>
            </section>
          ))}
        {vue === "randomiser" && jeu && (
          <Randomiser
            key={jeu.cle}
            etat={etat}
            jeu={jeu}
            demander={setQ}
            fermer={accueil}
            lancer={(prereglage, options) => {
              const perdues = remplacees(etat.runs, jeu.cle, options);
              const remplace = perdues.map((x) => x.id);
              const faire = () => {
                setVue("accueil");
                agir("nouvelleRun", { cle: jeu.cle, options, prereglage, remplace });
              };
              if (!perdues.length || !etat.reglages.prevenir) return faire();
              setQ({
                titre: t("Commencer une nouvelle run ?"),
                texte: phraseEffacer(perdues.map((x) => x.nom)),
                oui: t("Nouvelle run"),
                faire,
                nePlus: () => agir("regler", "prevenir", false),
              });
            }}
          />
        )}
        {vue === "sauvegardes" && jeu && (
          <Sauvegardes
            etat={etat}
            jeu={jeu}
            fermer={accueil}
            demander={setQ}
            statistiques={() => aller("statistiques")}
          />
        )}
        {vue === "statistiques" && jeu && (
          <Statistiques etat={etat} jeu={jeu} fermer={() => aller("sauvegardes")} />
        )}
        {vue === "options" && (
          <OptionsPage
            etat={etat}
            jeu={jeu}
            fermer={accueil}
            demander={setQ}
            regler={regler}
            touches={() => aller("touches")}
            dossier={dossier}
            relire={async () => recu(await agir("relireDossier"))}
          />
        )}
        {vue === "touches" && <PageTouches etat={etat} fermer={() => aller("options")} />}
      </div>
      {(!etat.session?.pret || etat.session.menu || !etat.session.integre) && (
        <Barre entree={entree} langue={etat.langue} />
      )}
      {occupe &&
        (etat.session?.pret && !etat.session.fin ? (
          <Partie
            etat={etat}
            regler={regler}
            demander={setQ}
            dire={(texte) => setMsg({ genre: "info", texte })}
          />
        ) : (
          <Machine etat={etat} jeu={jeu} theme={theme} />
        ))}
      {ajout && <AjouterJeux fermer={() => setAjout(false)} dossier={dossier} fichier={choisir} />}
      {bilan && !occupe && <BilanDossier b={bilan} fermer={() => setBilan(null)} />}
      {!occupe && !bilan && etat.nouveautes.length > 0 && (
        <QuoiDeNeuf versions={etat.nouveautes} fermer={() => agir("nouveautesLues")} />
      )}
      {q && <Confirmer q={q} fermer={() => setQ(null)} />}
      {msg && (
        <div className={`message ${msg.genre}`} role="alert">
          <span>{msg.texte}</span>
          {msg.genre === "erreur" && <button onClick={() => setMsg(null)}>{t("Fermer")}</button>}
        </div>
      )}
    </main>
  );
}
