# Stade olympique

Le Stade olympique et la Tour de Montréal, tels qu’ils seront en 2028, une fois la troisième toiture terminée. Les liens de cadrage ci-dessous permettent de comparer le modèle aux photos.

## Which state

The fabric roof, its 26 cables and the concrete technical ring came down from 2024. The new steel roof was [lifted in November 2026](https://toiture.parcolympique.qc.ca/2026/11/de-la-grande-visite-au-parc-olympique-pour-souligner-la-fin-du-levage-de-la-toiture-du-stade/). The ring of glass around it follows in 2027 and the site closes in 2028. The model shows the finished roof. Until then the real one has an open gap where the model has glass, a dark roof with scaffolding, and lifting towers inside.

## Sources and scale

- **Concrete.** The [aerial laser scan of 2015](https://donnees.montreal.ca/dataset/lidar-aerien-2015) (Ville de Montréal, CC BY 4.0, square 300-5046) has 3.4 million points on the site. The axis, the 17 pairs of ribs with their curves, the sections of the tower every six to ten metres, the shells at its foot and the levels of the ground were measured in it. Most eastern and western ribs agree to about 0.3 m. `stade.ts` keeps the measurements as short tables.
- **Dimensions.** The [Parc olympique](https://parcolympique.qc.ca/en/about-the-olympic-park/montreal-an-olympic-city/data-and-statistics/) gives the tower 165 m above the ground and 190 m above the sea, the technical ring 175 by 104 m, and the niche 35 m along the slope and 9.1 to 17.9 m across. The [description of the structure](https://toiture.parcolympique.qc.ca/wp-content/uploads/2025/01/Annexe-2-Appel-de-qualification-RA%C2%A9gie-des-installations-olympiques.pdf) counts 34 free ribs and four short ones on the tower.
- **New roof.** The [announcement of the lift](https://toiture.parcolympique.qc.ca/2026/11/un-jalon-historique-pour-le-stade-olympique-le-levage-de-la-nouvelle-toiture-est-amorce/) says 60 by 150 m, 55 m up. A photo from straight above, whose camera was worked out from the measured ribs, shows about 82 m instead of 60, and that is what the model has. The 24 anchors of the cables and the two struts come from the same photo. [Canam](https://www.canam.com/blogue/les-defis-techniques-de-la-nouvelle-toiture-du-stade-olympique-de-montreal/) gives 1,020 panes over 81,000 square feet. The glass in the model measures 6,900 m², 9% less, so its outline is a little off somewhere. The membrane is [white](https://www.sbp.de/en/project/montreal-olympic-stadium-roof-renewal/).
- **Photographs compared.** [From the east, 2026](https://commons.wikimedia.org/wiki/File:Stade_olympique_Montréal_2026.jpg), [on foot from the south-west, 2022](https://commons.wikimedia.org/wiki/File:Stade_Olympique_Montréal_11.jpg), [a rib in a sectional model](https://commons.wikimedia.org/wiki/File:Stade_Olympique_Montreal_Structure_Coupe.jpg), [behind the tower at night, 2009](https://commons.wikimedia.org/wiki/File:Le_Stade_Olympique_de_Montréal_Nuit_Arriere.jpg), and the [pictures of the works](https://toiture.parcolympique.qc.ca/le-chantier-galerie-photos/) from above, from the north-east and at night, October to December 2026.

## What is estimated

- The height of the new roof over the ring (6.8 m), its rise towards the middle (2.6 m), the pattern of the panes (68 beams, three rows of steel) and the shelters of the cable anchors.
- The green roof up to the ring. In December 2026 that strip was still being rebuilt, and no published colour was found.
- The window band, the lips above it and the underside of the bowl, taken from photos.
- Which windows are lit at night. The interior is not modelled, and the glass is opaque.
- The tower reopens in 2027 with a glass funicular and a terrace on its roof. The model has the rails and a parapet.

## Reproduce the views

Append a query to the root URL.

| View | Query |
| --- | --- |
| From the north-east | `?at=5411,-1454,577,2.359,1.15&clock=off&hour=13` |
| From the east | `?at=5440,-1500,900,1.327,1.32&clock=off&hour=13` |
| From above | `?at=5465,-1449,215,1.765,0.05&clock=off&hour=13` |
| The foot of the ribs | `?at=5420,-1310,90,0.2,1.35&clock=off&hour=13` |
| The shells and the offices | `?at=5530,-1600,190,2.2,1.2&clock=off&hour=13` |
| At night | `?at=5550,-1293,732,3.697,1.394&clock=off&hour=21` |
| In winter | `?at=5460,-1480,560,0.7,1.15&clock=off&hour=13&season=winter` |
| On foot, from the south-west | `?at=5299,-1257,20,5.402&view=street&clock=off&hour=13` |

## Streaming checks

Run `node tests.mjs olympicStadium mountRoyal island` in `street` with map data present. The survey keeps the stadium as three blocks in two near tiles. Tile `10_-3` draws the bowl, the roof and the cables (7,280 triangles), tile `10_-4` the tower and the shells (1,382). The middle tile holds a plainer one (1,654 triangles) in two parts, each of which leaves when its near tile arrives. The file of the whole island has a silhouette (176 triangles).

The base of the esplanade is a block of its own in the survey and used to hold people out. They now walk over it to the glass of the bowl. Only its edge over lower ground is a wall.
