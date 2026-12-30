// Fabrique le Pokémon offert avec une mise à jour, au format GBA, pour electron/lib/cadeaux.json.
// Usage : dotnet run --project scripts/cadeau -- <espèce> <niveau> <objet> <attaques> <numéro d'ID> [shiny]
// Exemple, le Zigzaton de la 1.16.0 : 263 5 168 33,45,39 1160 shiny
using PKHeX.Core;

// Les jeux GBA s'arrêtent à sept lettres : « Cartouche » n'y tient pas.
const string Dresseur = "CRTOUCH";
const byte Evenement = 255;
const int IvDesCadeaux = 25;

var espece = ushort.Parse(args[0]);
var niveau = byte.Parse(args[1]);
var objet = int.Parse(args[2]);
var attaques = args[3].Split(',').Select(ushort.Parse).ToArray();
var numero = ushort.Parse(args[4]);
var shiny = args.Contains("shiny");

var personnalite = Util.Rand32();
Console.WriteLine($"fr : {Octets(LanguageID.French)}");
Console.WriteLine($"en : {Octets(LanguageID.English)}");

string Octets(LanguageID langue)
{
    var pk = new PK3
    {
        Species = espece,
        PID = personnalite,
        Language = (int)langue,
        OriginalTrainerName = Dresseur,
        TID16 = numero,
        Version = GameVersion.S,
        Ball = (byte)Ball.Poke,
        MetLocation = Evenement,
        MetLevel = niveau,
        HeldItem = objet,
        // Aucune capture ne donne cette marque ni ce ruban.
        FatefulEncounter = true,
        RibbonNational = true,
    };
    pk.SID16 = SecretPour(shiny);
    pk.CurrentLevel = niveau;
    pk.OriginalTrainerFriendship = pk.PersonalInfo.BaseFriendship;
    pk.Nickname = SpeciesName.GetSpeciesNameGeneration(espece, (int)langue, 3);
    pk.SetIVs([IvDesCadeaux, IvDesCadeaux, IvDesCadeaux, IvDesCadeaux, IvDesCadeaux, IvDesCadeaux]);
    pk.RefreshAbility((int)(personnalite & 1));
    pk.SetMoves(attaques);
    pk.RefreshChecksum();
    var octets = new byte[pk.SIZE_STORED];
    pk.WriteDecryptedDataStored(octets);
    return Convert.ToBase64String(octets);
}

ushort SecretPour(bool brillant)
{
    var secret = (ushort)(numero ^ (personnalite >> 16) ^ (personnalite & 0xFFFF));
    return brillant ? secret : (ushort)~secret;
}
