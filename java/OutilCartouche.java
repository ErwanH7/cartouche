// Petit outil d'appoint de Cartouche (GPL-3.0-or-later).
// Il appelle les classes publiques d'UPR FVX, sans modifier FVX. La ligne de commande de FVX 1.6.3 ne
// convient pas : elle n'appelle jamais RomOpener.setExtraMemoryAvailable et refuse donc tous les jeux 3DS.
//   verifier <rom>                      : ouvrir la ROM avec FVX et dire si elle est exploitable
//   reglages <sortie.rnqs> cle=valeur…  : écrire un fichier de réglages FVX
//   randomiser <rom> <sortie> <reglages.rnqs> <seed> [portes=… dialogues=… chromatiques=… boss=… famille=… fiche=…] : créer le mod LayeredFS et <sortie>.log
//   fiche <rom> <famille> <sortie.json> : écrire les données d'origine pour la fiche du Pokémon
//   lieux <rom> <famille> <sortie.json>  : écrire le nom de chaque carte
//   dessins <rom> <dossier> <numero-forme> : écrire les dessins des Pokémon d'un jeu DS, et un grand pour l'accueil
//   image <rom> <sortie.png> <garc> <fichier> <position> : tirer une image de la ROM
import com.uprfvx.random.GameRandomizer;
import com.uprfvx.random.Settings;
import com.uprfvx.romio.MiscTweak;
import com.uprfvx.romio.gamedata.BattleStyle;
import com.uprfvx.romio.gamedata.ExpCurve;
import com.uprfvx.romio.gamedata.Species;
import com.uprfvx.romio.romhandlers.AbstractDSRomHandler.DSPokemonImageGetter;
import com.uprfvx.romio.romhandlers.RomHandler;
import com.uprfvx.romio.romio.RomOpener;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.awt.image.BufferedImage;
import java.lang.reflect.Method;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Map;
import java.util.ResourceBundle;
import javax.imageio.ImageIO;

public class OutilCartouche {
    public static void main(String[] a) throws Exception {
        if (a.length >= 2 && a[0].equals("verifier")) verifier(a[1]);
        else if (a.length >= 2 && a[0].equals("reglages")) reglages(a);
        else if (a.length >= 5 && a[0].equals("randomiser")) randomiser(a);
        else if (a.length == 4 && a[0].equals("fiche")) fiche(a[1], a[2], a[3]);
        else if (a.length == 4 && a[0].equals("lieux")) lieux(a[1], a[2], a[3]);
        else if (a.length == 4 && a[0].equals("dessins")) dessins(a[1], new File(a[2]), a[3]);
        else if (a.length == 6 && a[0].equals("image")) image(a[1], a[2], a[3], Integer.parseInt(a[4]), Integer.parseInt(a[5]));
        else { System.out.println("ERREUR=USAGE"); System.exit(2); }
        System.exit(0);
    }

    private static RomOpener.Results ouvrir(String chemin) {
        RomOpener o = new RomOpener();
        // Cartouche lance toujours Java avec -Xmx4608M, comme le lanceur officiel de FVX.
        o.setExtraMemoryAvailable(true);
        return o.openRomFile(new File(chemin));
    }

    /** Même déroulement que CliRandomizer dans FVX. */
    private static void randomiser(String[] a) throws Exception {
        String rom = a[1], sortie = a[2], reglages = a[3]; long seed = Long.parseLong(a[4]);
        Map<String, String> monde = lire(a, 5);
        RomOpener.Results r = ouvrir(rom);
        if (!r.wasOpeningSuccessful()) { System.out.println("ERREUR=" + r.getFailType()); return; }
        Settings s;
        try (FileInputStream f = new FileInputStream(reglages)) { s = Settings.readFromFileFormat(f); }
        String demande = s.toString();
        s.tweakForRom(r.getRomHandler());
        if (!demande.equals(s.toString())) System.out.println("AJUSTE=" + demande + " -> " + s);
        // Un jeu 3DS donne un dossier de fichiers changés, un jeu DS une ROM entière. L'original n'est jamais touché.
        boolean ds = r.getRomHandler().generationOfPokemon() < 6;
        // Avant FVX : il enregistre ensuite tout le monde avec ses propres changements.
        String resume = ds ? "" : Monde.portes(r.getRomHandler(), monde.getOrDefault("portes", "origine"), seed) + Monde.dialogues(r.getRomHandler(), monde.getOrDefault("dialogues", "origine"), seed);
        RomHandler rh = r.getRomHandler();
        resume += Chromatiques.changer(rh, monde.getOrDefault("chromatiques", "origine"));
        ResourceBundle textes = textes();
        try (PrintStream log = new PrintStream(new FileOutputStream(sortie + ".log"), false, "UTF-8")) {
            GameRandomizer.Results res = new GameRandomizer(s, null, rh, textes, !ds).randomize(sortie, log, seed);
            // FVX garde ses erreurs dans le résultat au lieu de les lever.
            if (!res.wasSaveSuccessful()) throw res.getException();
            if (!res.wasLogSuccessful()) throw res.getLogException();
            log.print(resume);
        }
        if (monde.containsKey("famille")) Fiche.ecrire(r.getRomHandler(), monde.get("famille"), monde.get("fiche"));
        if (monde.containsKey("boss")) System.out.println("NIVEAUX=" + Nuzlocke.niveaux(r.getRomHandler(), monde.get("boss")));
        System.out.println("RANDOMISE=" + seed);
    }

