// Le nom de chaque carte des jeux DS, lu dans la ROM du joueur. Les tables sont celles que FVX utilise pour nommer les rencontres.
import com.uprfvx.romio.romhandlers.AbstractDSRomHandler;
import com.uprfvx.romio.romhandlers.RomHandler;

import java.io.PrintStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;

final class Lieux {
    @SuppressWarnings("unchecked")
    private static List<String> textes(RomHandler h, int fichier) throws Exception {
        boolean quatre = h.generationOfPokemon() == 4;
        Method m = quatre ? h.getClass().getDeclaredMethod("getStrings", int.class) : h.getClass().getDeclaredMethod("getStrings", boolean.class, int.class);
        m.setAccessible(true);
        return (List<String>) (quatre ? m.invoke(h, fichier) : m.invoke(h, false, fichier));
    }

    private static byte[] table(RomHandler h, String chemin) throws Exception {
        if (h.generationOfPokemon() == 5) return ((AbstractDSRomHandler) h).readNARC(chemin).files.getFirst();
        Field f = AbstractDSRomHandler.class.getDeclaredField("arm9");
        f.setAccessible(true);
        return (byte[]) f.get(h);
    }

    private static int cartes(RomHandler h, String chemin, byte[] table) throws Exception {
        if (h.generationOfPokemon() == 5) return table.length / 48;
        Method m = AbstractDSRomHandler.class.getDeclaredMethod("readFile", String.class);
        m.setAccessible(true);
        return ((byte[]) m.invoke(h, chemin)).length / 16;
    }

    /** Un nom par carte, dans l'ordre du jeu. */
    static void ecrire(RomHandler h, String sortie) throws Exception {
        boolean quatre = h.generationOfPokemon() == 4;
        String chemin = (String) Monde.fiche(h, "getFile", "MapTableFile");
        byte[] table = table(h, chemin);
        List<String> noms = textes(h, (Integer) Monde.fiche(h, "getIntValue", "MapNamesTextOffset"));
        int debut = quatre ? (Integer) Monde.fiche(h, "getIntValue", "MapTableARM9Offset") : 0;
        boolean deux = quatre && (Integer) Monde.fiche(h, "getIntValue", "MapTableNameIndexSize") == 2;
        try (PrintStream o = new PrintStream(sortie, "UTF-8")) {
            o.print("[");
            for (int i = 0, n = cartes(h, chemin, table); i < n; i++) {
                int p = debut + (quatre ? i * 24 + 18 : i * 48 + 26);
                int nom = table[p] & 0xFF | (deux ? (table[p + 1] & 0xFF) << 8 : 0);
                o.print((i == 0 ? "" : ",\n") + Fiche.txt(nom < noms.size() ? noms.get(nom) : ""));
            }
            o.print("]\n");
        }
    }
}
