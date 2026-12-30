# Métro Mont-Royal and place Gérald-Godin

Le relevé de 2016 montre l’ancien édicule. Le modèle reprend le bâtiment inauguré en 2022 et laisse le parvis ouvert entre la station et l’avenue du Mont-Royal.

## Plan and section

- The [2016 roof survey](https://donnees.montreal.ca/fr/dataset/batiment-2d) gives 474.1 m² for roof 776 in part 2. Its old canopy crosses the forecourt. The [STM's reopening announcement](https://www.newswire.ca/fr/news-releases/la-stm-devoile-son-nouvel-edicule-a-mont-royal-qui-devient-la-20e-station-accessible-808543342.html) dates the expansion to July 2022.
- [OpenStreetMap way 143508465, version 11](https://www.openstreetmap.org/way/143508465/history/11) gives a 21.58 m frontage and a 25.21 m depth. The Berri side steps back by 1.27 m. The way's vertices projected into EPSG:2950 span x = 592.347 to 624.557 and z = −703.785 to −672.026 m relative to the part 2 origin (297812, 5042056), with z increasing south. The building pivots at (298422, 5042745), turned 123° in the viewer. The three entrance nodes locate the door groups. The glass line recedes under the canopy at the main doors.
- The [borough's drawing, page 21](https://portail-m4s.s3.montreal.ca/pdf/pmr_presentation_pgg_1mai2023.pdf#page=21) shows the hall, three approaches, drainage bands and two tree beds. The labelled temporary works are proposals. The municipal park polygon 0571-264 covers 2,811 m² and the public tree inventory places red oaks along Rivard. Those trees belong to the district.
- [Julien PG’s aerial photograph and the engineers' account, pages 43–44](https://aciquebec.com/files/prix_excellence/2024/Livret_Prix_Excellence_2024.pdf#page=43) show the planted roof, folded grey slopes, projecting slab, cast concrete and polished cross wall. The [design views](https://forum.agoramtl.com/t/station-mont-royal/1372/1) show the four sides. [Tele88's photographs](https://forum.agoramtl.com/t/station-mont-royal/1372/101) show the Rivard side under construction. [emmacardinal’s close-up](https://forum.agoramtl.com/t/station-mont-royal/1372/148) shows two pairs of pivot doors and the thin black name bands.
- I estimated a 5.7 m front edge and a 4.1 m low rear corner from the corrected views and door proportions. The peak of the planted roof is an estimate from the aerial photograph. I found no dimensioned section.

## Street views

I straightened four views per side with `neighbourhood.front_views`. Street photos on Mapillary are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The model uses drawn geometry. Photos stay outside the repository.

- Avenue du Mont-Royal, une_abeille, April 2024. [Front](https://www.mapillary.com/app/?pKey=2745841675563603), [left](https://www.mapillary.com/app/?pKey=830503138910675), [right](https://www.mapillary.com/app/?pKey=833181745308468), [second front](https://www.mapillary.com/app/?pKey=444271174682757). Three views aligned.
- Rivard, VdM, December 2023. [Front](https://www.mapillary.com/app/?pKey=515521501378236), [left](https://www.mapillary.com/app/?pKey=1397557884749737), [right](https://www.mapillary.com/app/?pKey=1448561119161767), [second front](https://www.mapillary.com/app/?pKey=531719732912943). Three views aligned.
- Utilités-Publiques, VdM, December 2023. [Front](https://www.mapillary.com/app/?pKey=1213627856526415), [left](https://www.mapillary.com/app/?pKey=8511189852281559), [right](https://www.mapillary.com/app/?pKey=1087041539689203), [second left](https://www.mapillary.com/app/?pKey=536749755765048). All four aligned.
- The Berri views were obstructed. [VdM](https://www.mapillary.com/app/?pKey=894540382196565) and une_abeille ([one](https://www.mapillary.com/app/?pKey=808715427831939), [two](https://www.mapillary.com/app/?pKey=444764748126637), [three](https://www.mapillary.com/app/?pKey=700187892123799)) do not agree enough to measure the fins. That side follows the plan and design views.

## Checks and limits

The avenue and Berri corner views from une_abeille put the métro marker near the end of the paved square, about 8.5 m towards Berri and 33 m towards the avenue from the model origin. Its position is approximate.

I compared the front, rear, Rivard side and elevated corner in an isolated viewer with the surveyed terrain. The first pass hid the hall behind grey panes. The close model now shows a fare booth, gate row and concrete divider through clear glazing. The low corner and planted roof follow the photos. The screen on Berri, the interior and the planting are simplified. The temporary market, underground spaces and artwork are outside this model.

The district build identifies 776 as 470 avenue du Mont-Royal Est. The three meshes use 7,174, 4,825 and 445 triangles. Their vertices missed every road polygon in the part 2 build. The full scene still needs a walk past the bike racks and approach from Rivard.