    /** Les textes de FVX, avec un nom pour EvolutionType.NONE : il manque dans FVX 1.6.3, et le journal de Soleil s'arrête dessus. */
    private static ResourceBundle textes() {
        ResourceBundle fvx = ResourceBundle.getBundle("com/uprfvx/random/gui/Bundle");
        return new ResourceBundle() {
            { setParent(fvx); }
            @Override protected Object handleGetObject(String cle) { return cle.equals("Log.pe.NONE") ? "None" : null; }
            @Override public Enumeration<String> getKeys() { return fvx.getKeys(); }
        };
    }

    private static void verifier(String chemin) {
        RomOpener.Results r = ouvrir(chemin);
        if (!r.wasOpeningSuccessful()) { System.out.println("ERREUR=" + r.getFailType()); return; }
        RomHandler rh = r.getRomHandler();
        System.out.println("NOM=" + rh.getROMName());
        System.out.println("GENERATION=" + rh.generationOfPokemon());
        System.out.println("INTACTE=" + rh.isRomValid(null));
    }

    private static void fiche(String rom, String famille, String sortie) throws Exception {
        RomOpener.Results r = ouvrir(rom);
        if (!r.wasOpeningSuccessful()) { System.out.println("ERREUR=" + r.getFailType()); return; }
        Fiche.ecrire(r.getRomHandler(), famille, sortie);
        System.out.println("FICHE=" + sortie);
    }

    private static void lieux(String rom, String famille, String sortie) throws Exception {
        RomOpener.Results r = ouvrir(rom);
        if (!r.wasOpeningSuccessful()) { System.out.println("ERREUR=" + r.getFailType()); return; }
        Lieux.ecrire(r.getRomHandler(), famille, sortie);
        System.out.println("LIEUX=" + sortie);
    }

    private static Map<String, String> lire(String[] a, int debut) {
        Map<String, String> o = new HashMap<>();
        for (int i = debut; i < a.length; i++) { String[] kv = a[i].split("=", 2); o.put(kv[0], kv[1]); }
        return o;
    }

    private static void reglages(String[] a) throws Exception {
        Settings s = construire(lire(a, 2));
        // Mêmes octets relus = mêmes réglages : on contrôle avant de rendre la main.
        try (FileOutputStream f = new FileOutputStream(a[1])) { s.writeToFileFormat(f); }
        try (FileInputStream f = new FileInputStream(a[1])) {
            if (!Settings.readFromFileFormat(f).toString().equals(s.toString())) {
                System.out.println("ERREUR=RELECTURE");
                System.exit(1);
            }
        }
        System.out.println("REGLAGES=" + s);
    }

