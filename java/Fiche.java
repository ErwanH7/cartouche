import com.uprfvx.romio.constants.Gen1Constants;
import com.uprfvx.romio.constants.Gen2Constants;
import com.uprfvx.romio.constants.Gen3Constants;
// Ce que la fiche du Pokémon affiche en jeu : tout vient de la ROM du joueur, après la randomisation.
import com.uprfvx.romio.gamedata.Evolution;
import com.uprfvx.romio.gamedata.Item;
import com.uprfvx.romio.gamedata.Move;
import com.uprfvx.romio.gamedata.MoveLearnt;
import com.uprfvx.romio.gamedata.Species;
import com.uprfvx.romio.gamedata.Type;
import com.uprfvx.romio.gamedata.basestats.BaseStats;
import com.uprfvx.romio.gamedata.basestats.Gen1BaseStats;
import com.uprfvx.romio.romhandlers.Gen1RomHandler;
import com.uprfvx.romio.romhandlers.Gen3RomHandler;
import com.uprfvx.romio.romhandlers.RomHandler;
import java.io.PrintStream;
import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import text.N3DSTextHandler;

final class Fiche {

    /**
     * Par sorte de jeu (xy, oras, sm, usum) : textes français, puis place des noms de Pokémon, talents,
     * attaques et objets (romentries d'UPR FVX).
     */
    private record Places(
        String anglais,
        String francais,
        int type,
        int pokemon,
        int talents,
        int attaques
    ) {}

    private static final Map<String, Places> PLACES = Map.of(
        "xy",
        new Places("a/0/7/4", "a/0/7/5", 0, 80, 34, 13),
        "oras",
        new Places("a/0/7/3", "a/0/7/4", 1, 98, 37, 14),
        "sm",
        new Places("a/0/3/2", "a/0/3/3", 2, 55, 96, 113),
        "usum",
        new Places("a/0/3/2", "a/0/3/3", 3, 60, 101, 118)
    );

    static String txt(String s) {
        StringBuilder sortie = new StringBuilder("\"");
        for (char c : (s == null ? "" : s).toCharArray()) {
            if (c == '"' || c == '\\') sortie.append('\\').append(c);
            else if (c < 32) sortie.append(' ');
            else sortie.append(c);
        }
        return sortie.append('"').toString();
    }

    private static String type(Type type) {
        return type == null ? "null" : txt(type.name());
    }

    /** Français puis anglais, pour les Pokémon, les talents et les attaques. */
    private static List<List<String>> noms3ds(RomHandler handler, Places places) throws Exception {
        var archive = Monde.garc(handler, places.anglais, true);
        var fr = Monde.garc(handler, places.francais, true);
        List<List<String>> noms = new ArrayList<>();
        for (int place : new int[] { places.pokemon, places.talents, places.attaques }) {
            for (var g : List.of(fr, archive)) {
                noms.add(N3DSTextHandler.readTexts(g.getFile(place), true, places.type));
            }
        }
        return noms;
    }

    /** Un même fichier de textes, en français puis en anglais. */
    static List<List<String>> textes3ds(RomHandler handler, String famille, int place) throws Exception {
        Places places = PLACES.get(famille);
        List<List<String>> l = new ArrayList<>();
        for (String chemin : List.of(places.francais, places.anglais)) {
            l.add(
                N3DSTextHandler.readTexts(Monde.garc(handler, chemin, true).getFile(place), true, places.type)
            );
        }
        return l;
    }

    /** Avant la 3DS, une cartouche n'a qu'une langue : la même liste sert deux fois. */
    private static List<List<String>> nomsDs(RomHandler handler) {
        List<String> pokemon = new ArrayList<>(),
            talents = new ArrayList<>(),
            attaques = new ArrayList<>();
        for (Species espece : handler.getSpecies()) {
            poser(
                pokemon,
                espece == null ? 0 : espece.getNumber(),
                espece == null ? "" : minuscules(espece.getName())
            );
        }
        for (int i = 0; handler.generationOfPokemon() > 2 && i <= handler.highestAbilityIndex(); i++) {
            talents.add(gba(handler, handler.abilityName(i)));
        }
        for (Move attaque : handler.getMoves()) {
            poser(
                attaques,
                attaque == null ? 0 : attaque.number,
                attaque == null ? "" : gba(handler, attaque.name)
            );
        }
        return List.of(pokemon, pokemon, talents, talents, attaques, attaques);
    }

    /** Jusqu'à HeartGold, les noms sont tout en majuscules : TORTIPOUSS devient Tortipouss. */
    private static String minuscules(String s) {
        if (!s.equals(s.toUpperCase())) return s;
        StringBuilder sortie = new StringBuilder();
        boolean debut = true;
        for (char c : s.toCharArray()) {
            sortie.append(debut ? c : Character.toLowerCase(c));
            debut = !Character.isLetter(c) && c != '\'';
        }
        return sortie.toString();
    }

