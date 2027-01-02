# Licences of the data and the borrowed files

The [MIT licence](LICENSE) covers the code of this project. It does not cover the map data or the files that others made. Each keeps the licence below, wherever it lies in the repository, in a release or on the site.

| What | From | Licence | What you owe |
| --- | --- | --- | --- |
| Roofs, streets, sidewalks, trees, heights, shops, signs, the lots of fuel stations from the property roll | Ville de Montréal | CC BY 4.0 | Name the city |
| Orthophoto of 2018, and what is read from it | Gouvernement du Québec | CC BY 4.0 | © Gouvernement du Québec |
| Bus lines | Société de transport de Montréal | CC BY 4.0 | Name the STM |
| Places of 35 fuel canopies, pumps, shops and entrances, read by eye (`fuelSeen.json`) | Aerial pictures of spring 2022, © Communauté métropolitaine de Montréal, shown by the Gouvernement du Québec (`Imagerie_GQ`) | None stated by the service | Only positions were read. The pictures are not in the repository or on the map |
| Fuel stations and prices | Régie de l'énergie du Québec | CC BY 4.0 | Name the Régie |
| Surroundings, the light layer of the island, roofs and entrances of its fuel stations (`fuel/`), paths, parts of parks | OpenStreetMap contributors | ODbL | Credit OpenStreetMap. A database made from it stays under the ODbL |
| Drawings of homes and shop fronts, and the readings behind them | Street photos on Mapillary | CC BY-SA 4.0 | Credit the photographers and share your version under the same licence |
| Places of road signs (`signs/wayside.bin`) | Detections of Mapillary | CC BY-SA 4.0 | The same |
| Distant ground | Sentinel-2 cloudless, EOX | CC BY 4.0 | The line in `district-sources.txt` |
| People, dogs and most of their motions | Microsoft Rocketbox | MIT | Keep the notice |
| Getting up from the ground | Motion capture database of Carnegie Mellon University | Its own terms | Use it in a product, but do not sell the motions themselves |
| Sounds | Freesound | CC0 | Nothing |
| Walls, ground and skies | Poly Haven | CC0 | Nothing |
| Letters on signs | Archivo, Bebas Neue, Bitter, Oswald, Pacifico | SIL OFL 1.1 | Keep the notice |

The full lists, with every photographer, are in [`licenses.txt`](street/public/licenses.txt) and in the `district-sources.txt` of each neighbourhood.

## Not in this repository

Some car models came under licences that let us show them but not hand them out, and the logos of radio stations and chain stores belong to their owners. `map.sh` fetches them from the site so that your copy looks right on your own machine. Do not commit them and do not publish them elsewhere. Your own version of the map needs its own cars and permissions.

The emblems of the city and the STM on street signs stay theirs, as do the names and signs of shops. They show what stands in the street. None of these owners made or endorsed this map.
