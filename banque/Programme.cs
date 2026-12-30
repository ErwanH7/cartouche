// Lit les Pokémon des sauvegardes pour la banque de Cartouche. La demande arrive en JSON sur l'entrée
// standard, la réponse part en JSON sur la sortie standard.
using System.Text.Json;
using Cartouche.Banque;

using var entree = Console.OpenStandardInput();
using var sortie = Console.OpenStandardOutput();

var demande = JsonSerializer.Deserialize(entree, Format.Default.Demande)!;
var lecteur = new Lecteur(demande.Langue);
var reponse = new Reponse(
    demande.Sauvegardes.Select(lecteur.Lire).ToList(),
    demande.Pokemon.ToDictionary(p => p.Id, lecteur.Decrire),
    lecteur.Talents,
    demande.Imports?.Select(lecteur.Importer).ToList() ?? [],
    demande.Envoi is null ? null : Ecrivain.Envoyer(demande.Envoi)
);
JsonSerializer.Serialize(sortie, reponse, Format.Default.Reponse);
