<img src="build/icon.png" width="96" alt="">

# Cartouche

Un menu de console pour Windows : tes jeux Pokémon 3DS, leurs runs randomisées et leurs sauvegardes au même endroit, à la manette ou au clavier.

- **Randomiser en un clic**, ou régler plus de 100 options : espèces, types, attaques, dresseurs, objets, dialogues mélangés, bâtiments mélangés.
- **Préréglages modifiables**, ou créés par toi, valables pour tous les jeux et échangeables avec un code. Le code ne contient que les réglages : chacun a sa propre run.
- **Nuzlocke** : limite de niveau avant chaque boss, calculée sur ta run, et Super Bonbons à volonté dans le sac.
- **IronMon** : les quatre niveaux du défi avec leurs réglages officiels, les règles sous les yeux, et une nouvelle tentative en quelques secondes.
- **Le jeu dans l'application** : Échap ouvre le menu de Cartouche par-dessus la partie.
- **Fiche du Pokémon** à côté du jeu : image 3D ou 2D, nature, objet, soins du sac, statistiques, attaques avec leur type. En combat, l'adversaire prend sa place, et elle se souvient de lui d'une rencontre à l'autre.
- **Image plus belle** : résolution jusqu'à x8, lissage des dessins et des contours.
- **Français ou anglais**, selon Windows ou au choix.
- **Touches au choix**, clavier et manette.
- **Mises à jour** depuis l'application.
- **Une run, un dossier** : les sauvegardes ne se mélangent jamais.
- **Pour les vidéos** : tentatives, chrono, morts, mode strict et affichage pour OBS.

Mode d'emploi : [docs/GUIDE.md](docs/GUIDE.md).

## Jeux

| Jeu | État |
| --- | --- |
| Ultra-Soleil, Y, Rubis Oméga | Essayés avec de vraies cartouches |
| Ultra-Lune, X, Saphir Alpha | Pris en charge, jamais essayés |
| Soleil, Lune | Pris en charge, jamais essayés, sans mélange des bâtiments, ni Super Bonbons, ni fiche de l'adversaire |

Aucun jeu n'est fourni. Il faut l'image déchiffrée de ta propre cartouche ; elle est seulement lue. Les logos, illustrations et modèles affichés viennent de cette image, sur ton PC : l'appli n'en contient aucun.

## Logiciels utilisés

Téléchargés au premier lancement depuis leurs dépôts officiels, et vérifiés :

- [Azahar](https://github.com/azahar-emu/azahar), émulateur, GPL-3.0
- [Universal Pokemon Randomizer FVX](https://github.com/upr-fvx/universal-pokemon-randomizer-fvx), GPL-3.0

Le mélange des bâtiments et des dialogues est propre à Cartouche.

## Remerciements

- IronMon est un défi créé par [iateyourpie](https://www.twitch.tv/iateyourpie). Règles : [valiant-code](https://gist.github.com/valiant-code/adb18d248fa0fae7da6b639e2ee8f9c1). Réglages par jeu : [UTDZac](https://gist.github.com/UTDZac/a147c497424dfbd537d8c4b0c22b5621).
- [Citra-Tracker-v2](https://github.com/kcblack42/Citra-Tracker-v2) de kcblack42 a aidé à trouver où les jeux rangent l'équipe et les combats en mémoire.
- [SPICA](https://github.com/gdkchan/SPICA) de gdkchan a permis de comprendre les modèles 3D des jeux.

## Compiler

Node 24 et un JDK 25 (dossier `.jdk` ou variable `CARTOUCHE_JDK`).

```
npm install
npm start          # lancer
npm test           # vérifier
npm run build:java # recompiler l'outil Java
npm run dist       # fabriquer l'installateur
npm run release -- minor "Ce qui change"  # nouvelle version, proposée par l'appli installée sur ce PC
npm run release -- envoyer                # la mettre en ligne sur GitHub
```

Licence GPL-3.0-or-later. Projet sans lien avec Nintendo, Game Freak ou The Pokémon Company.

Projet créé par Ismalav. Une IA a aidé à la création de l'application.
