# Montréal 3D

A 3D map of Montréal that you can walk and drive through in a browser: **[montreal3d.org](https://montreal3d.org/)**

[![Watch the trailer on YouTube](docs/trailer.webp)](https://youtu.be/Vl7otY5ERB8)

![Outside stairs on avenue Henri-Julien, in the map](docs/henri-julien.webp)

Roofs, streets, trees and terrain come from the city's open data. The fronts of homes are drawn from street photos on Mapillary, reviewed with Claude and ChatGPT. Where no photo shows a home, it borrows the front of a similar one, so some stairs on the map have never existed.

You can walk all over the island. Villeray, La Petite-Patrie and Le Plateau-Mont-Royal have detailed streets. [Start at métro Mont-Royal](https://montreal3d.org/?area=le-plateau-mont-royal-2&start=metro-mont-royal) or choose a different landmark from the menu. On the Plateau, 1,892 façades are drawn from photos so far.

> **En français.** Montréal 3D est une carte de la ville où l'on se promène à pied ou en voiture, dans le navigateur. Le code est ouvert et tout le monde peut aider : corriger un escalier, modéliser le Stade olympique ou bâtir son propre quartier. Pas besoin de savoir programmer : vous pouvez confier le travail à votre agent (Claude Code, Codex ou un autre), puis regarder le résultat et nous l'envoyer. Les documents sont en anglais, mais écrivez-nous en français si vous préférez.

## Send your agent

Most of this project was made by coding agents, with someone looking at the result and saying what was wrong with it. You can work the same way. Open your agent (Claude Code, Codex or another) in an empty folder and paste this, with your own wish at the end:

```text
Clone https://github.com/peich-technologies/montreal-3d and read README.md, AGENTS.md
and CONTRIBUTING.md before you do anything. Get the map running on this computer and
open it for me. Then do this:

<your wish>

When it works, open a pull request that says what you changed and what is still wrong.
```

Some wishes to start from:

- **Model something.** "Give the Olympic Stadium its leaning tower and its cables. Before you model anything, search the web for photos from every side, drawings and real dimensions, and show me what you found." That research makes the biggest difference to the result. The [list of landmarks](BACKLOG.md#island-landmarks) is waiting: the Biosphère, the Oratory, the Jacques-Cartier bridge, Farine Five Roses.
- **Add detail.** "Curved stairs should curve the way they do on avenue De Chateaubriand." "Dig the steps that lead down to basement doors."
- **Fix a bug.** "At this link a car drives through a bus stop. Find out why, and fix it everywhere it happens."
- **Work from photos.** "Compare the balconies on my street with the real ones and improve how the map draws them." This one needs a [Mapillary key](CONTRIBUTING.md#photos-from-mapillary), which is free. [From photo to model](neighbourhood/PHOTO-TO-MODEL.md) shows how to turn 360° photos into flat, measurable pictures of a front.
- **Build a neighbourhood.** The big one: days of work and a good part of a Claude plan. [NEIGHBOURHOOD.md](NEIGHBOURHOOD.md) has the whole path.

No idea? "Read BACKLOG.md and propose three things you could finish today."

## Run it yourself

You need git and [Node](https://nodejs.org) 22.18 or later. No account and no key.

```sh
git clone https://github.com/peich-technologies/montreal-3d && cd montreal-3d
./map.sh                 # downloads the finished map, about 270 MB
cd street && npm ci
npm run dev              # http://localhost:3000
```

The first view takes up to a minute. Your changes to the code show as you save.

## What is where

| Folder | What it does |
| --- | --- |
| `street/` | The viewer: a static Next.js page with three.js. It draws the homes, trees, cars and people. Its [README](street/README.md) explains the files |
| `neighbourhood/` | Python. Downloads the open data, works out the map and reads the photos |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to pick something, check it and send it |
| [AGENTS.md](AGENTS.md) | The rules, for people and agents. The first: repair the method, never one address |
| [LEARNINGS.md](LEARNINGS.md) | Every experiment, with what failed. Search it before you try an idea. Older entries mention files of the first pilot that are not here |
| [BACKLOG.md](BACKLOG.md), [ROADMAP.md](ROADMAP.md) | What comes next |

## Licence

The code is under the [MIT licence](LICENSE). The map data and the borrowed files keep their own: the drawings of homes are CC BY-SA 4.0, for example, and the surroundings come from OpenStreetMap. [DATA-LICENSES.md](DATA-LICENSES.md) says what you may do with each.

Thanks to the Ville de Montréal, the Gouvernement du Québec, the STM, the contributors of OpenStreetMap and the photographers of Mapillary.

Started by [Xavier Peich](https://github.com/xavierpeich) at Peich Technologies, in Villeray.