    /** Applique « Reglage=valeur » en appelant Settings.setReglage. Un nom ou une valeur inconnus arrêtent tout. */
    private static Settings construire(Map<String, String> o) throws Exception {
        Settings s = new Settings();
        s.setRomName("Cartouche");
        // Obligatoire pour écrire le fichier ; sans effet tant que les courbes ne sont pas uniformisées.
        s.setSelectedEXPCurve(ExpCurve.MEDIUM_FAST);
        s.setTrainersBlockEarlyWonderGuard(true);
        int bidouilles = 0;
        for (Map.Entry<String, String> e : o.entrySet()) {
            if (e.getKey().startsWith("tweak:")) { bidouilles |= ((MiscTweak) MiscTweak.class.getField(e.getKey().substring(6)).get(null)).getValue(); continue; }
            if (e.getKey().equals("BattleStyle")) { String[] v = e.getValue().split(":"); s.setBattleStyle(new BattleStyle(BattleStyle.Modification.valueOf(v[0]), BattleStyle.Style.valueOf(v[1]))); continue; }
            Method m = null;
            for (Method x : Settings.class.getMethods())
                if (x.getName().equals("set" + e.getKey()) && x.getParameterCount() == 1 && !x.getParameterTypes()[0].isArray()) m = x;
            if (m == null) throw new IllegalArgumentException("Réglage inconnu : " + e.getKey());
            Class<?> t = m.getParameterTypes()[0]; String v = e.getValue();
            if (t == boolean.class) m.invoke(s, Boolean.parseBoolean(v));
            else if (t == int.class) m.invoke(s, Integer.parseInt(v));
            else { Object c = null; for (Object k : t.getEnumConstants()) if (((Enum<?>) k).name().equals(v)) c = k; if (c == null) throw new IllegalArgumentException(e.getKey() + " : " + v); m.invoke(s, c); }
        }
        s.setCurrentMiscTweaks(bidouilles);
        return s;
    }

    /** Le dessin de face de chaque Pokémon, sans les bords vides : espece-forme-femelle-brillant.png. Le Pokémon de l'accueil est aussi agrandi huit fois. */
    private static void dessins(String rom, File dossier, String heros) throws Exception {
        RomOpener.Results r = ouvrir(rom);
        if (!r.wasOpeningSuccessful()) { System.out.println("ERREUR=" + r.getFailType()); return; }
        RomHandler rh = r.getRomHandler(); dossier.mkdirs(); int n = 0;
        for (Species s : rh.getSpecies()) {
            if (s == null) continue;
            DSPokemonImageGetter g = (DSPokemonImageGetter) rh.createPokemonImageGetter(s);
            for (int forme = 0; forme < g.getGraphicalFormeAmount(); forme++) for (int f = 0; f < 2; f++) for (int b = 0; b < 2; b++) try {
                g.setGraphicalForme(forme).setShiny(b == 1).setTransparentBackground(true);
                if (f == 1 && !g.hasGenderedImages()) continue;
                BufferedImage im = rogner(g.setGender(f == 1 ? DSPokemonImageGetter.FEMALE : DSPokemonImageGetter.MALE).get()); if (im == null) continue;
                ImageIO.write(im, "png", new File(dossier, s.getNumber() + "-" + forme + "-" + f + "-" + b + ".png")); n++;
                if (f + b == 0 && heros.equals(s.getNumber() + "-" + forme)) ImageIO.write(grandir(im, 8), "png", new File(dossier, heros + "-0-0-grand.png"));
            } catch (RuntimeException e) { System.out.println("ABSENT=" + s.getNumber() + "-" + forme + " " + e); }
        }
        System.out.println("DESSINS=" + n);
    }
    private static BufferedImage grandir(BufferedImage im, int k) {
        BufferedImage r = new BufferedImage(im.getWidth() * k, im.getHeight() * k, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < r.getHeight(); y++) for (int x = 0; x < r.getWidth(); x++) r.setRGB(x, y, im.getRGB(x / k, y / k));
        return r;
    }
    /** Enlève les bords vides, ou rend null si l'image est vide. */
    private static BufferedImage rogner(BufferedImage im) {
        int x0 = im.getWidth(), y0 = im.getHeight(), x1 = -1, y1 = -1;
        for (int y = 0; y < im.getHeight(); y++) for (int x = 0; x < im.getWidth(); x++) if ((im.getRGB(x, y) >>> 24) > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        return x1 < 0 ? null : im.getSubimage(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }

    /** Image de la ROM du joueur, gardée sur son PC. Rien n'est livré avec l'appli. */
    private static void image(String rom, String sortie, String garc, int fichier, int pied) throws Exception {
        RomOpener.Results r = ouvrir(rom);
        if (!r.wasOpeningSuccessful()) { System.out.println("ERREUR=" + r.getFailType()); return; }
        byte[] b = Monde.garc(r.getRomHandler(), garc, false).getFile(fichier);
        if (pied + 0x28 > b.length || (b[pied] != 'F' && b[pied] != 'C') || b[pied + 1] != 'L') { System.out.println("ERREUR=IMAGE"); return; }
        BufferedImage im = Texture.lire(b, pied);
        im = rogner(im); if (im == null) { System.out.println("ERREUR=IMAGE"); return; }
        ImageIO.write(im, "png", new File(sortie));
        System.out.println("IMAGE=" + sortie);
    }
}
