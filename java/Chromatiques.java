// Le taux de Pokémon chromatiques (shiny), que FVX ne sait pas changer.
// Le jeu mélange le numéro du Pokémon et celui de son dresseur en un nombre de 0 à 65535 : le Pokémon est chromatique
// sous une limite, 8 sur DS et 16 sur 3DS. Une seule fonction le décide dans chaque jeu.
import com.uprfvx.romio.romhandlers.RomHandler;

import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.HexFormat;

final class Chromatiques {
    private static final String DS = "0a041940034000041b0c000c090c5840120c48405040082801d2";
    private static final String TROIS_DS = "7030ffe6200823e07120ffe6210820e0020020e0100050e30100a0330000a0231eff2fe1";

    /** À appeler avant FVX : il garde le code du jeu en mémoire et l'enregistre avec ses propres changements. */
    static String changer(RomHandler h, String taux) throws Exception {
        if (taux.equals("origine")) return "";
        int limite = 65536 / Integer.parseInt(taux), bits = Integer.numberOfTrailingZeros(limite);
        // Jamais « toujours » : les jeux DS retirent certains Pokémon tant qu'ils sont chromatiques, sans fin possible.
        if (Integer.bitCount(limite) != 1 || limite > 32768) throw new IllegalArgumentException("chromatiques : " + taux);
        boolean ds = h.generationOfPokemon() < 6;
        byte[] code = code(h, ds ? "arm9" : "code");
        int place = chercher(code, HexFormat.of().parseHex(ds ? DS : TROIS_DS));
        if (ds) thumb(code, place, bits); else arm(code, place + 20, bits);
        return "\n--Pokémon chromatiques--\n1 sur " + taux + "\n";
    }

    /** Une comparaison Thumb s'arrête à 255. On garde donc les bits au-dessus de la limite, et on demande s'ils sont tous nuls. */
    private static void thumb(byte[] code, int place, int bits) {
        int rien = 0x46C0;
        int[] suite = {
            0x4048,                     // eors r0, r1
            0x0401,                     // lsls r1, r0, #16
            0x4048,                     // eors r0, r1
            0x0800 | (16 + bits) << 6,  // lsrs r0, r0, #16 + bits
            rien, rien, rien, rien, rien, rien, rien,
            0x2800,                     // cmp r0, #0
            0xD101,                     // bne : pas chromatique
        };
        for (int i = 0; i < suite.length; i++) {
            code[place + 2 * i] = (byte) suite[i];
            code[place + 2 * i + 1] = (byte) (suite[i] >> 8);
        }
    }

    /** cmp r0, #limite. En ARM, une valeur s'écrit sur 8 bits avec une rotation paire vers la droite. */
    private static void arm(byte[] code, int place, int bits) {
        code[place] = (byte) (1 << (bits & 1));
        code[place + 1] = (byte) ((32 - (bits & ~1)) / 2);
    }

    private static int chercher(byte[] code, byte[] motif) {
        int trouve = -1;
        for (int i = 0; i + motif.length <= code.length; i += 2) {
            if (code[i] != motif[0] || !Arrays.equals(code, i, i + motif.length, motif, 0, motif.length)) continue;
            if (trouve >= 0) throw new IllegalStateException("CHROMATIQUES_INTROUVABLE");
            trouve = i;
        }
        if (trouve < 0) throw new IllegalStateException("CHROMATIQUES_INTROUVABLE");
        return trouve;
    }

    private static byte[] code(RomHandler h, String champ) throws Exception {
        for (Class<?> c = h.getClass(); c != null; c = c.getSuperclass())
            for (Field f : c.getDeclaredFields())
                if (f.getName().equals(champ)) { f.setAccessible(true); return (byte[]) f.get(h); }
        throw new NoSuchFieldException(champ);
    }
}