    private static final List<String> PETITS = List.of(
        "a",
        "à",
        "au",
        "aux",
        "d",
        "de",
        "des",
        "du",
        "en",
        "et",
        "l",
        "la",
        "le",
        "les",
        "sur",
        "of",
        "the"
    );

    /** Jusqu'à la GBA, tout est en majuscules : MOULIN À VENT devient Moulin à Vent. */
    static String gba(RomHandler handler, String brut) {
        // Sur Game Boy, FVX met entre crochets ce que le jeu écrit en un seul signe.
        String s = brut == null ? null : brut.replaceAll("\\[([^\\]]+)\\]", "$1");
        if (
            handler.generationOfPokemon() > 3 ||
            s == null ||
            !s.replace('é', 'É').equals(s.toUpperCase()) ||
            s.length() < 3
        ) return s;
        StringBuilder sortie = new StringBuilder();
        for (int i = 0; i < s.length(); ) {
            int j = i;
            while (j < s.length() && Character.isLetterOrDigit(s.charAt(j))) j++;
            if (j == i) {
                sortie.append(s.charAt(i++));
                continue;
            }
            String mot = s.substring(i, j).toLowerCase();
            sortie.append(
                i > 0 && PETITS.contains(mot) ? mot : Character.toUpperCase(mot.charAt(0)) + mot.substring(1)
            );
            i = j;
        }
        return sortie.toString();
    }

    private static void poser(List<String> l, int i, String s) {
        while (l.size() <= i) l.add("");
        l.set(i, s);
    }

    /** Jusqu'à la GBA, le jeu compte les objets dans son ordre à lui, et FVX dans celui des jeux suivants. */
    private static List<Item> objets(RomHandler handler) {
        List<Item> l = handler.getItems();
        int generation = handler.generationOfPokemon();
        if (generation > 3) return l;
        List<Item> r = new ArrayList<>();
        for (int i = 0; i < (generation == 3 ? 377 : 256); i++) {
            int n = i == 0 ? 0 : standard(generation, i);
            boolean vrai = generation > 1 || i <= DERNIER_ETAGE || i >= PREMIERE_CS;
            r.add(vrai && n < l.size() ? l.get(n) : null);
        }
        return r;
    }

    /** Entre les deux, la génération 1 n'a pas d'objet, et le nom lu ne veut rien dire. */
    private static final int DERNIER_ETAGE = 97;
    private static final int PREMIERE_CS = 196;

    private static int standard(int generation, int objet) {
        return switch (generation) {
            case 1 -> Gen1Constants.itemIDToStandard(objet);
            case 2 -> Gen2Constants.itemIDToStandard(objet);
            default -> Gen3Constants.itemIDToStandard(objet);
        };
    }

    /** PV, attaque, défense, att. spé., déf. spé., vitesse. La génération 1 n'a qu'un Spécial. */
    private static String statistiques(BaseStats stats) {
        boolean unSpecial = stats instanceof Gen1BaseStats;
        int attaque = unSpecial ? ((Gen1BaseStats) stats).getSpecial() : stats.getSpatk();
        int defense = unSpecial ? attaque : stats.getSpdef();
        return stats.getHp() + "," + stats.getAttack() + "," + stats.getDefense() + "," + attaque + "," +
            defense + "," + stats.getSpeed();
    }

    private static boolean ordreInterne(RomHandler handler) {
        return handler.generationOfPokemon() == 1 || handler.generationOfPokemon() == 3;
    }

    /** Le numéro du Pokédex de chaque espèce, dans l'ordre du jeu. */
    private static int[] internes(RomHandler handler) throws Exception {
        Field attribut =
            handler.generationOfPokemon() == 1
                ? Gen1RomHandler.class.getDeclaredField("pokeRBYToNumTable")
                : Gen3RomHandler.class.getDeclaredField("internalToPokedex");
        attribut.setAccessible(true);
        return (int[]) attribut.get(handler);
    }

    /**
     * Pour la banque, qui fait évoluer un Pokémon échangé : espèce, forme, objet tenu et talents. La fiche
     * ne les montre pas.
     */
    private static void echanges(PrintStream ecrit, Species espece) {
        List<String> trouvees = new ArrayList<>();
        for (Evolution evolution : espece.getEvolutionsFrom()) {
            String type = evolution.getType().name();
            if (!type.equals("TRADE") && !type.equals("TRADE_ITEM")) continue;
            Species vers = evolution.getTo();
            int objet = type.equals("TRADE") ? 0 : evolution.getExtraInfo();
            trouvees.add(
                "[" + vers.getBaseNumber() + "," + vers.getFormeNumber() + "," + objet + ",[" +
                    vers.getAbility1() + "," + vers.getAbility2() + "," + vers.getAbility3() + "]]"
            );
        }
        ecrit.print(",\"v\":[" + String.join(",", trouvees) + "]");
    }

