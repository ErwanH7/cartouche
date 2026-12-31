// Les ROM hacks de Platine que FVX sait lire, à condition de lui dire où chercher : leurs scripts sont
// réécrits, et les Pokémon fixes n'y sont plus à la place d'origine. Repères : hacks_gen4.ini.
import com.uprfvx.romio.constants.Gen4Constants;
import com.uprfvx.romio.gamedata.Effectiveness;
import com.uprfvx.romio.gamedata.Type;
import com.uprfvx.romio.gamedata.TypeTable;
import com.uprfvx.romio.romhandlers.AbstractDSRomHandler;
import com.uprfvx.romio.romhandlers.Gen4RomHandler;
import com.uprfvx.romio.romhandlers.RomHandler;
import com.uprfvx.romio.romhandlers.romentries.Gen4RomEntry;
import com.uprfvx.romio.romhandlers.romentries.RomEntry;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

final class Hacks {

    /** Empreinte de l'en-tête (la même que dans rom.cjs) et nom dans hacks_gen4.ini. */
    private static final Map<String, String> CONNUS = Map.of(
        "09dc86af4de8cc55486fdefad5dfadf54967b038c8a93f54749fe25a6fab83db",
        "Renegade Platinum"
    );

    /** Des correctifs de FVX faits pour les scripts d'origine : ici, ils écriraient n'importe où. */
    private static final List<String> RETIRES = List.of(
        "NewRoamerSubroutineTweak",
        "NationalDexAtStartTweak",
        "FastDistortionWorldTweak"
    );

    private static final int FEE = 9;

    /** Renegade Platinum : les 18 types, dans l'overlay 21. FVX lit l'ancienne table, qui ne sert plus. */
    private static final int OVERLAY_TYPES = 21,
        TABLE_TYPES = 0x19200;

    /** À appeler avant d'ouvrir la ROM : FVX cherche le jeu par son code, que le hack partage avec Platine. */
    static void preparer(File rom) {
        try {
            String nom = CONNUS.get(empreinte(rom));
            if (nom == null) return;
            Field champ = Gen4RomHandler.class.getDeclaredField("roms");
            champ.setAccessible(true);
            Gen4RomEntry hack = lire(nom);
            List<Object> jeux = new ArrayList<>(List.of(hack));
            jeux.addAll((List<?>) champ.get(null));
            champ.set(null, jeux);
            Gen4Constants.typeTable[FEE] = Type.FAIRY;
        } catch (IOException | ReflectiveOperationException e) {
            throw new IllegalStateException("HACK", e);
        }
    }

    /** À appeler après l'ouverture : sans cette table, tout réglage qui regarde les types échoue sur la Fée. */
    static void completer(RomHandler handler) {
        if (Gen4Constants.typeTable[FEE] == null || !(handler instanceof Gen4RomHandler)) return;
        // Même en-tête, mais autre contenu : les reperes ne valent plus rien.
        if (!handler.isRomValid(null)) throw new IllegalStateException("HACK_MODIFIE");
        try {
            Method overlay = AbstractDSRomHandler.class.getDeclaredMethod("readOverlay", int.class);
            overlay.setAccessible(true);
            byte[] code = (byte[]) overlay.invoke(handler, OVERLAY_TYPES);
            TypeTable table = new TypeTable(Type.getAllTypes(6));
            int lus = 0;
            // 0xFE sépare les immunités que Clairvoyance retire, 0xFF finit la table.
            for (int i = TABLE_TYPES; code[i] != -1; i += 3) {
                if (code[i] == -2) continue;
                Type attaque = Gen4Constants.typeTable[code[i]],
                    defense = Gen4Constants.typeTable[code[i + 1]];
                table.setEffectiveness(attaque, defense, effet(code[i + 2]));
                lus++;
            }
            if (lus != 18 * 18) throw new IllegalStateException("TYPES " + lus);
            Field champ = Gen4RomHandler.class.getDeclaredField("typeTable");
            champ.setAccessible(true);
            champ.set(handler, table);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("HACK", e);
        }
    }

    private static Effectiveness effet(int valeur) {
        return switch (valeur) {
            case 20 -> Effectiveness.DOUBLE;
            case 10 -> Effectiveness.NEUTRAL;
            case 5 -> Effectiveness.HALF;
            case 0 -> Effectiveness.ZERO;
            default -> throw new IllegalStateException("TYPES");
        };
    }

    private static Gen4RomEntry lire(String nom) throws IOException, ReflectiveOperationException {
        // « CopyFrom » ne voit que les jeux de la même lecture.
        String reperes = texte("gen4_offsets.ini") + "\n" + texte("hacks_gen4.ini");
        for (Gen4RomEntry jeu : Gen4RomEntry.READER.readFromString(reperes)) {
            if (!jeu.getName().equals(nom)) continue;
            Field champ = RomEntry.class.getDeclaredField("tweakFiles");
            champ.setAccessible(true);
            ((Map<?, ?>) champ.get(jeu)).keySet().removeAll(RETIRES);
            return jeu;
        }
        throw new IOException(nom);
    }

    private static String texte(String fichier) throws IOException {
        try (InputStream flux = Hacks.class.getResourceAsStream("/com/uprfvx/romio/romentries/" + fichier)) {
            if (flux == null) throw new IOException(fichier);
            return new String(flux.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static String empreinte(File rom) throws IOException {
        byte[] tete = new byte[0x200];
        try (RandomAccessFile f = new RandomAccessFile(rom, "r")) {
            if (f.length() < tete.length) return "";
            f.readFully(tete);
        }
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(tete));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }
}
