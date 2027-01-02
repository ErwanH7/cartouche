<p align="center"><b>English</b> | <a href="README.fr.md">Français</a></p>

<p align="center"><img src="build/icon.png" width="96" alt=""></p>

<h1 align="center">Cartouche</h1>

<p align="center">Your Pokémon 3DS, DS and GBA games in a console-style menu, on Windows and Linux.<br>A randomized run in one click, IronMon with its tracker next to the game, on a controller or keyboard.</p>

<p align="center"><a href="https://discord.gg/yXTdvHwZBx"><b>Join the Discord</b></a></p>

> [!IMPORTANT]
> **Cartouche does not include any game or ROM, and never will.** You need a copy of a game you own. Please don't ask for ROMs or links here.

![Cartouche home screen, Purple Night theme](docs/en/accueil.jpg)

| In game | In battle |
| --- | --- |
| ![The game with the Pokémon tracker](docs/en/partie.jpg) | ![A battle with the opponent's tracker](docs/en/combat.jpg) |
| **New game** | **The menu, with the rules** |
| ![The New game screen](docs/en/randomiser.jpg) | ![The in-game menu](docs/en/menu.jpg) |

## Install

1. Download `Installer-Cartouche` from the [latest release](https://github.com/Ismalav/cartouche/releases/latest) and open it.
2. If Windows says "Windows protected your PC", click "More info", then "Run anyway". The app is not signed.
3. Choose the folder where you keep your games. Everything else installs itself.

**On Linux**, download `Cartouche-….AppImage` from the same page instead. Right-click it, open "Properties", allow running it as a program, then open it. There is nothing to install.

The app is in English unless your system is in French. You can change it in Options.

Accepted files: `.gb` and `.gbc` for Game Boy and Game Boy Color, `.gba` for Game Boy Advance, `.nds` for DS, decrypted `.3ds`, `.cci` or `.cxi` for 3DS. They are only read, never modified.

## What Cartouche does

- **One folder, all your games.** Cartouche looks through subfolders and sorts what it finds by console. A game only shows up if its ROM is there.
- **The original game or a randomized one.** Vanilla to play without changing anything. Otherwise Light, Nuzlocke, Hardcore, Chaos or IronMon. More than 100 settings sit behind "Detailed settings": species, types, moves, trainers, items, dialogue, buildings, shiny rate.
- **Your own presets.** Edit ours or create yours. A code sends them to a friend: same settings, but each player gets their own run.
- **The game inside the app.** Esc opens the menu over the game: saves, speed, sound, new attempt.
- **DS and GBA games on a big screen.** The console's own picture, or a single wide one. There, the music keeps its pace when you speed up.
- **Pick your picture.** The console's own, or sharper and smoothed. Each game has its own setting, which you can change mid-game.
- **Tidy runs.** Each run has its own folder. Saves never mix.
- **Your old saves.** Import them from another emulator and pick up where you left off.
- **3DS mods.** Add your own when you create a game.
- **A bank.** See the Pokémon from all your games, keep the ones you want in separate boxes, and send them to a game of the same generation or newer. The save is backed up before each transfer.
- **Events from back in the day.** More than 1,100 Pokémon given away by Nintendo, from Ruby to Ultra Moon, ready to take in your bank. The items too: Tri-Pass, Eon Ticket, Azure Flute… so you can go and catch the Pokémon in the game.
- **Trades with nobody.** A Link Cable to evolve Kadabra or Haunter, and Rare Candies if you want some.
- **Gifts.** Some updates give you a Pokémon, as a tribute to the distributions of old.
- **Online.** Trade Pokémon from your bank with a friend, using a code. No account, no server: your two PCs talk directly.
- **A real Nuzlocke.** A Pokémon that dies stays down, even after healing.
- **Made for videos.** Attempts, timer, deaths, strict mode, and an OBS overlay.
- **Your way.** Three themes with your own colors, or your own written in CSS (a New Year theme is there as an example), Discord status, English or French, custom controls. Useful buttons are always shown at the bottom of each menu.

| Console theme | Pixel theme |
| --- | --- |
| ![Home screen, Console theme](docs/en/accueil-console.jpg) | ![Home screen, Pixel theme](docs/en/accueil-pixel.jpg) |

## IronMon

Almost everything is random, opponents are much stronger and death is permanent. Cartouche uses the community settings for each game and shows the rules while you play.

| Difficulty | In short |
| --- | --- |
| Standard | One catch per route, death is permanent |
| Ultimate | 6 Pokémon for the whole run, no leaving a gym once inside |
| Kaizo | One Pokémon at a time, no wild K.O.s |
| Survival | Kaizo, with 10 Pokémon Center heals in total |

- **The tracker** follows the layout of Ironmon-Tracker, the original IronMon tracker, for GBA, DS and 3DS games: stats, nature, ability, item, heals in the bag, moves and badges. It also has your location, the wild Pokémon you have seen there, your favorites and your notes. In battle, the opponent takes its place, with its moves as they are revealed. Click a Pokémon or a move for details.
- **Soul Link** is played by two to four players, each on their own PC. In the game menu, one player creates a room and gives the code to the others. Pokémon caught in the same area are linked, and Cartouche warns you when a link faints. Next to the game, you see where the other player is, who they are fighting and their party; hovering a linked Pokémon shows its IVs. Messages go through [ntfy.sh](https://ntfy.sh), encrypted with the room code. In a Nuzlocke (DS games), only the first encounter in each area counts, caught or missed: extra catches and lost ones stay at 0 HP.
- **Your favorites**: 4 to 7 depending on the game, with only one legendary. If one of them is offered as a starter, Cartouche tells you. Otherwise the pick is random, with no spoilers.
- **Rules closely followed**: Center heals counted in Survival, a warning if an ability or a Pokémon is banned, links to the official rules.
- **Your statistics**: attempts, play time, deaths and longest run, on their own page.
- **Achievements** for every game: gym leaders, League, team, battles, IronMon. They stay on your PC, need no account, and work with randomized games too.
- **A new attempt** in seconds. The next one is prepared while you play.

![Choosing favorites](docs/en/favoris.jpg)

## Games

| Game | Status |
| --- | --- |
| **3DS**: Sun, Ultra Sun, Y, Omega Ruby | Tested |
| **3DS**: Moon, Ultra Moon, X, Alpha Sapphire | Should work, not tested yet |
| **DS**: Platinum, Black, Black 2 | Tested |
| **DS**: Diamond, Pearl, HeartGold, SoulSilver, White, White 2 | Should work, not tested yet |
| **GBA**: Emerald, FireRed | Tested |
| **GBA**: Ruby, Sapphire, LeafGreen | Should work, not tested yet |
| **ROM hacks**: Boundless Black 2, Renegade Platinum, Blaze Black 2 Redux, Emerald Legacy, Inclement Emerald, SoulGold, Wishes of Tomorrow, Radical Red | Tested, with randomizer, tracker and bank |
| Other GBA, DS and 3DS **ROM hacks and fangames** | Played as is, without the randomizer ("free game") |
| **Game Boy Color**: Gold | Tested |
| **Game Boy Color**: Silver, Crystal | Should work, not tested yet |
| **Game Boy**: Red | Tested |
| **Game Boy**: Blue, Yellow | Should work, not tested yet |
| Switch | Recognized and sorted in the menu, not playable yet |

On Game Boy and Game Boy Color, randomizing, saves and achievements work. There is no IronMon, tracker or bank.