    static void ecrire(RomHandler handler, String famille, String sortie, String finales) throws Exception {
        Places places = PLACES.get(famille);
        List<List<String>> noms = places == null ? nomsDs(handler) : noms3ds(handler, places);
        try (PrintStream ecrit = new PrintStream(sortie, "UTF-8")) {
            ecrit.print("{\"especes\":{");
            Map<Integer, List<MoveLearnt>> apprises = handler.getMovesLearnt();
            boolean suite = false;
            for (Species espece : handler.getSpeciesInclFormes()) {
                if (espece == null) continue;
                int n = espece.getBaseNumber(),
                    f = espece.getFormeNumber();
                BaseStats stats = espece.getBaseStats();
                ecrit.print(
                    (suite ? ",\n" : "\n") +
                        txt(f == 0 ? "" + n : n + "-" + f) +
                        ":{\"n\":[" +
                        txt(noms.get(0).get(n)) +
                        "," +
                        txt(noms.get(1).get(n)) +
                        "],\"t\":[" +
                        type(espece.getPrimaryType(false)) +
                        (espece.getSecondaryType(false) == null
                            ? ""
                            : "," + type(espece.getSecondaryType(false))) +
                        "]"
                );
                ecrit.print(
                    ",\"s\":[" +
                        statistiques(stats) +
                        "],\"l\":" +
                        (espece.isLegendary() ? 1 : 0)
                );
                // Jusqu'à la GBA, le jeu ne garde en mémoire ni le talent ni le sexe, seulement de quoi les
                // retrouver.
                if (handler.generationOfPokemon() < 4) {
                    ecrit.print(
                        ",\"k\":[" +
                            espece.getAbility1() +
                            "," +
                            espece.getAbility2() +
                            "],\"g\":" +
                            espece.getGenderRatio()
                    );
                }
                // Un hack a plus de 255 talents, et ses Pokémon n'en gardent que huit bits : de quoi retrouver
                // lequel c'est.
                if (famille.equals("bb2")) {
                    ecrit.print(
                        ",\"h\":[" +
                            espece.getAbility1() +
                            "," +
                            espece.getAbility2() +
                            "," +
                            espece.getAbility3() +
                            "]"
                    );
                }
                ecrit.print(",\"a\":[");
                String v = "";
                for (MoveLearnt apprise : apprises.getOrDefault(espece.getNumber(), List.of())) {
                    ecrit.print(v + "[" + apprise.level + "," + apprise.move + "]");
                    v = ",";
                }
                // Seulement la façon d'évoluer : l'espèce obtenue reste une surprise.
                ecrit.print("],\"e\":[");
                v = "";
                for (Evolution evolution : espece.getEvolutionsFrom()) {
                    ecrit.print(
                        v +
                            (evolution.getType().usesLevelThreshold()
                                ? "" + evolution.getExtraInfo()
                                : txt(evolution.getType().name()))
                    );
                    v = ",";
                }
                ecrit.print("]");
                echanges(ecrit, espece);
                ecrit.print("}");
                suite = true;
            }
            ecrit.print("},\n\"attaques\":{");
            suite = false;
            for (Move attaque : handler.getMoves()) {
                if (attaque == null) continue;
                ecrit.print(
                    (suite ? ",\n" : "\n") +
                        txt("" + attaque.number) +
                        ":[" +
                        txt(noms.get(4).get(attaque.number)) +
                        "," +
                        txt(noms.get(5).get(attaque.number)) +
                        "," +
                        type(attaque.type) +
                        "," +
                        txt(attaque.category.name()) +
                        "," +
                        attaque.power +
                        "," +
                        (int) Math.round(attaque.hitratio) +
                        "," +
                        attaque.pp +
                        "]"
                );
                suite = true;
            }
            ecrit.print("},\n\"talents\":[");
            for (int i = 0; i < noms.get(2).size(); i++) {
                ecrit.print(
                    (i == 0 ? "" : ",") + "[" + txt(noms.get(2).get(i)) + "," + txt(noms.get(3).get(i)) + "]"
                );
            }
            // Les trois starters, dans l'ordre du jeu. L'appli ne les nomme que si ce sont des favoris.
            ecrit.print("],\"starters\":[");
            suite = false;
            for (Species s : handler.getStarters()) {
                ecrit.print(
                    (suite ? "," : "") +
                        txt(
                            s.getFormeNumber() == 0
                                ? "" + s.getBaseNumber()
                                : s.getBaseNumber() + "-" + s.getFormeNumber()
                        )
                );
                suite = true;
            }
            if (places == null) {
                ecrit.print("],\"objets\":[");
                suite = false;
                for (Item objet : objets(handler)) {
                    ecrit.print((suite ? "," : "") + txt(objet == null ? "" : gba(handler, objet.getName())));
                    suite = true;
                }
            }
            if (ordreInterne(handler)) {
                ecrit.print("],\"internes\":[");
                suite = false;
                for (int n : internes(handler)) {
                    ecrit.print((suite ? "," : "") + n);
                    suite = true;
                }
            }
            ecrit.print("],\"finales\":" + Nuzlocke.equipes(handler, finales) + "}\n");
        }
    }
}
