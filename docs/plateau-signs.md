# Street signs on Le Plateau-Mont-Royal

The two trial districts contain 12,754 municipal parking signs on 7,721 poles. Each pole ID and sign ID occurs once across the two halves. The sign sheets cover every face requested by the renderer in the trial. Sixteen bus stops still have no route label.

## What the two halves contain

The counts come from the December 2026 private builds after each district kept its own side of the boundary. Street names and arrows count the plates that the viewer hangs. A sign on a lamppost counts as a sign, without adding another post.

| Item | Part 1 | Part 2 |
| --- | ---: | ---: |
| Parking poles | 3,368 | 4,353 |
| Parking signs | 5,640 | 7,114 |
| Resident permit signs with a sector | 1,896 | 1,825 |
| Street name plates | 956 | 1,365 |
| One-way arrows | 506 | 782 |
| Stop signs | 140 | 181 |
| Traffic signal records | 497 | 557 |
| Road signs from Mapillary detections | 634 | 621 |
| Freestanding posts for those signs | 421 | 420 |
| Cycle lane and bike route signs | 248 | 273 |
| Bus stops with routes | 169 of 172 | 165 of 178 |
| Bus shelters | 49 | 29 |
| Sign faces on each texture sheet | 159 | 209 |
| Lamps | 1,944 | 2,500 |
| Hydrants | 369 | 488 |
| Bicycle racks | 680 | 645 |
| BIXI station rows after boundary sharing | 66 | 97 |
| Mailboxes | 14 | 43 |
| Benches | 324 | 110 |
| Bollards | 263 | 728 |
| Storm drains | 3,115 | 3,237 |
| Manholes | 1,089 | 1,560 |
| Modelled wheeled bins | 2,319 | 2,510 |

The totals describe the model. They do not measure the accuracy of each detection. Neither half has a photo-confirmed park name board in the roadside sign layer.

## Bikes and stations

The trial included 69 BIXI rows in part 1 and 98 in part 2 before `share_places` assigned four boundary stations to a single district. The resulting 66 and 97 rows cover 161 summer stations with 4,326 docks and 45 winter stations with 1,276 docks. Both seasonal lists match the archived BIXI capacities and include every station inside the two neighbourhood outlines. Five summer stations sit just beyond those outlines on edge streets. Some stations change location between seasons.

At `1a1098f3`, moving the inferred station rows by one metre at Fabre / Laurier and métro Mont-Royal cleared a sign and another row of docks. A 14 cm adjustment at University / Milton cleared three cycle track bollards. No photo-confirmed rows were available here. Of 1,288 OpenStreetMap bicycle parking points inside the outlines, 1,234 have a rack within 10 cm. All 25 with no rack within 12 m fall inside building footprints.

## Parking and bus plates

The [borough's map](https://spectrum.montreal.ca/connect/analyst/mobile/#/main?mapcfg=%2F-%20Le%20Plateau%E2%80%93Mont-Royal), linked from [Montréal's parking permit page](https://montreal.ca/demarches/obtenir-une-vignette-de-stationnement-journaliere-ou-mensuelle?arrondissement=PMR), publishes 20 residential sectors under *Circulation et stationnement*, *Secteur de SRRR*. The source table is `/06_PMR/CirculationStationnement/PMR_CircStat_SRRR_Sect`. The sector labels come from its `Description` field. The table dates from May 2021. The parking sign inventory dates from December 26, 2026.

At `b7d87382`, 3,718 signs fell inside a single sector polygon. Three poles stood 0.43 to 1.35 m outside the polygon. A point two metres toward the road from each pole fell in sector 19. These three numbers are inferred. An overlapping zone or a missing match leaves the number blank. A borough's curb segment still takes priority where available.

At `8c9d8097`, the bus stop lookup uses a single OpenStreetMap bus post within 8 m if its STM code identifies a single timetable stop within 40 m. Otherwise it checks for a stop within 15 m, excluding station and entrance records. This supplied 11 plates and kept all 323 existing route lists intact. The remaining 16 stops lacked a reliable match. The extra faces required on the sheets were 361 Sud in part 1 and 27 Est in part 2. These labels describe service at a stop. The schedule for moving buses is separate.

## Placement and verification

At `eeca41c4`, freestanding traffic signs use the same building outlines and lane clearance as other street furniture. Applying this rule before the boundary split moved 12 posts in part 1 and 26 in part 2 out of buildings. The largest move was 5.53 m or less. The replay kept all signs and every shared mount. None of the 1,161 roadside sign locations or 7,721 parking poles fell inside a building or failed the viewer's traffic lane clearance check. Some signs stand on pavement outside the driving lanes, including dividers. A replay on Villeray moved five posts and La Petite-Patrie moved 12. Both retained all their signs.

In a prepared area build, `python -m neighbourhood.build_area sign-faces` runs through the sheet generation step. The sector polygons are cached under `work/curb/permit_zones.json`. The street sign step needs the district, street life, OpenStreetMap, Mapillary detections and the STM timetable. All these inputs participate in the build's change detection.

For this trial the verification reused saved build steps while photo work continued. Regenerating the raw parking layer matched both originals apart from sector numbers. We joined those numbers by municipal sign ID, replayed the roadside post correction before the boundary split and regenerated the bus labels and both sheets. A release needs `district/streets.bin`, `signs/wayside.bin`, `signs/faces.json`, `signs/faces.webp` and `signs/faces-phone.webp` together.

Run the district tests from `street` with `AREA` set to the slug and `FILES` to the absolute path to that area's public files.

```sh
node --test curb.test.mjs signs.test.mjs clearWays.test.mjs streetLife.test.mjs streetMarks.test.mjs
```

All 61 tests passed in each half. At `2d6de847` the sign test also caught the missing 361 Sud face when run with a stale sheet. The 24 curb and sign tests passed for both Villeray and La Petite-Patrie. The Python parking, road sign, build and clearance suites passed 68 tests. A visual check covered samples of both texture sizes in the browser. A street-level comparison with photos remains to be done.
