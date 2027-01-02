# Montréal 3D experiment log

[Project map](ROADMAP.md) · [Operating rules](AGENTS.md) · [Backlog](BACKLOG.md)

Use this log to decide which results transfer to another street. Keep detailed methods beside the code. For each experiment record the date, question, input cohort, exclusions, code revision, results, counterexamples and next test. Distinguish measurements, estimates and visual judgments.

<a id="plateau-christophe"></a>
## 2026-12-28 | Which fronts on avenue Christophe-Colomb survive the private build?

**First 39 fronts.** At `ff819274`, 34 drawings kept all 307 openings. We inspected desktop and phone previews, then compared the frozen drawings with 50 views from nine reserved cameras. The upper roof towers are too square. At several doors the views agree on the stair direction but vehicles hide the foot. We held five fronts back. One lost a basement light with only 16 cm visible. One lacked steps between staggered decks. One entrance faced a return. An opaque screen hid another ground floor. The last had a three-sided bay whose outer windows need separate measurements. Test the stair connection and bay faces on another block. These counts describe coverage, with no accuracy estimate.

**Can a batch resume when a flat camera has no panorama match?** In part 2, batch 01 had 1,711 panoramas and 239 perspective frames. The matcher omits flat frames it cannot place. Saving every input ID raised a key error on the second group of 30. We reproduced it with one isolated perspective frame. At `88e4799c` the checkpoint keeps unmatched IDs separate from usable camera positions. The isolated frame stayed excluded on resume, alongside a panorama and when the source set changed. The house and camera suites passed 322 tests. Verify the full batch on its scheduled retry and inspect the count of fronts without two usable views.

**Can several photographs agree on the wrong house?** On the next 39 fronts at `ea012ab5`, the same white crest and wooden doors appeared at two addresses. The registered cameras had moved about one lot along the street. We compared pairs of flattened working views at their original camera positions on both sides of the block. The private staging check now flags shifts of at least half a frontage when they affect the alignment or at least half the views, or leave fewer than two views below that threshold. Of 14 flagged fronts, we held 13. The remaining one matched its number plate and the adjoining porch in both independent crops. Two other fronts failed review. One was too wide for its plot and a deep balcony hid enough of the other to leave doors only 1.37 m tall.

**Result.** The private build kept all 226 openings across 24 drawings. We checked desktop and phone previews and compared the frozen drawings with 27 views from six reserved cameras. The two narrow stairs beside the projecting bays remain distinct. The renderer shows glass beside a brown door where the working photos suggest a solid panel. The shift check catches a risk, and cannot tell us which camera position is correct. Test it on another street before using it to estimate how often a drawing lands on the wrong plot.

**Do angled bays and staggered landings survive on the next block?** At `0faf903a` we reviewed 36 more fronts on Christophe-Colomb. The private build kept all 336 openings in 30 drawings. We inspected the desktop and phone views, then compared the frozen drawings with 47 views from eight reserved cameras. Both projecting bays kept windows on all three faces. Five dormer peaks disappeared where they rose above the sloped band.

**Six holds.** Two more camera groups shifted 10.5 m along the street. Trees hid the lower entrances of a four-unit building. The crops cut off a rounded corner. One recessed portal lost a door in the build. A balcony outside a window had no way in because the model left out two steps to the neighbouring landing. Test whether each raised deck has a door or a route to one on a different street.

**Do the staggered decks have doors?** At `f9f09c31` we checked 33 more fronts on Christophe-Colomb and three on De Lorimier. The raised decks had doors, though the drawings omit short steps between adjacent platforms. The private build kept 426 openings across 33 drawings. We checked desktop and phone previews against 47 views from 11 reserved cameras after freezing the drawings. We held three fronts. One lost a basement opening under 22 cm high. At dusk, even 11 views left the entrance layout unclear on another. The last had a corner tower wider than the mapped frontage allowed.

**Did the camera retry recover the full batch?** Part 2, batch 01 finished at `f9f09c31`. Of 1,950 working cameras, 1,711 matched and 239 remained separate. None belonged to the reserved set. Of 436 fronts, 390 had at least two distinct matched cameras. Five had one and 41 had none.

**First 12 fronts on avenue Casgrain.** The desktop and phone previews kept all 130 openings in 11 drawings. We compared them with 18 views from four reserved cameras after freezing. The six dormer peaks survived, but the preview leaves too much space between the peaks and the windows below. A cedar hid the approach to a door beside a passage. We held the twelfth front despite a passing geometry check. Its three storeys measured about 11.6 m in the photos against 7.52 m on the map. Treat this block as development data. On the next block compare the height of each storey with the mapped volume before accepting the roofline.

**Can people reach the doors when the drawing keeps every opening?** At `09d59488` we reviewed 12 fronts on De Lorimier and 24 on Casgrain. Two upper stairs crossed the steps below with only 37 and 81 cm of clearance. At two adjoining homes the landing on one side had a rail across the only route to the shared flight. We held all four. The private check looks for an upper tread edge crossing more than 10 cm of a low step with less than 1.85 m overhead. It checks 28 cm deep steps. It misses the shared rail and needs a separate test on side flights.

**Eight holds on Casgrain.** The model put a 24 cm divider down the middle of one carriage passage shared by two homes. Another gate narrowed to 1.15 m in a 2.24 m opening. Two three-storey buildings exceeded their mapped heights. A corner shop needs a separate entrance face. One stepped wall lost a balcony door and another frontage ran into a neighbour’s passage. Check shared openings across lot lines on another block.

**Private result.** The remaining 24 drawings kept 256 openings. We checked desktop and phone previews and compared the frozen drawings with 34 views from 13 reserved cameras. Glare and snow still hide some thresholds. The green window awnings and the two independent straight stairs match the photographs. The shingled canopy over the paired red doors looks too far to the left.

**Can a doorway survive while a step or canopy blocks it?** At `d5cb1151`, a stair running along the wall on De Lorimier left only 1.54 m above the basement approach. The private check now measures the space under 28 cm treads in the first 1.2 m outside narrow wells. A second check found balcony canopies cutting through doors on De Gaspé and De Lorimier, with 1.38 m and 1.74 m of clearance. Applying the same check to the earlier Christophe-Colomb drawings found one more canopy at 1.65 m. We held all four. Both checks look at one wall at a time. Test approaches that cross a corner next.

**Private build.** Of 48 more fronts on De Lorimier, De Gaspé and Duluth, 17 drawings kept all 200 openings and 31 remain on hold. We inspected desktop and phone previews and compared the frozen drawings with 25 views from 16 reserved cameras. The spiral stair follows the left edge of the balconies. The Duluth shopfronts keep their awnings, but blocks of colour stand in for the mural. Two neighbouring fronts on De Lorimier still need one lower flight that branches at the landing. The model gives each home a stair down to the ground.

**Does the top step meet the balcony?** At `05f25c76`, four curved stairs on De Lorimier looked connected from the street. From above, the last tread ran perpendicular to the balcony edge. One end stood 3 cm beyond the deck and the other 83 cm. The inside handrail crossed the exit. We held all four and checked the other 322 private drawings. Overhead previews and working side views confirmed the same problem on 15 earlier drawings. We set those aside too. The check only considers the first flight on a wall and looks for a depth difference over 65 cm across the tread at deck height. Test angled approaches and second flights on a fresh block.

**Private build.** Of 48 fronts reviewed on De Lorimier and Henri-Julien, 17 kept all 164 openings. We inspected desktop and phone previews and compared the frozen drawings with 27 views from 13 distinct reserved cameras. Trees still hide part of the duplex beside the red garage. Four homes on Henri-Julien need short steps between upper doors at different heights. Of the earlier drawings, one more lost its entrance fit as the group changed. The two private districts now contain 307 drawings with 3,419 openings. Their fitted heights can shift as the group changes, by up to 19 cm in this last check.

<a id="plateau-drawings"></a>
## 2026-12-28 | Do the openings on rue De La Roche survive the district build?

**Sample.** We first inspected 24 of the 55 pilot fronts using several flattened Mapillary views per address range. We held back one uncertain party wall and a corner shop whose door faces another wall. The pilot and adjacent blocks are development data.

**Drawings.** The private build bound 38 wall pieces to 22 fronts. All 206 openings survived drawing. Across the 22 fronts the selected views credited 52 cameras. After freezing the readings, we compared the drafts and the held width case with 25 views from 11 reserved cameras. The runs agreed on the positions of the exterior stairs and the pair of blue doors over the shop. Parked cars still hide some bottom steps. The doorway below the landing at 4408 remains an inference. A second reading of the wells at 4402 and 4408 was needed to represent the entrances below grade. The desktop and phone previews use level ground and plain materials. We have no accuracy score for this sample.

**Low stoops.** At `68b6d7c6` the drawing omits rails for clearly visible flights of two or three risers when the detail reading finds no ironwork. Hidden flights and taller stairs retain the height rule. Replaying 1,369 La Petite-Patrie readings from batches 08 and 10 through 15 against `8068032a` changed 18 plans and left 1,351 unchanged. We inspected 21 candidate crops including those with no plan change. At least one was partly obscured. The comparison measures the reach of the rule. Test it on a fresh block in each half before estimating how often it matches the photographs.

**Walk.** The [sign audit](docs/plateau-signs.md) through `eeca41c4` found 38 posts inside buildings and moved them clear. The [church](docs/plateau-baptiste.md) at `b928403f` shares a roof with its neighbours. The [La Fontaine trial](docs/plateau-fontaine.md) at `98fe444c` exposed a dip under the bridge. At `2c42ec85` the walker followed both ramps and the deck in both directions, also with the district translated. Check the whole route in the game with sloping ground, textures and vehicles, including stair feet, curb clearance and crossings.

**Pilot results.** We reviewed all 55 fronts. The private build kept 575 openings across 47 drawings. We compared the frozen drawings with reserved views and checked the geometry at desktop and phone sizes. Eight fronts remain on hold for uncertain boundaries, missing views of returns or upper floors, obscured stairs or unresolved entrances. At 4433–4437 the curved approaches leave room for two basement doors. The drawing treats both as windows. Test the stair footprints against the wells before admitting that front.

**Balcony guards.** Why did two lower balconies disappear beside recessed entrances? Each wall has its own origin. A landing on one wall matched a balcony on the next. At `ff819274` we matched doors to platforms on their own wall. Replaying 48 pilot readings including one hold against `5a4ce0da` changed those two plans. The drawings kept all 12 guards visible in the photos and all 41 openings. Of 1,369 La Petite-Patrie readings in batches 08 and 10 through 15, 24 plans changed and three gained a platform. No wall lost openings. We inspected three views of each of those three fronts. Foliage obscures some railings. Check landing heights on a fresh block with recessed entrances before estimating accuracy.

**Stations.** Did the boundary split leave two copies of a BIXI row? In the two private builds, assigning each site to one district removed four duplicate summer records. The [seasonal inventory](docs/plateau-signs.md) at `1a1098f3` retained 161 summer and 45 winter stations with no duplicate IDs within a season. Five summer stations lie just outside the core. The placement checks moved three rows to clear other docks, bollards and a post. Compare the resulting curb positions with photographs. The [Laurier model](docs/plateau-laurier.md) at `d50abf1c` covers the north entrance. Verify the other entrance against the school footprint before cutting its shared roof.

<a id="plateau-cameras"></a>
## 2026-12-28 | How much of the Plateau can we see from the street?

**Question.** Which fronts have enough independent street views to attempt a reconstruction? What already works on the walk from métro Mont-Royal to Parc La Fontaine?

**Inputs.** The two municipal districts built from `3064a210`, the 2018 Québec aerial and the December Mapillary index. The search found 120,425 camera records in the combined district and a 90 m margin. We matched photos within 40 m of residential walls and checked viewing angles and intervening buildings. We used the La Petite-Patrie photo selection rules, including a preference for panoramas taken without leaves. The [reservation rule](neighbourhood/photo_reserve.py) at `0506b342` protects sparse views. Across the two districts 2,386 camera IDs are held out. None occurs in the 32,977 working IDs, including the adjacent frames used to place a drive.

| Fronts by address range | Part 1 | Part 2 | Combined |
| --- | ---: | ---: | ---: |
| Named street fronts | 6,555 | 7,652 | 14,207 |
| Outside the residential selection | 561 | 1,075 | 1,636 |
| Only a projected wall | 394 | 679 | 1,073 |
| Under 4.4 m of joined frontage | 43 | 55 | 98 |
| Eligible | 5,557 | 5,843 | 11,400 |
| No candidate view | 1,777 | 1,447 | 3,224 |
| One candidate | 96 | 250 | 346 |
| At least two candidates | 3,684 | 4,146 | 7,830 |

**District boundary.** The table counts fronts before joining the districts. We checked all 8,176 selected address ranges against the roof IDs and addresses in the joined files. One roof belongs to Outremont. Its images remain in the coverage count and the private report excludes that front from Plateau review.

**First check.** On rue De La Roche between Mont-Royal and Rachel we selected 55 fronts with several views. Fourteen cameras were held out. All 55 have readable views from multiple cameras, including 54 with at least five aligned images. This sample favours clear views. It cannot predict the yield on another street. Treat these blocks as development data. Validate addresses, openings and stairs against independent views before counting any home as drawn.

**Street checks.** The [median and bus platform trials](docs/plateau-medians.md) at `b153608e` and `ab03aceb` retained 13 centre trees on five Saint-Denis medians and removed eight platform overlaps. The [station](docs/plateau-royal.md) at `5644e800` extends beyond the 2016 roof. The [theatre](docs/plateau-verdure.md) at `3a6db212` occupies three mapped outlines. Both load from their own area at `a284317d`. An empty list of area facts passed a boolean as the district outline during pedestrian signal generation. At `ae539b8f` the builder leaves undeclared facts absent.

**Next test.** Compare the first drawings to the reserved cameras. Select an unseen block in each part and retain the coverage gaps in the results. Check the full walk, the crossing missing a signal in the part 1 build, BIXI locations without space and the edge of the theatre stage before publishing.

## 2026-12-27 | What does Parc Jarry’s level of detail cost on the mountain?

**Test.** Compare `d5c7523` with `9391322` in the public checkout. The [park survey](docs/mont-royal.md) covers four parcels. Use the summit loop at `?at=2661,4113,120,4.6,1.23&clock=off&hour=13`. With Chrome emulating an iPhone 12, zoom out five times to 1,258 m and back in to 120 m. Repeat once. Count allocations for WebGL buffers, textures and renderbuffers.

**Result.** After each return to 120 m, the graphics allocations totalled about 328 MiB on the baseline and 332 MiB with the park. Neither run lost its WebGL context. The 18 compressed tile files total 138,134 bytes. At the chalet, a mapped flight of steps protruded through the terrace. The landmark now supplies the walking surface there. On steep woodland slopes, treads have a level top and their downhill edges extend to the ground.

**Limits.** The measurements exclude browser overhead and come from a Mac mini. They cannot predict whether iOS will reload a page under memory pressure. The next check is to walk the summit loop and fly out over the city on a physical phone.

<a id="photos-on-a-cloud-machine"></a>
## 2026-12-27 | Can a machine without a graphics chip straighten street photos?

**Question.** The Mac mini straightens 4.65 homes a minute on its graphics chip. How fast is a cloud machine with 4 cores and 16 GB, and are its pictures the same?

**Inputs.** 20 homes of La Petite-Patrie with 129 panoramas of Mapillary, from a private archive, and what the Mac made of the same homes. Code: `804443a`, then with one home for each core.

**Outcome.** All 20 homes worked. The old code did 4.9 homes a minute, one home for each core does 8.5, with 4.4 GB of memory at the peak. All 100 pictures are identical to those of the old code on that machine. Reading works there too: 15 requests, about 70,000 tokens in and 11,000 out for a home. 4,500 homes would take about 9 hours on one machine and 3 on three, without downloading the photos.

**Counterexample.** Against the Mac, 55 of 60 views show the same photo and 5 show another one of about the same use. The plane is the same for all homes. The shift differs by 1.4 cm or less for 17 homes and by 5 to 7 cm for 3. A graphics chip rounds differently, so a few points change. One torch thread for each home is a little faster but changes points too, so the number of threads stays.

**Limits.** 20 homes, all from panoramas, nearly all matched at the first try. No flat photo was tried. Nobody checked the readings against the photos.

**Next test.** One whole batch of 370 homes, with flat photos among them, against the same batch of the Mac. Besides the photos a machine needs `surface.tif`, `ground.tif` and `aliked-n16.pth`, which a cloud session cannot fetch by itself.

<a id="plateau-parts"></a>
## 2026-12-27 | Can two neighbourhoods that touch be built in one go on a cloud machine?

**Question.** Le Plateau-Mont-Royal is cut in two parts that share a long edge. Can one cloud session build both from open data alone, without a stop, so that the edge between them is clean?

**Inputs.** The archives of 26 December for both parts, with the city's files, the 2018 orthophoto and the built areas beside them. No Mapillary key, no photo, no reading. Code: branch `plateau`, from 529b019, with the fast build of `main` from 1e46f72 on. The delivered files come from 4aea038.

**Outcome.** Both parts stand, and the edge between them is clean: nothing in both files, nothing on the wrong side, no difference in height. It did not go without a stop. Two steps ended with an error, and the machine started afresh once in the middle of a download. A finished step was never lost. Part 1 took 393 s with the fast build and its downloads in place. Part 2 took about 12 minutes with a `gather` of two and a half to four minutes, which mostly waits for OpenStreetMap.

**What changed for every area.**

- The city lists 132 public trees without a trunk width and 383 with a width of zero. `forest` stopped at the first one. They get 14 cm, as in `district.py`, and the card of such a tree says that nobody measured it.
- The sheet of sign faces was filled in rows. Part 2 has 208 faces, which cover 88% of the sheet and still found no room. Each now goes to the free place nearest to the top ([`layout.mjs`](street/layout.mjs)). The sheet of part 2 is 98% full.
- A note about the cycle lane on one carriageway of Saint-Denis lent its side as well as its form. On 22 blocks where the city lists both directions, one lane was laid and the traffic was pushed over the middle. A lane now lies on the side of its own riders.
- Trees of a median stayed in the traffic when the lanes left a strip too narrow for a trunk. 13 trees stood in lanes, none now.
- The rule about cycle lanes counted painted and shared streets, which have none. The [builds of Rosemont](#rosemont-open-data) found the same. So did those of Saint-Michel, whose wording holds in both parts here.

**After the merge of the repaired crossings, backs and doors (804443a).** Both parts were built again, and twice more after Rosemont and Saint-Michel had landed, in one to three and a half minutes each. No gallery stands in a back lane and no upper door opens onto nothing. Eleven homes have a front stair that reaches into the lane at their side, where the rule allows four in each part. What is left is mostly clearances: trees whose crowns reach into walls (66 and 36), front stairs along lanes in the way of cars, and a street of OpenStreetMap that runs through two buildings.

**Counterexample.** The 13 trees grow on real medians of Saint-Denis. At these places the map still draws no median, as the two lanes run through its middle, and the trees were moved to the side of the road. No rule notices that.

**Limits.** No picture was compared with a photo. The dates and the edges with Outremont, Rosemont and Ville-Marie were not looked at, as these are not built. One area with more kinds of signs than part 2 will fill the sheet again.

**Next test.** Let the lanes of a two-way street go round a planted median, and build Rosemont, which touches part 1, from the merged code.

<a id="island-on-foot"></a>
## 2026-12-27 | Can someone walk and drive from a detailed area across the whole island?

**Question.** Once the wall around the detailed areas is gone, does a street go on over the edge, on foot, by car and at night, on the memory and frames of a phone? And why did the page once hang?

**Inputs.** The light tiles of the island, cut again as `3ac88f433ed6`, with Villeray and La Petite-Patrie in detail. Fifteen streets that cross the edge, of which eight were travelled. Twelve places in six parts of the city, from above and in the street, by day, in winter and at 23:00, at 1440 and 390 pixels. The phone is headless Chrome as an iPhone 13 with the processor slowed four times. Code: branch `whole`.

**The page that hung.** Two causes. When an area came or went, the list of corners whose sidewalks were still to be laid kept its numbers, and those numbers meant other corners, or none, on the new streets. The page stopped there for good. Reproduced on boulevard Saint-Laurent and in a test. The other one only looked like a hang: at night the cover waited until the light of every lamp around was worked out, at 1.2 ms a frame, for 12 s. That light now takes up to 8 ms a frame while the cover is down, and the cover lifts half a second after the picture is ready. After the first repair, 1 of 12 openings on a crowded machine did not report that all had come within 45 s, though the picture stood and drew. After the second, 10 of 10 did, in 3 to 15 s.

**Streets in cuttings.** The relief has a node every 8 m, so the wall beside a street under a railway came out as a slope across its lanes, and parked cars lay on it. Now the ground is level from kerb to kerb and 8 m beyond, unless a motorway's trench is nearer. A bank with a wall that crosses a street is a bridge in the survey, so the street goes on below. The city's map has no roadway under 1,094 bridges. It is drawn there when the ground does not dip, since a dip means that the street is the bridge.

| Phone, against the live version | Live | Island |
| --- | ---: | ---: |
| Median frame, drive over the edge and back | 83, 50 ms | 83, 117 ms |
| Median frame, walk | 83, 67 ms | 50, 50 ms |
| Median frame, flight, four each | 67, 83, 100, 67 ms | 67, 133, 50, 67 ms |
| Longest frame, drive | 200 ms | 183 ms |
| Longest frame, walk | 150 ms | 433 ms, once |
| Settled heap after the drive | 311 MB | 304 MB |
| Draw calls and triangles, street at the edge | 461, 1.35 M | 463, 1.47 M |
| The same, 300 m up | 194, 1.03 M | 198, 1.06 M |

Two runs of one version differ more than the versions do. The draw calls and the triangles do not depend on the load, and they say the same.

**What failed first.** Four rules were right within a tile and wrong at its edge or between two layers. A house whose tile ends in the middle of the street saw no sidewalk there and hung a balcony over it. The lamps of the light tiles counted twice in the picture from above. The page stopped drawing at night before the light had come round, so cars and kerbs stayed black. The search found a shop called Notre-Dame-des-Quilles before rue Notre-Dame.

**Counterexample.** Where the edge of a detailed area runs along a railway, the area's own ground still has the bank in it. Saint-Hubert climbs 4 m over 25 m there and drops again. The light layer takes the area's heights along the edge, so it cannot repair that.

**Limitations.** The machine was busy, also while others were stopped. The heap is JavaScript only. No real iPhone was used. The driver of the test bumps into cars that wait at lights and was then lifted past them, so nobody has yet driven the eight streets in one go. Four streets on foot had no stop.

**Next test.** Level the streets of the detailed areas by the same rule, build them again, and drive Saint-Hubert under the tracks.

<a id="rosemont-open-data"></a>
## 2026-12-27 | Can two areas that touch each other be built from open data on one cloud machine?

**Question.** Rosemont is larger than a map and counts as two areas. Does each part build beside the other from a clean clone, is their common edge clean once the first is built again, and which rules break in areas that nobody has looked at?

**Inputs.** The archives of 27 December 2026 with the city's files, the 2018 orthophoto and the built areas beside both parts. No Mapillary key, no photo, no reading. A cloud machine with Ubuntu 24.04, 4 cores, 16 GB and no graphics chip. Code: branch `rosemont`, from 1e46f72.

**Outcome.** Both build. The common edge, 3.1 km along boulevard Pie-IX, holds nothing twice, nothing on the wrong side, and the ground has the same height at every node. All steps of `rosemont-1` add up to 734 s and those of `rosemont-2` to 999 s, of which 244 and 194 s are `gather`, which downloads. The least free memory was 10.3 GB of 16. La Petite-Patrie passes all its rules.

**What changed for every area.**

- A ground of a park that lies wholly under a roof has no outdoor part. The step stopped at a garden in a hall.
- A sliver of roadway thinner than the 10 cm grid of `streets.bin` became a line, and `fuel` stopped at it.
- Places to wait lay on the kerb line itself, and people stop up to 12 cm from their place. With the repairs of [`walkers`](#walkers-lanes-doors) 15 people in four areas still stood on the road at a red light. Places keep that far from the kerb now, and whoever is pushed onto the road goes back.
- Works on a boulevard with two roadways side by side took a part of the other roadway, because each is measured to the far kerb of both.
- Eight rules leaned on Villeray or on luck: on two yards for each building, on bicycle lanes at the kerb, on who talks and who crosses in one visit, on a corner with room for five, on many people at the first four lights, on crossroads that lie wholly in one file, and on an edge in the middle of one roadway.

**Counterexample.** The first count of loose street ends allowed four anywhere. It hid what it was meant to find: with ends at the outside of an area taken away, two were left, 12 m apart at Pie-IX and Laurier. They are no fault of the edge. A piece of street shorter than 12 m, or without a kerb on both sides, is no street for the traffic, so a street stops at the median of a boulevard and goes on behind it. Looking straight ahead from every end within 25 m finds 45 such gaps in Villeray, 19 in La Petite-Patrie, 31 in Rosemont 1 and 37 in Rosemont 2. Left alone here, since a repair changes the traffic of every published area.

**Still reported.** In Rosemont 2 the walked line brushes a trunk or a post at 181 of 29,552 m, 177 allowed. La Petite-Patrie was built before Rosemont and still holds things along rue D'Iberville and beside it.

**Limits.** No picture was compared with a photo. No traffic signs from photos. OpenStreetMap turned the machine away for some minutes after the first area. Waiting there cost more than any step.

**Next test.** Join the short pieces between two roadways to the streets, and count the gaps again in all areas.

<a id="saint-michel"></a>
## 2026-12-27 | What do three new areas that touch each other show about the edges?

**Question.** Saint-Michel is larger than one map, so it is built in three parts that share edges with each other and with Villeray, La Petite-Patrie and Rosemont. Does everything stand once along the edges of the three, and which rules break in an area whose neighbours are not built?

**Inputs.** The archives of 27 December with the files of the city, the 2018 orthophoto, the dated BIXI lists and the built files of Villeray and La Petite-Patrie. No Mapillary key, no photo, no reading. Ubuntu 24.04, 4 cores, 16 GB. Code: branch `saint-michel`, from 32ee3f3.

**Outcome.** The three build in 502, 451 and 540 seconds, about 245 of them in `gather`, which downloads. Between the three parts nothing is in two files, nothing is on the wrong side and the ground is the same. Building the first two again once the third stood changed no byte: the edges come from the list of areas, not from the files of the neighbour. After the merge of 804443a each part still breaks two rules, listed below.

**What changed for every area.**

- Nobody turns back round a corner of more than 2.2 radians when another way is open. The one who turned and the car behind held each other for minutes.
- Whoever has the right to go, but stands behind the one that waits for it, no longer holds that one back. With both repairs, 3 of 30 runs of seven minutes still jam (six in each of five areas). With the first repair alone it was 8 of 30, 5 of them in part 1.
- The platform of a bus station is an island. Each one on Pie-IX has a roof, which counted as a house and made the platform a block. Platforms are at most 7.5 m wide and blocks at least 23 m, in all five areas. 34 ends of crosswalks were out of use for this.
- Checks: a painted crossing is judged at the edge as one thing, a street may go on in a third area, and floors taken from Villeray now count pavement, stop signs, streets at lights or people.
- The rule about the walking signal looked at four places with one throw of the dice, and one skew corner of Villeray decided it. Ten visits there gave 1.9% of the time against the signal before these areas, 1.4% with the repairs of Rosemont and 1.2% with these. It looks at eight places now, with the same limits.

**Counterexample.** An invented skew corner did not jam without the repair. Only the shape of the real corner did, so the tests hold the real shapes, moved to the origin.

**Still reported.** Lights that are not on the city's list of walking signals: 1re Avenue at Crémazie (148 m from the nearest on the list) and two crossings of Pie-IX (178 m). One halt on bare road at Saint-Michel and Villeray. Two counts of signal posts (17 of 53 in part 2, 30 of 118 in part 1), where half of the crossroads lies in a neighbour's file. Part 2 has no crossing at lights with room for five people, which one rule asks for.

**Limits.** No picture was compared with a photo. Short links within a crossroads have no kerbs, so `street_life.py` leaves them out, and 10 to 24 lanes in each area end there, 24 in Villeray and 17 in La Petite-Patrie. The outline of the quarter has a tail 1,028 m long and 7 m wide.

**Next test.** Give the short links within a crossroads the width of the streets that they join, and count jams and loose ends in all areas before and after.

<a id="walkers-lanes-doors"></a>
## 2026-12-27 | Why do people set out late, stand in lanes of cars, and why do doors open onto nothing?

**Question.** Parc-Extension broke rules about people at crossings, and its pictures showed a stair in a back lane and an upper door without a balcony. What is the shared cause of each, and how many are there in the three areas on this machine?

**Inputs.** The built files of Villeray and La Petite-Patrie from the Rosemont archive, Parc-Extension built with main at 1e46f72. Main's own code ran on the same files as the comparison. No photo and no reading. Code: branch `walkers`.

**Outcome.**

| | | Villeray | La Petite-Patrie | Parc-Extension |
| --- | --- | ---: | ---: | ---: |
| Set out against the walking signal, at four crossings | before | 0 of 98 | 1 of 147 | 15 of 90 |
| | after | 3 of 102 | 1 of 127 | 3 of 77 |
| Halts on the roadway between two halves of a crossing with other lights | before | 8 | 2 | 2 |
| | after | 0 | 0 | 0 |
| Of five people who wait at a crossing, never reach their place and walk on the spot | before | 13 of 255 | 11 of 200 | 5 of 80 |
| | after | 0 | 0 | 0 |
| Parts of rear galleries and stairs in a back lane | before | 9,951 | 10,477 | 2,956 |
| | after | 0 | 0 | 0 |
| Homes whose front stair reaches into a lane | before | 36 | 10 | 12 |
| | after | 25 | 0 | 4 |
| Doors upstairs that open onto nothing, in walls nobody has read | before | 2,530 | 2,776 | 998 |
| | after | 0 | 0 | 0 |
| The same on drawn and borrowed fronts | before | 66 | 58 | 36 |
| | after | 0 | 0 | 0 |
| Pairs of name plates over the same place | before | 12 | 8 | 4 |
| | after | 0 | 0 | 0 |

**The causes.**

- **Late.** Most of them had set out in time and then waited for a second light at a bend of the painted crossing, on bare roadway. The island was up to 3.5 m beside it. People halt on the island now. Others stood on the road because those before them left no way to the place they had chosen.
- **Looking away.** That same place behind the others. Its owner walked on the spot for as long as the light was red. They stop where they are now, or squeeze through when they are on the road.
- **The car.** A driver who had stopped took someone level with the front wheels for past, and pulled off. Whoever was on the road looked for cars only before setting out. Both look on until the crossing is over. In 60 simulated minutes for each area no car touches anyone. Main's code had one touch in 35 minutes in Parc-Extension.
- **The other street's figure.** Every traffic light shows a walking figure, also where the city lists none. At a skewed corner the only one in sight can be that of the other street. `walking-signals.mjs` hangs the right one there. That is one crossing in three areas.
- **Lanes.** The room behind a wall ended at the next building, never at the lane. `homes.bin` carries the outlines of the lanes now, and galleries, steps and balconies end before them. 90% of the galleries stay.
- **Doors.** Every floor got one, and the gallery only where it had room and luck. Up there a door now needs its gallery, or it is a window. Nearly all borrowed cases came from one lender, 1080 rue Mistral.
- **Name plates.** A crossing that is drawn as two had two posts for one corner, and two streets that go the same way had both plates in one plane. The failure that the test named was another: a rounding error in its own comparison.

**Limits.** Whether the drawn homes with a front stair over the lane (21 of the 25 in Villeray are off by less than half a metre) or the outline of the lane is wrong takes a photo. A home at the edge of an area does not know the lanes that belong to the next one. Three people of Villeray count as late who wait on an island, which the rule takes for road. A front that a photo shows with a door over nothing also gets a window: 10 doors of Villeray.

**Next test.** Build an area that touches none of these three, and count again without a change.

<a id="refused-homes-part-two"></a>
## 2026-12-27 | What else do the readings of refused homes hold that the drawing loses?

**Question.** After [the largest classes](#refused-homes-by-class), which of the refused homes of avenue Christophe-Colomb are still wrong, and which of their faults can a shared rule repair from the readings alone?

**Inputs.** The same 260 readings by Sonnet with their straightened pictures, and 3,964 readings of Villeray without pictures. The stored verdicts name 61 refused homes: 60 on Christophe-Colomb and one on Casgrain in the same batch. No new requests and no build of the map. Code: branch `refused-homes`, from main at 428b477. This avenue is development data.

**Method.** Each home was drawn from the place of the camera that took its photo, so that both pictures have the same scale, and once more from the side. Every rule has a test that fails on main. All readings were then drawn before and after it. The checks that hold homes back ran with the district file of the published map for Villeray. For Christophe-Colomb there is no such file here, so storeys in the city's records and corner homes were not checked.

**Outcome.**

| Named fault | With main | Now |
| --- | ---: | ---: |
| Gone | 29 | 39 |
| Partly gone | 0 | 4 |
| Still there | 27 | 14 |
| Not to be seen in a flat view | 5 | 4 |

| What was lost | Rule | Found on |
| --- | --- | --- |
| Two neighbours draw the one stair between them | Heads within 45 cm of each other on the map, at one level, are one stair. It stays with the home whose balcony or door it reaches, and the balcony next door stands open towards it. A home whose neighbour is not on the map keeps its stair | f073 f074, f091 f092, f167 f170 |
| A stair along the wall that heads back for the far end | It runs before its balcony, from where it was seen | f000 |
| A stair well inside a long gallery | It starts there from 1.5 m off the end, not from a quarter of the length | f103 |
| The edge of a plain roof, measured from top to bottom | A band in its colour | f179, also f073 f074 f183 f201 |
| A taller section, dropped for a small angled entrance before it | The section stays when it is more than twice as large | f059 |
| Pitched roofs and sections on a front with a strip of mapped wall beside it | A strip under 1.3 m does not count, unless it is the map's own drawing of that section | f151 f025 f111 |
| Colour of a porch gable, and a dormer read inside a wall gable | The measured face is drawn, and the dormer is that gable | f021 f152 |
| Windows squeezed onto a strip that the map sets back | No window goes round a corner: one that reaches 25 cm past the joint on both sides shows that there is no step. Neither does a balcony run 40 cm into a wall that stands forward | f108 f111 f149 f218 f248 |
| A court set back by the map and by the reading | The depth of the map comes off the depth of the recess | f043 |
| Posts at the wrong one of two balconies side by side | They belong to the nearer one | f039 |
| Brick columns, wide steps, a door in a garage door | Columns in the colour of the wall take its brick, steps up to 8 m count when the reader is sure, the small door stays inside | f123 f102 f001 |
| Terrace doors half hidden by a railing or a parapet | Down to the balcony or the floor of the recess, or else the glass in sight | f222 f101 f043 |
| Two doors on one landing at two heights | Both stand on the lower one | f249 |

**Side effects.**

| | Christophe-Colomb, 260 | Villeray, 3,964 |
| --- | ---: | ---: |
| Drawings that change | 33 | 264 |
| Newly held back | 1 | 7 |
| Come free | 2 | 9 |
| Homes that lose an opening or a stair | 0 | 0 |

All 33 changed homes of Christophe-Colomb were looked at beside their photos, ten of them again by lot at the end. Of the changed homes of Villeray about 40 were looked at, without a photo.

**The map invents steps.** In Villeray and here, 109 of the 246 homes whose mapped steps nobody measured have a door or window that straddles such a step. In more than half of the stepped homes the main wall holds over 85% of the width and the rest are strips beside it. The outline is simplified there, and where a window straddles the joint the photo shows one wall.

**Homes held back.** Main held back seven homes. Two come free and both match their photos. One that nothing held back now is, 6973: scaffolding hides it, the reader wrote that its ends follow the ticks of the map, and so its width agreed with the map by definition. Ends within 2 cm of both marks on a front of which less than 35% is clear now hold a home back. Seven readings of Villeray have this too, of six addresses, two of which have another reading that passes. All seven say in their notes that trees hide much of the front. Five stay out: the map gives two of them a front a sixth to a quarter narrower than the photo, a spruce hides half of one, nobody saw the steps of one, and the side windows of 5874-5878 do not fit beside its strip.

**Tried and dropped.** A home whose only door lies below the yard was to keep a door in a well. Three older tests settle this the other way, so the door of 6868 is still a window. A bay that the map draws as a strip was first drawn twice, on 5874-5878. The rule now leaves such a bay out.

**Limits.** A flat view shows that the named fault is gone. It is no verdict, and it cannot show glass, textures or what the city's volumes do in front of a wall. The rules were found on the homes that they are measured on. A shared stair is drawn 45 cm inside the lot of the home that keeps it, not across the line. Heights on a wall set back by several metres are still read as if it stood in front, which costs 6000 a window. The angled entrance of 6240-6260 gave way to the section behind it.

**What only a question can answer.** Nothing was asked.

| Question for the reader | Refused homes here | Others that hint at it |
| --- | ---: | --- |
| Which balcony or door does the stair reach, and does it belong to this home? | 2 (f027 f155) | every home with a stair near its end |
| Arches over a loggia: which recess, what rise | 2 (f046 f048) | 13 notes in Villeray |
| Railing and post colour for each balcony and stair | 2 (f039 f166) | not counted |
| A window behind a stair: seen or guessed | 2 (f056 f202) | not counted |
| The lower edge of a bay that hangs on the wall | 1 (f110) | 4 more notes here, 14 in Villeray |
| Sections that stand before each other, floor by floor | 1 (f051) | 1 more here, 4 in Villeray |
| Do steps lead down to the only door? | 1 (f203) | 3 more here, 37 in Villeray |
| Is the roof line itself in sight, or a scaffold? | 1 (f169) | 5 more notes here, 5 in Villeray |
| Round bays and round balconies | 1 (f195) | 2 notes in Villeray |
| Openwork screens, striped brick, skylights and dividing parapets | 3 (f012 f066 f024) | 6 notes in Villeray about stripes |

**Next test.** Draw, photograph and judge the 61 again on the map, and the two that came free. Then read a batch that none of these rules has seen and count what the judge refuses.

<a id="fast-build"></a>
## 2026-12-27 | How fast can a neighbourhood be built and tested without changing a byte?

**Question.** Where do the minutes of a build and of the tests go on four cores without a graphics chip, and which of them can be saved while every file stays the same?

**Inputs.** Parc-Extension on a cloud machine (Ubuntu 24.04, 4 cores, 16 GB), with all downloads in place. The unchanged code came from `parc-extension` at ac1bec0. Built twice before any change, it gave the same 67 published files. Tests with Villeray, La Petite-Patrie and Parc-Extension on the machine. Code: branch `faster`.

**Method.** A profile of each slow step before touching it, one cause at a time, and each step run again on the kept inputs of the first build and compared by hash.

**Outcome.**

| | Before | After |
| --- | ---: | ---: |
| Whole build from an empty work folder | 638 s | 215 s |
| All steps added up | 632 s | 346 s |
| Build when nothing changed | the steps after `extract` ran again | 2 s |
| `npm test`, three areas | 411 s | 183 s |
| Largest memory of the machine, build | 3.9 GB | 5.6 GB |

All 67 files are the same byte for byte. The tests make the same assertions and the same 12 fail. The goal of one minute for `npm test` was missed by far.

**After the merge of main.** Main at 529b019 changed the fences of the lanes, the signs and several checks. So Parc-Extension was built from an empty work folder with the code of main and with the merged code, on the same machine, and compared again: 558 s and 176 s, all 67 files the same, at most 3.7 GB and 5.0 GB. Of the kept files in between only the time noted in the GeoPackages differs. `npm test` took 337 s with main and 169 s with the merge, and the same 13 fail in both.

**What the time was spent on.** Hardly ever on what a step is about. Nearly always the same answer was worked out again for each thing, or everything was measured before anyone asked whether it is near: all quarters for each node of the map, all walls for each point, all wires for each wire, the exact circle in every sidewalk to find the narrow ones, the union of all buildings for each playing field. These gave about a third of the gain. The rest comes from processes and threads within a step, and from steps beside each other.

**What else came out.** In a fixed order nobody sees what a step reads without naming it. Once steps ran beside each other, the lists of street works came out ten times too long and the ground lacked the strip of the neighbours. `strace` showed 26 of the 42 steps reading files that they did not name, their own downloads and stores among them, and 8 naming files that they never open. [`opened.py`](neighbourhood/opened.py) finds such files again.

**What did not help.** Threads for reading maps and outlines, which is plain Python and holds the lock (`around` stayed at 41 s until these went to processes of their own). Threads for the unions of `plain_streets` (one second). More test processes than cores less one: the same time and 2.5 GB more.

**Still slow.** `plain_streets` joins the outlines of all buildings around the map in one piece. Joining only those near a street may order the corners differently, so it was left alone. The tests need about 700 seconds of processor time, spread over 120 files: simulated minutes of traffic, and whole towns built as solids for three areas.

**Limits.** One area on one kind of machine. The Mac has not run this code. Hashes were compared on Linux only.

**Next test.** Build another area with `BUILD_JOBS=2` on the Mac while its other programs run, and compare it with a build of the old code there.

<a id="two-batches-of-petite-patrie"></a>
## 2026-12-26 | How many of the first 633 homes read in La Petite-Patrie are good enough to show?

**Question.** Batches b01 (avenue Christophe-Colomb) and b02 (De Chateaubriand and part of De Gaspé) were read by Sonnet. Which of their drawings go on the map, and what do they change around them?

**Inputs.** 633 homes with Mapillary photos. The rules of 94449a3. The published map as the version to beat.

**Method.** All homes that passed the checks were drawn and photographed from the sidewalk. Sonnet looked four times at each drawing beside its photo, and one "not my home" was enough to leave it out. The 150 homes whose roof changed when the refused ones left were photographed and judged again. A sample was judged blind against the published map, in both orders.

**Outcome.**

| | homes |
|---|---|
| read | 633 |
| passed the automatic checks | 571 |
| drawn and judged | 568 |
| **on the map** | **466** |
| refused beside the photo | 102: roof line, cornice, gable or dormers 28, stairs 24, doors and windows 23, porches and balconies 19, materials and ground floors 8 |

Of 60 accepted homes drawn at random, all 60 were closer to the photo than the published front, and no published front was sound. The rules of 94449a3 brought the refused of b01 from 61 of 250 to 35 of 251. In the second look 6 of 150 homes got two votes against them that they did not get in the first: all 6 were closer than the published front, so they stay.

The area's files grow from 20.0 to 24.3 MB, but a visitor loads homes by square: 23 KB more at the start, and the largest square is 164 KB (278 KB in Villeray).

**Counterexamples.** The homes read here also lend to the plain ones around them. One with a rail through its handrail and a step in its porch passed both on to 48 others. `homes.mjs` lends no such drawing now, as it already did for those of Villeray. The credits of the 27 homes drawn before were lost when others joined them, and stay now.

**Limitations.** Plain homes borrow differently and are no better for it: of 50 on avenue De Lorimier 17 came closer to their photo, 19 less close and 14 stayed even. Three more poles stand in an invented rear gallery (`leftovers.mjs`), and 15 more borrowed porches reach into the building beside them (26, from 11). One reviewer model both read and judged.

**Next test.** Draw the refused homes again with the second set of rules for stairs, terrace doors and unseen ends.

<a id="cloud-build"></a>
## 2026-12-26 | Does a neighbourhood build on a cloud machine, and what breaks there?

**Question.** Every build so far ran on a Mac. Can a Claude Code cloud session (Ubuntu 24.04, 4 cores, 16 GB, no graphics chip) build Parc-Extension from open data alone, and which rules break in an area that shares an edge with both built ones?

**Inputs.** The archives of 26 December with the city's files, the 2018 orthophoto and the built neighbours. OpenStreetMap of the same evening. No Mapillary key, no photo, no reading. The dated BIXI lists came in an archive, as the web archive refuses the machine. Code: branch `parc-extension`, from 35695a7.

**Outcome.** It works. The 42 steps take 15 minutes of work, a quarter of it waiting for OpenStreetMap. The step with the largest memory is `around`, with 3.4 GB. Nothing was killed. What broke on the way was the network: two hosts reset every connection and one refuses a file now and then ([list](CONTRIBUTING.md#8-on-linux-or-in-a-claude-code-cloud-session)). La Petite-Patrie passes all its rules on the same machine.
**Outcome.** It works. The 42 steps take 15 minutes of work, a quarter of it in `gather`, which downloads. The step with the largest memory is `around`, with 3.4 GB. Nothing was killed. What broke on the way was the network: two hosts reset every connection and one refuses a file now and then ([list](CONTRIBUTING.md#8-on-linux-or-in-a-claude-code-cloud-session)). La Petite-Patrie passes all its rules on the same machine.

**What changed for every area.**

- OpenStreetMap is asked through three servers, and a busy one is left alone for as long as it says.
- Lanes are counted in `measure.py` like widths and heights. `4;3` lanes used to count as unknown.
- A yard fence stops before a trunk that stands just past its end, and before a thick one half a metre behind its line. Three stood in trunks here.
- Six rules leaned on Villeray or on the machine: a line at x = 172, seven streets round a block, buses on main streets, a parked car in the way of some station, headings compared without the full turn, and a value read before Node 22 had reached it.

**Counterexample.** The side streets with a bus looked like stops given to the wrong street. The STM's names say otherwise: 54 of 56 stops stand on the street that is named first, and the lines do use Bloomfield, Champagneur and Ogilvy. Two are wrong, Jean-Talon / Wiseman and Jarry / de l'Acadie, because a stop goes to the street whose middle is nearest and a wide avenue has its middle farther away.

**Still reported.** Four rules of `bustle`. One crossroads that the city does not list with walking signals shows a walker the light of the other street. At one six-legged crossroads 13 of 47 people set out late. One car touched one walker at a painted crossing in five minutes. One of five people who wait looks away, as they do at a quarter of the crossings in all three areas (Villeray 13 of 51), but the rule looks at a single one.

**Limits.** No picture was compared with a photo. Without a key the area has no traffic signs from photos. Pictures were drawn by the processor at half size.

**Next test.** Build the next area from a clean session with the repaired code, without a stop. Give a stop to the street that its name puts first.

<a id="one-lit-city"></a>
## 2026-12-26 | Can the whole island look like one lit city at night, without a lamp more?

**Question.** From high up at night a dark rectangle lay round the detailed areas, and the city beyond glowed in one flat yellow. By day the detailed ground ended in teeth of 8 m, plain to see along Crémazie. Can both edges go, at the same frame time on a phone?

**Cause.** The picture that holds the light of the street lamps had steps of a fixed size and covered 4.1 by 3.6 km, too little for two areas. Outside it the ground read one constant value. The teeth came from sharing out the ground by whole cells of 8 m.

**Method.** The lamp picture now stretches over all lamps that are up. Beyond it, the plain city takes its light from the street surface in its own ground picture, with pools of light along the streets and lit points far off, so no lamp is added. The detailed ground knows how far each point is from the open edge and stops 5.7 to 6.5 m inside it, with the plain ground continuing beneath. Brightness was averaged over the pixels inside and outside the areas. 43 places, every 330 m along the open edge, were seen from 150 m up, by day and in winter. Phone frames (390 by 844, three pixels per point, development server) were timed in two alternated rounds, reading one pixel back after each frame so that the graphics chip had finished.

**Outcome.** From high up at 23:00 the mean colour is 48/42/34 inside and 44/37/27 outside. No rectangle shows at night, dusk, dawn or on a winter night. None of the 43 places shows teeth, by day or in winter.

| phone, mean frame of the two rounds | before | after |
|---|---|---|
| day, high up | 14.5 and 17.3 ms | 15.1 and 15.7 ms |
| day, at the edge | 8.2 and 6.3 ms | 8.1 and 8.4 ms |
| day, low | 8.9 and 6.8 ms | 8.5 and 7.9 ms |
| night, high up | 15.3 and 17.0 ms | 15.3 and 18.0 ms |
| night, at the edge | 7.8 and 7.6 ms | 8.6 and 6.3 ms |
| night, low | 7.9 and 12.2 ms | 8.3 and 8.5 ms |

The two rounds of one version differ more than the two versions do. Each area adds a picture of about 230 KB.

**What failed first.** Frames timed without waiting for the graphics chip mixed drawn and skipped ones, and their median said nothing. A wide wavy edge read as scallops, so the band is narrow. Pools of light moved too far off the middle of their square were cut at its border. Without the flat glow, the second area stood dark for more than 9 s after the page opened high up at night: its lamps joined after all its furniture was made, and the picture of all lamps waited for the sharp one around the viewer. Lamps now join first, and from more than 512 m away the picture of all lamps goes first.

**Limitations.** On the busy mini, at 14 frames a second, one of the pictures taken every 1.2 s still shows the second area dark as it comes up. The frame times were measured before the lamps joined earlier. The pools beyond the areas do not stand where the real lamps are. The mini did other work during the timing, and no real phone was used. The heap was read without a forced clean-up and swings between 250 and 750 MB in both versions, so only the size of the new picture is known.

**Next test.** Open the night view on a real iPhone, and look at the edge again once a third area is up.

## 2026-12-26 | What are the pure black patches on the ground, seen from above?

**Question.** Black shapes like buildings lay in the parking lot near Jean-Talon and Saint-Denis, along Papineau and elsewhere. Which surface is it, and is it one fault?

**Method.** A browser flew over both areas in 33 steps, 750 m up, and a program listed every connected patch of pure black pixels with the fuel station nearest to it. The code before the repair was swept by day at 1440 px, the repaired code by day, in winter and at night, at 1440 and 390 px. At night a white light from everywhere was added, so only a surface that cannot take light stayed black.

**Outcome.** 23 of the 33 views had such patches, all of them at fuel stations. The simple canopy and shop drawn for the distance closed their roofs with bent sheets that had two corners in one place. Such a corner has no direction, and the graphics chip then paints the triangle black. The roofs also faced the ground. `Kit.lid` now draws a level surface from any outline, with every corner facing up. At night a second fault showed: walls of buildings beyond the detail that are shorter than 70 cm divided the light of their windows by nothing. Their bays now keep some width. After both repairs one of the 198 views still had 7 black pixels, a bare tree in the shade.

The blue wall round the detailed part is now drawn only for someone in the street or at the wheel. From above no line crosses the city.

**Limitations.** The program sees only pure black of six pixels or more. From high up at night the ground around an area is still darker than the rest of the city, with a straight edge along the rectangle of its map.

**Next test.** Let the two grounds take the same light at night, and compare them across that edge.

<a id="one-continuous-city"></a>
## 2026-12-26 | Can two neighbourhoods stand in one scene without a veil, on the memory of a phone?

**Question.** Crossing from Villeray into La Petite-Patrie [showed a veil for 3.5 to 12 s](#next-area). Can the next area come up while someone drives towards it, without long frames and without a heap that grows at every crossing?

**Inputs.** The published files of both areas and the light tiles of the island. Headless Chrome on the mini: a desktop of 1280 by 800, and a phone profile of 390 by 844 at three pixels per point with the processor four times slower. The old version is 0d4c4e6, the new one 5ff6566. A script moves a car at 38 m/s along a fixed line.

**Method.** One renderer and one traffic simulation for all areas. Each comes up and goes as a whole. Its work beside the drawing is cut in steps, and all jobs together share a third of each frame.

**Outcome.** One page, one scene and no veil at the wheel, on foot or in flight.

| | old, inside Villeray | new, same stretch, neighbour comes and goes |
|---|---|---|
| phone, median frame | 26 to 34 ms | 27 to 34 ms |
| phone, longest frame of a leg | 64 to 130 ms | 142 to 192 ms |
| desktop, median frame | 12 to 13 ms | 13 to 14 ms |
| desktop, longest frame of a leg | 34 to 281 ms | 33 to 43 ms |
| phone, heap once settled | about 265 MB | 260 to 283 MB with one area up, 341 to 360 MB with both |

On the phone these are 12 old legs and 4 new ones, driven at different times and the new ones with a profiler on. On the desktop they are 4 legs each, in one alternated round. In that desktop round both areas stayed up. The longest phone frame was 590 to 924 ms before the work was cut up. The page opened sooner than the old one in three rounds out of three on both profiles.

**What failed first.** The first baseline was void: its line began at the border, so the old version had crossed into the other area and was measured with a different city around it. Each background job kept to 7 ms, but several ran between the same two frames. An area that was disposed of while still in the scene was drawn a few more times, which sent its pictures back to the chip for good. three.js does not delete a picture that it did not make itself, so each return left the compressed materials of the monuments behind.

**Limitations.** The target of no phone frame over 100 ms is not met: 2 to 5 frames a leg are longer while an area comes up or goes, and 1 to 3 on a drive over the border. The first seconds at the wheel after opening are slower too, because the neighbour comes up just then. With both areas up a phone holds more than the 300 MB aimed for. The heap still grows by 2 to 5 MB for every return, cause unknown. Nothing was measured on an iPhone, and only two areas were tried.

**Next test.** Draw only a radius of each area in detail, repeat the ten legs with a third area, and drive over the border on a real iPhone.

<a id="fences-on-streets"></a>
## 2026-12-26 | Why did the fences of a back lane stand across Jean-Talon?

**Question.** Just east of Saint-Laurent the fences of a yard ran over both roadways of Jean-Talon. Is that one odd lot, or a kind of mistake?

**Method.** `onStreets` in [`border.mjs`](street/border.mjs) walks every fence, line of weeds and thing of the lanes of both areas in steps of 25 cm, and counts those that stand on a roadway or sidewalk of either area, more than 45 cm from its rim.

**Cause.** [`lanes.py`](neighbourhood/lanes.py) set fences on the lot lines of the assessment roll and looked only at houses, parked cars and the surveyed surface of the lane. Some lots of the roll reach over a street or over a part of a lane that the condition survey leaves out. It never read the outlines of the streets.

**Result.** 52 fences, 61 lines of weeds and 4 things before, none after. A fence now ends at the rim of any roadway or sidewalk in view, also one of the neighbours. What is left of a lot line beyond a street only keeps its fence where a lane runs along it: at Jean-Talon the rest would have crossed a front lawn. In La Petite-Patrie 152 fences were cut or left out and nothing else moved. In Villeray the published lanes were older than its poles, cars and bins, so building them again also moved some 1,200 of 18,000 fences and 35 bins, and tied 270 house wires to a pole that had hung from none.

**Counterexample.** Cutting at the exact outline would have opened hundreds of good fences: the roll and the survey draw the rim of the same lane up to 30 cm apart. Two roadways of the survey also lie a few centimetres apart in places, and a line in that crack passed for private ground. Measuring the crossing on the lot line instead of where the fence stands, a hand further off the lane, took 200 good fences away.

**Limits.** Poles come from the lines of the lanes in `street_life.py`, sheds from the outlines of the city and yard trees from the height survey. Those were counted and left: 4 poles, 6 yard trees and 16 sheds reach onto a sidewalk.

**Next test.** Ask the same of the next area before it is published.

<a id="over-the-edge"></a>
## 2026-12-26 | What does one area have to know of the next to draw a shared street right?

**Question.** Every street axis is in one file, yet areas come and go while someone drives. Which drawings come out differently alone than on a map of the whole city, and can each area get them right by itself?

**Method.** The sign plan and the street works ran for Villeray and La Petite-Patrie alone, and again with the axes, stops and permits of both. [`beyond.mjs`](street/beyond.mjs) then wrote for each area what lies over its edge (streets within 150 m, things within 40 m), and both ran a third time.

**Result.** For Villeray and La Petite-Patrie: name posts with a wrong or missing arrow 13 and 22, then 0. Plates that hang the wrong way 8 and 20, then 0. Missing tabs below stop signs 3 and 3, then 0. Of the summer's permits one more is shown, and two moved to a nearer block of the street that they name. Each stands in one area. In winter nothing moved. The files take 13 kB each. Wheel tracks, slush and paint were right already.

**Counterexample.** With more streets in view, a closure of one block of Jean-Talon ran on for six: it turned around at Saint-Hubert and came back along the other roadway. The order of the streets in the file decided it. A stretch now goes straight on and never turns back.

**Snow on the asphalt.** Pictures of Saint-Denis showed heaps of snow in the middle of the road. Where two roadways run side by side with only paint between them, each drew a bank along its own edge: 2.7 km in both areas, 136 m of it with the other street in the other file. A kerb now has no bank where the ground 1.2 m past it lies 1.5 m or more inside another roadway. Against the sidewalk outlines, that takes away 2.9 km on asphalt and 0.4 km beside a kerb, mostly narrow medians, of 306 km.

**Limits.** Rented bicycles and fuel stations over the edge count only while their area is up. None stands on a street of the other area today.

**Next test.** Three areas that meet at one crossing.

<a id="refused-homes-by-class"></a>
## 2026-12-26 | Why do judges refuse 60 of 250 homes on Christophe-Colomb, and which causes are one rule each?

**Inputs.** The 260 homes of avenue Christophe-Colomb read by Sonnet, 250 of them drawn and 60 refused. No new requests, no build of the map. Each home was drawn alone, as a flat front view, beside its photo. Villeray's 3,970 readings were drawn before and after every rule (13 seconds, 425 MB) to see what else moves.

**Classes.** Bays and set-back parts 9, gable colour 7, roof edge 7, basement doors 6, stair on the wrong side or drawn twice 6, missing second stair 5, shop fronts 5, balconies or porch of one part 4, materials 4, extra or missing openings 3, arches 2, canopy or wall before the entrance 2.

**The reading was usually right.** In about half of the homes the reader had measured the thing the judge missed, and the drawing lost it:

| What was lost | Rule | Refused homes it answers |
| --- | --- | --- |
| The gable's facing ran down the whole wall | It ends at the feet of the gable | f125 f127 f128 f137 f139 f152 f154 |
| Second and third stairs | Every stair from the first upper storey is drawn, also two from one balcony | f009 f037 f054 f080 f239 |
| Low basement doors became windows | A door that stands on the ground is drawn 150 cm high, and its hood hangs above it | f023 f196 f232 f248, the door of f110 |
| Cornices were always beige and stopped at a bay | Cornice, finials and roof edge take their measured colours, and the cornice follows the bay | f004 f076 f077 f199 |
| A blank copy of the mapped bay stood before the front | A shared roof is divided afresh when homes are added to it | f171 f186 |
| Wall between shop windows | Gaps of 40 to 200 cm between the measured windows stay wall, except beside a set-back door | f103 f163, the windows of f218 |
| Balconies and canopies inside a projecting section | They start at its front | f101 f207 |
| A canopy at the joint of two mapped walls | It is kept | f093 |

**The roof fault grows with every batch.** A home kept from an earlier release still carried what was left of its roof at that time. Added homes then got their own share and the old remainder was drawn as well, bays included. One roof of this avenue had it. A build that adds batch after batch would meet it again and again.

**Side effects.** In Villeray no home is newly held back, 7430 Lajeunesse comes back, and 50 of the readings keep an opening or a stair that used to be dropped. 105 get a canopy that was hidden inside the section it hangs on, and 28 get a wall between shop windows. On Christophe-Colomb 6660 is no longer held back.

**Limits.** The flat view shows that the named fault is gone. It is not a judge's verdict, and turned faces of bays look ragged in it. The judged set is the set the rules were found on. Pitched roofs over a stepped front (6664) were left alone: 1 home here and 12 readings in Villeray. Arches over a loggia are only mentioned in the reader's free text, so they need a field of their own.

**Two homes that read the same stair.** When the middle of the stair's head is worked out on the map for both neighbours, one shared stair lies 2 to 4 cm from itself and two real stairs lie 86 cm or more apart (26 pairs on this avenue). Three pairs are one stair drawn twice, and one of these homes was refused. No rule yet.

**Next test.** Draw and judge the 60 again. Then take the stairs read twice.

<a id="spirals-towers-rows"></a>
## 2026-12-26 | Can rows of homes settle a displaced photo, and what do spiral stairs and towers need?

**Inputs.** Villeray's readings, the 50 homes of La Petite-Patrie and 260 homes of avenue Christophe-Colomb. No new requests. Private builds only.

**Rows: not good enough, nothing added.** The prepared pictures of two neighbours were matched with the matcher already used between photos, which tells how far one lies from the other on the map. The trial ran on 90 of 110 drawn pairs of next-door homes whose place is known, and stopped there on a time limit. 73 gave a match. Without a limit on the distance, 25 of them are off by more than 1.2 m, often by whole homes, because the fronts of a row repeat. Of the 53 that place the neighbour within 5 m, 48 are right. The five others miss by 1.5 to 4.8 m, which includes the half home the method had to settle. Requiring many matches over a wide strip does not help (17 of 19). One neighbour is therefore no ground to release a held home, and few of the displaced ones have two that overlap. Villeray has 28 such readings, but many of those homes are already drawn from another reading. Among the 260 homes of Christophe-Colomb there is one, 6973.

**Spiral stairs.** [`spiral`](neighbourhood/house_climb.py) winds a curved stair round a pole when it comes down 6.2 m or more and its foot stands within 0.3 of that height from its head. The numbers separate well: in 1,928 readings with a measured stair, no other curved stair from that high has its foot nearer than half its height. The stair stands beside the end of the balcony, or before it where the lot leaves no room. Five homes have one, and all five show a spiral in their photo: 2457, 2469 and 2473 Jean-Talon Est, 8476 Saint-Hubert and 5855-5865 Saint-André. The last one was wrong in the [test on 50 homes](#petite-patrie-fifty). 8476 Saint-Hubert had been refused beside its photo for this very stair. 2473 Jean-Talon Est stays held back for its width. Christophe-Colomb has none, so the rule has no fresh confirmation yet.

**Towers.** The tower at 502-514 Jarry Est is not narrower than its base. It is as wide, and stands behind it. Width, doors and mapped height each say that it is 1.20 to 1.25 times farther than the base, and the model of the station built by hand is 37.6 m wide as well. The laser sees two roofs over the address and gives no height, so only two measures were left and three are needed to overrule the neighbours. The height on the map now stands in for the laser when all three agree. Four homes of Villeray take another scale: this one, 8259-8269 Saint-Hubert, 8150 Lajeunesse and 8267 De Chateaubriand.

**Outcome.** Villeray goes from 2,940 to 2,941 drawn homes with none lost, and 2,942 once 8476 Saint-Hubert is no longer refused. About 160 homes change, half of them by a centimetre or less: homes read together share the height of their ground, and it moved.

**Limits.** A spiral from the first upper floor, such as 2363 Bélanger, has the same numbers as a stair that turns back under its balcony and is still drawn like one. The number of turns is a usual one, not a measured one. The tower's ground floor takes the scale of the tower, so its openings come out about a fifth too large. The viewer shows the station's own model there.

**Next test.** Look at the spirals that the 5,200 homes of La Petite-Patrie bring. Ask the reader for a spiral by name if those from the first floor turn out to be common.

<a id="single-photo-homes"></a>
## 2026-12-26 | How many more homes can be drawn from one or few photos without letting wrong drawings through?

**Question.** In the [test on 50 homes of La Petite-Patrie](#petite-patrie-fifty), 13 of 43 readable homes were held back and three more were refused by judges. Which of these were good readings, and what shared rule tells them from the bad ones?

**Inputs.** The same 50 homes with both models' readings, 260 homes of avenue Christophe-Colomb read by Sonnet afterwards, and Villeray's 3,970 readings (2,907 drawn homes) as a check. New requests: 18 to read four held-back homes a second time, and 40 for Sonnet to judge twenty drawings twice.

**The held-back homes, by cause.**

| Cause | Homes | Now |
| --- | --- | --- |
| The camera stood 1.17 to 1.47 times farther than recorded, and no neighbour could tell | 6 | drawn |
| The home is wider than its mapped wall, and its height is right | 2 | drawn |
| An end read at a tree trunk, or two halves of neighbouring homes read as one | 3 | held back |
| The photo lies about half a home off, so it may show the one next door | 2 | held back |
| Leaves hide most of the front | 2 | held back |
| A spruce, a moving truck, a cyclist's back | 3 | nothing to read |

Some homes count under two causes, as the two models failed on them differently.

**The seven without a picture** have none that can be used. Four only have a phone that looks down the road. For two, Mapillary's place for the photos and their own GPS are 14 and about 55 m apart. The last one has a single photo, 25 m to the side. Laid out by their GPS, four photos of 5984-5986 rue Saint-André show a street corner.

**What changed for every home.**

- **Scale.** A home without neighbours on the same drive takes its scale from three measures of its own: mapped width, surveyed roof and the usual height of its doors. The middle one counts, or two that agree within 12%. A home with neighbours leaves their scale only when all three agree with each other and not with them. On Villeray the middle measure is more than 10% off the neighbours' scale in 8% of homes, against 20% for the recorded distance.
- **Next door.** A home whose photo lies more than 0.45 of its width from its mapped place is held back. So is one whose end cuts through both a door or window and a balcony. This second rule finds two readings among all of them, and both are two half homes.
- **Hidden parts.** Up to a third of the openings may be inferred, from a fifth, where both ends show and the width agrees with the map within 12%. A wall may reach far past the map when both its ends are in the picture.
- **Bays.** The side windows of a slanted bay are nearly edge-on to the camera and were dropped as slivers. They get the width they have on their own wall.
- **Gables.** A window over the eaves is not a storey. It now asks for the gable to be measured, and the home waits until it is.
- **Stairs.** An upper stair that climbs to a door just beside a balcony lands at that door.

**Outcome.**

| | Opus before | Opus now | Sonnet before | Sonnet now |
| --- | ---: | ---: | ---: | ---: |
| One photo (10 homes, 4 with a usable picture) | 1 | 3 | 2 | 3 |
| Two to four (10 homes, 9 with one) | 4 | 6 | 3 | 4 |
| Five or more (30 homes) | 25 | 28 | 25 | 28 |
| Drawn, of 43 with a picture | 30 | 37 | 30 | 35 |
| Of these, wrong against the photo | 2 | 2 | 2 | 2 |

Still wrong and let through: 5855-5865 rue Saint-André with both models (a spiral stair drawn as a long straight one), 6857-6859 rue Chabot with Opus (mostly leaves, layout uncertain) and a shop front that Sonnet invented. Before, one of Opus's two was the stair of 5956-5960 avenue Christophe-Colomb, which now lands at its door. Of the twenty drawings that Sonnet judged twice (recovered, or refused before), it also refuses Opus's 6545-6547 rue des Écores for one arched window and is split over Sonnet's 6595-6597 rue des Écores for its stair. Both look right to the reviewer.

On Christophe-Colomb 19 of 260 homes were held back and 10 are now, once the gables of nine homes are measured.

**Villeray.** Rebuilt in a private folder with these rules, 45 homes come in and 12 go, from 2,907 to 2,940 (the 11 drawn by hand included). 1,169 drawings change, mostly by a few centimetres at the ground: the height moves more than 5% in 86 homes and more than 10% in 34. Eight of the twelve that go may be the home next door.

The stricter width check of this morning would by itself drop four homes. Two were right and are back, 7540-7544 avenue Papineau and 955 rue Jarry Est: their roof, doors and width agree that the camera stood 1.8 and 1.2 times farther away. Two stay out, as their mapped wall is much wider than what is drawn on it: the tower at 502-514 rue Jarry Est by 26% ([it stands behind its base](#spirals-towers-rows)), and 8025-8027 rue Boyer by 28 to 49%.

**Reading a held-back home again is not a way out.** Four homes were read a second time by Sonnet. Three were held back again. The fourth, two half homes, came back fitted to the marks of the map and passed every check of that moment. The rule about ends that cut through a balcony comes from it.

**Limits.** The reviewer is an Opus agent. The rules were found on these homes, and Christophe-Colomb and Villeray are the only check that they carry over. A photo that lies half a home off cannot be settled by itself, even with 17 aligned photos (6636-6638 rue Chabot).

**Next test.** Match a whole row at once, by party walls, gaps and roof heights, to settle which home a displaced photo shows. Draw spiral stairs.

<a id="petite-patrie-fifty"></a>
## 2026-12-26 | Can Sonnet read and judge the homes of another neighbourhood as well as Opus?

**Question.** On homes that nobody chose, does Opus 5.6 read better than Sonnet 5.6, can Sonnet also judge the drawings, and what does each cost? Can a single photo be enough?

**Inputs.** 50 homes of La Petite-Patrie drawn by lot, by the number of Mapillary photos in front of them: ten with one, ten with two to four, thirty with five or more. 793 photos. Both models got the same pictures, prompts and six worked examples. Code: the commits of 26 December on `photo-reader`.

**Method.** One reviewer (an Opus 5.6 agent) counted openings, balconies, stairs and storeys on each photo and wrote the wall material down before any reading: 243 answers, with nothing noted where the photo hides it. Each model then ran the whole pipeline. Ten homes were read a second time. Both sets were drawn and pictured from the sidewalk. Opus and Sonnet each judged the 31 homes drawn by both, twice, with the order swapped, and both judges did it all again. The reviewer judged the same pairs without knowing which was which, before seeing a verdict.

**Outcome.** The models read equally well.

| | Opus | Sonnet |
| --- | ---: | ---: |
| Homes with a usable picture | 43 of 50 | the same 43 |
| Exact answers, one photo | 19/19 | 18/19 |
| Exact answers, two to four | 29/29 | 29/29 |
| Exact answers, five or more | 192/195 | 191/195 |
| Ten homes, first and second reading | 44/46, 43/46 | 44/46, 44/46 |
| Opening edges against its own second reading, median | 1.4 cm | 1.4 cm |
| Drawn after the automatic checks | 30 | 30 |
| Also sound for at least one judge | 27 | 27 |
| Closer, reviewer (20 even) | 9 | 2 |
| Closer, Opus as judge (4 even) | 17 | 10 |
| Closer, Sonnet as judge (11 even) | 9 | 11 |
| Tokens per home read | 64,000 | 66,000 |
| List price per home read | $0.45 | $0.25 |

Sonnet made one real mistake: it read two halves of neighbouring homes as one, and the width check held it back. The rest of the differences are trim. Sonnet gave one porch fat columns and one plain front a bakery window.

**Judging.** What matters is which drawings to refuse. The reviewer refused 9 of 62. Sonnet caught all 9 and refused 6 others, Opus caught 8 and refused 10 others. Asked again, Opus gave the same answer on 61 of 62 and Sonnet on 58. On which drawing is closer, the judges agree with each other on 15 of 31 and pick opposite ones on 3, so that question mostly has no answer here. A judged pair costs $0.042 with Sonnet and $0.065 with Opus.

**One photo.** Of the ten, four are flat phone photos that look down the road and never show the home, and two stand where nothing can be seen. One shows leaves. Three could be read, all their counts right, and one drawing (6251-6255 rue de Bordeaux) is good. The other two came out with half a wall of blank brick with Opus.

**What changed for every home.**

- A photo that Mapillary placed more than 10 m from its own GPS now only serves a home that has nothing better. There are 22 of them here and none in Villeray.
- Short pieces of one outing share the camera's lean. One front leaned 35 degrees without it.
- A home that the photo shows much narrower than the map is held back. The check never heard about these, and that is where the blank half walls came from. 56 of 3,125 Villeray readings have such a width. Those that no other check on the scale explains will drop out at the next rebuild.
- Drawn homes and photo credits are kept for each neighbourhood, and another build of the map no longer erases them.

**On the map.** 27 of Opus's homes are in La Petite-Patrie: 22 with five or more photos, 4 with two to four, 1 with a single photo. The generic homes around them borrow differently now, and one more invented rear gallery stands in a lane pole (13 in `leftovers.mjs`, from 12).

**Cost at scale.** 4,945 of 6,574 homes in La Petite-Patrie have at least one photo that should show them. At about $29 of list price for 1% of a week of the plan (measured on 804 homes in Villeray), reading them takes about 43% of a week with Sonnet and 77% with Opus. For 50,000 homes that is about 4 weeks or 8. Judging each home once adds about a sixth to either.

**Limits.** The reviewer is the same model as one of the readers, which can favour Opus in the counts and in the blind look. That balconies at ground level do not count was settled after the readings, for both models alike: neither the counts nor the readings had said so. 50 homes cannot show a difference of a few percent. The share of the plan is an estimate from list prices.

**Next test.** Straighten the scale of homes with one photo by their surveyed height instead of holding them back, and see how many of the 99 in La Petite-Patrie come through.

<a id="where-areas-meet"></a>
## 2026-12-26 | Can two neighbourhoods that are built apart fit together along the street they share?

**Question.** Villeray and La Petite-Patrie meet in the middle of Jean-Talon, Bélanger and Papineau. What is missing, doubled or cut along those 3.3 km, and does one rule settle it for every area to come?

**Method.** [`border.mjs`](street/border.mjs) puts the files of both areas in one frame and compares them. The rule is in [`seam.py`](neighbourhood/seam.py): a thing belongs to the area whose quarter holds its middle, and an outline that only touches a listed quarter to the nearest one. Each area is built with 150 m of its neighbours in view and gives their part back ([README](street/README.md#where-two-areas-meet)). Villeray was gathered by hand, so only the 30 m along the edge come from the new build ([`graft.py`](neighbourhood/graft.py)).

**Result.**

| Along the edge | before | after |
|---|---|---|
| in both files | 43 road pieces, 75 crossings, 102 painted lines, 59 drains, 59 covers, 29 racks, 26 bins, 12 cars and more | nothing |
| in the file of the wrong side | 1,192 bins, 768 painted lines, 245 poles, 74 crossings, 53 road signs and more | nothing |
| traffic drawn by both | 1,316 m | 150 m, the last metre or two of side streets that end at one point |
| height of the ground, 2,492 nodes within 24 m | 2,051 differ, by up to 5.87 m | equal |
| ground picture within 10 m, mean difference of 255 | 6.8 | 2.2 |
| lawn and street edges, the same | 20.5 | 1.5 |

Within 20 m of the edge both builds work out the same axes, crosswalks, islands, hydrants and racks. Of some 200 lamps and 450 parked cars, 3 lamps and 17 cars stand elsewhere in the other build, so a gap or a tight pair is possible there. On the joined map no two cars overlap, and 153 of 155 ways over a street with lights see their walking signal.

**What was wrong at the root.** A street along the edge had one kerb. Its width was measured to a sidewalk on one side and guessed on the other, so lanes, parked cars, lamps and signals of the two files disagreed even where both had them. Sorting the published lists by side would have kept that. The heights differed because each file filled the ground beyond its quarter from the nearest known metre, and the lawns because each area took its own middle colour.

**What changed in Villeray.** No home and no drawing. Beyond 30 m from the edge, only what stands in La Petite-Patrie left: 536 bins, 106 poles and their wires. The ground pictures were encoded again, and shades spread up to a few hundred metres from the edge mostly by a level or two of 255. The surroundings (`around.bin`, `streets.bin`) were built again, since they meet the ground of the map at its border.

**Limitations.** In a viewer that shows one area at a time the far side of Jean-Talon now has the plain houses of the surroundings and none of its lamps, cars or signals: the files are made to be shown together. Only one pair of areas exists, and a corner where three meet is tested on made-up squares. The two ways without a walking signal lead over Jean-Talon beside Saint-Denis. Three more poles stand in a rear gallery in La Petite-Patrie, 16 together with the homes drawn there from photos (`leftovers.mjs`).

**Next test.** Build a third area that touches both, and see whether the corner fits without a change to the code.

<a id="whole-island"></a>
## 2026-12-26 | Can the whole island be drawn from open data in one light layer?

**Question.** How much of every block, building and street on the island do public records describe, does it look like Montréal from the air and from a car, and does it fit a phone?

**Inputs.** The city's roof outlines, assessment roll, roadways, sidewalks, street axes, parks, public trees and 2015 surface heights; OpenStreetMap (extract of 19 December 2026) for what the city does not map, bridges, rail, water and shops; Terrain Tiles for the relief outside the survey. No photo was read and nothing was corrected by hand. Code: [`neighbourhood/island`](neighbourhood/island) and [`street/app/villeray/island`](street/app/villeray/island) on branch `island`.

**Method.** Each building gets height, roof slope, kind and wall colour from the records, and the shader draws its front. Tiles of 512 m, 2,048 m and one file for the island hold outlines only: the page paints the ground and builds the shapes. Kerbs, lines, parked cars, lamps, stairs and balconies follow from the mapped roadway and the kind of building when a tile is opened. [`report.py`](neighbourhood/island/report.py) compares every borough and municipality with the roll.

**Outcome.** 396,257 buildings, 86% with a measured height (96% of the roof area). Of 321,266 built lots on the roll 99.7% have a building. 5,894 km of streets, of which 93.8% have a mapped width. 336,842 listed trees and about 504,300 other crowns. 2,528 near tiles of 12 KB each (largest 45 KB), 183 middle ones, 43 MB in all. Eight streets on a phone took 0.6 to 1.7 MB each and drew 0.7 to 1.4 million triangles.

**What failed first.** The St. Lawrence was missing: its outline leaves the extract, so its banks are now closed at the frame. Houses had flat roofs in 73% of cases while slopes were measured along one ridge; measured point by point 91% slope. Sheds took the storeys of the house on their lot. Bare streets looked like a model from a car although every front was right: kerbs, parked cars, lamps and stairs changed that more than anything on the walls. They cost no download.

**Limitations.** Fronts, cars, lamps, stairs and balconies are plausible, not observed. Buildings after 2015 stand at the height the roll or OpenStreetMap implies. Few heights are measured in L'Île-Bizard (68.5%), Rivière-des-Prairies–Pointe-aux-Trembles (70%) and Pierrefonds (72.8%). Anjou, LaSalle, Montréal-Nord, Saint-Laurent, Outremont, L'Île-Bizard and the municipalities list almost no trees. Shops are where OpenStreetMap has them. 72 middle tiles are larger than 60 KB. On the test page `/island-look` lamps light no ground at night. Checked by eye at about twenty places, in headless Chrome only. Landmarks with a shape of their own come out wrong: the list is in the [backlog](BACKLOG.md#island-landmarks).

**A second result.** A trial of the detailed pipeline on Outremont ran through in 662 s. 24 map rules failed there. The three places that decode the regional orthophoto have to read the area's own cut instead: one trial step decoded two windows of `quebec.jp2` before it stopped.

**Next test.** Drive ten minutes across the island on a real iPhone and watch memory and the arrival of tiles.

<a id="another-neighbourhood"></a>
## 2026-12-26 | Does what was worked out for Villeray build another neighbourhood from open data alone?

**Question.** Can one command build La Petite-Patrie by the rules of Villeray, and which of them only held because of where they were found?

**Inputs.** City files of the whole of Montréal (outlines, trees, roll, signs, hydrants), OpenStreetMap, the STM timetable, Mapillary's list of recognised signs and the 2018 orthophoto. No photo was read and nothing was corrected by hand. Code: the commits of 26 December on `look-data`.

**Method.** [`extract.py`](neighbourhood/extract.py) was first checked on Villeray, then [`build_area.py`](neighbourhood/build_area.py) ran every step for La Petite-Patrie. Each changed script ran beside its earlier version on the same inputs. The tests about people, traffic, signs and overlaps then ran on the new area ([`rules.test.mjs`](street/rules.test.mjs)).

**Outcome.** Villeray's extract came back with the same counts, roof samples and heights, and its files are byte for byte the same with every changed script except the walking signals. La Petite-Patrie takes 15 minutes: 2,902 buildings, of which 98% of the roof area has a measured height, 10,005 street trees, 14,624 cars, 1,095 businesses and 4,948 parking signs. No front was drawn there. 489 pairs of things stand in each other, against 572 in Villeray. The first build had 612.

**What only held in Villeray.** A foul line was never longer than 90 m. No railway fence crossed a street. No street was laid through a roof after its outline was drawn. No fuel canopy leaned against its shop. No BIXI rack stood on a curved kerb. Rosemont publishes no permit sectors. At boulevards a traffic light could take the turn of the wrong half, which also happened at two crossings in Villeray. Each is now a general rule.

**Limitations.** Every front here is borrowed, by type, width, storeys and year: plausible, not observed. The photo is from 2018 and the surface from 2015, so newer buildings are missing or low. Businesses and signs come from lists, without the photo check that Villeray had. What the rules still miss there is listed as ceilings in [`leftovers.mjs`](street/leftovers.mjs): 11 things in the way of traffic (4 allowed in Villeray), 12 galleries in a pole (3), 30 crowns in a wall (25) and one corner beside a park taken for an island.

**Next test.** Build a neighbourhood that shares no borough with these two, and count which rules break.

<a id="next-area"></a>
## 2026-12-26 | Can someone drive from one neighbourhood into the next, on a phone that cannot hold two?

**Question.** Each area has its own map, files and origin. What does it take to cross a border at speed without a reload, and does the memory of the first area come back?

**Method.** The page keeps the last picture as a veil with the name of the next area, lets go of the scene and its graphics context, and builds the next one around the same car, camera, keys, hour, season and sound. The files are fetched, still packed, on the way to the border. A script crosses the real border between Villeray and La Petite-Patrie ten times, on foot one way and at the wheel the other, and reads the heap after each.

**Result.** At the wheel the veil stays 3.5 to 3.7 s on a desktop, once 5.7 s, and 8.6 to 12.4 s on a phone profile (processor four times slower), once 15.6 s. Opening the page takes 4.3 to 4.6 s and 10.1 to 10.9 s. Someone who only looks about waits 1.5 to 2.8 s and mostly 2.8 to 6 s. Half a minute after each of four crossings the heap was back at 169 to 171 MB in La Petite-Patrie and 223 to 225 MB in Villeray.

**Counterexample.** A heap that is read once everything has settled hides the peak. The first version looked clean on that count, yet a phone held both areas for 15 s, near 500 MB. three.js puts a listener on every texture, and textures that a module keeps for the whole page led through it to the whole former scene. The scene now disposes of every texture that its materials use, before anything else: the heap falls to 66 MB under the veil and peaks at 284 MB.

**Limits.** The machine did other work meanwhile, up to three processes for each core. Once, during a full test run, the next area was not there after 90 s, and once it took 22 s. Ten crossings right after went through, so hunger for processor time is the likely cause, but nobody has shown it. Measured in headless Chrome with a phone's screen and a slowed processor, not on an iPhone.

**Next test.** Cross ten times on a real iPhone, at the wheel, with the radio on.

<a id="one-plane"></a>
## 2026-12-26 | Why does the picture flicker as the camera moves, and can a machine find every spot?

**Question.** Xavier saw flicker on houses, cars and streets all over the map. Two surfaces in one plane, or closer than the depths can tell apart, take turns in the same pixels. Where are they, and what fixes them as a class?

**Method.** [`seams.cjs`](street/seams.cjs) draws one frozen moment twice with a near plane that differs by about one percent. Whatever changes is a fight, and the finder names both shapes. It looks from the same views before and after: along the streets, across them, from low flights and from the map.

**Result.** Pixels that fight, over the same views: 120 summer views 80,360 to 1,884 (median view 291 to 4), 45 winter views 24,067 to 1,672, 15 moments at the wheel and on foot 19,040 to 99. Before the last merges: 30 phone views 16,579 to 193 and 15 night views 4,513 to 830, of which 748 in one view from 1.5 km. Frame times and the memory of a phone stayed the same.

**What fixed the most.** Depths counted down in floating point ([`depths.ts`](street/app/villeray/depths.ts)), and planes of their own for walls, roofs, openings and trims ([`apart.ts`](street/app/villeray/apart.ts), [`unstack.ts`](street/app/villeray/unstack.ts)). Painted bands and slush are raised over the folds of the ground ([`folds.ts`](street/app/villeray/folds.ts)).

**Counterexamples.** Counting depths down broke three things that no count of fights shows. Distant trees went dark, because a shader read the sun's way from the depth axis of the shadow map. Shadow biases turned around. three.js 0.185 turns its whole sorted list around, `renderOrder` and all, so cracks lay under asphalt and glass was drawn first. Pictures side by side showed all three.

**Dropped.** Leaning paint and slush further towards the eye. Forty steps are a quarter of a metre at a hundred metres, and slush then painted over the foot of the snow banks: winter went from 3,439 to 5,459 pixels. Raising the shape itself and leaning it less took it to 1,746.

**Limits.** Browsers without `EXT_clip_control` keep the old depths and gain only from the shapes: 15,322 to 11,492 pixels in 30 views (`PLAIN=1`). At 1.5 km a few dozen pixels of the plain city still tie. The finder needs things to stand still, so it does not judge people or moving cars.

**Next test.** Xavier drives and walks on a real phone, in summer and in winter, and names any spot that still flickers.

<a id="facing-figures"></a>

## 2026-12-26 | Does everyone who crosses at a light see a figure of their own?

**Question.** At 149 of 512 ways over a street with lights, no pole faced the people who crossed. What does the real corner have there?

**Method.** The city's list of [signals for people on foot](https://donnees.montreal.ca/dataset/feux-pietons) (CC BY 4.0) covers 2,235 of its 2,357 crossings with lights, and all but one of the 97 here. It names crossings, not corners. The city's [own guide](https://montreal.ca/articles/comprendre-les-feux-de-circulation-14736) plans a figure at every crosswalk with lights. [`walking-signals.mjs`](street/walking-signals.mjs) therefore walks every way over such a street, both ways, and looks for a figure in front. A [test](street/bustle.test.mjs) reads the drawn lamps: their place, facing and colour.

**Outcome.** With a stricter rule (at the far corner, square to the walker, and of the same turn), 186 of 558 ways had none. Of these, 93 now have one more housing on a traffic light at that corner. The other 93 are served by 61 low posts, each with one or two figures, at corners that had no pole. All 558 now show the figure that people there obey. They are drawn with the same two instanced meshes, and at most 35 housings are near enough to light up.

**Cars in the way.** People used to squeeze through a car that stood on the crossing. They now walk around it, up to 4 m aside. In 24 places, 150 seconds each, someone was inside a car for 18 of 12,881 seconds before, and nobody is now.

**Late starts.** Some waited on the road at a full or skew corner, and some crossed alone, long after their company. Over 24 places, 300 seconds each, late starts fell from 49 of 1,144 to 27 of 1,132, and time against the signal from 126 to 27 seconds. Most that remain cut the corner itself and cross no street.

**What failed first.** The far side was measured from the end of the path, often 8 m behind the kerb, so a post went up beside a traffic light that already showed the figure. A post near a small side street became the light of that street. Posts with only a figure now join the lights that are there and never make new ones.

**Limitations.** The place of each post is worked out, not surveyed. Lamp and power poles carry no figures yet. The counter below the figure is a lit field without digits.

**Next test.** Compare ten corners with street photos: which pole carries the figure, and is there a post?

<a id="remembered-size"></a>
## 2026-12-26 | Why do benches in a park come and go while someone looks around?

What the houses hide is not drawn ([`screened.ts`](street/app/villeray/screened.ts)). The space of a mesh was worked out once and kept for as long as its shape stayed the same. Park furniture is one shape set out anew every 25 m, so its space stayed where the benches of the first look had stood, and houses in that direction hid the ones at hand. The space is now worked out again whenever the places are written ([test](street/screened.test.mjs)).

- *Same class.* Two layers of the cars share their points. The first let go of the numbers once the graphics chip had them, so the second could not be measured, and the frame in which that happened was lost ([`uploads.ts`](street/app/villeray/uploads.ts)).
- *A freeze for good.* Numbers that changed between their upload and the moment they were let go of could never be sent, and every later frame failed. They now stay until the chip has their last version.
- *Lesson.* Walks that began inside the park never showed it. Checks of what depends on an earlier look have to begin somewhere else.

<a id="gradual-detail"></a>

## 2026-12-26 | Can finer shapes take over without being seen, at the same frame rate?

**Question.** Xavier saw houses and cars jump to a more detailed shape as he came close.

**Method.** The same view was drawn just before and after every switch, and the dots that changed were counted. A finer shape now [takes over in shares of each pixel](street/app/villeray/crossings.ts): the picture already keeps four samples per pixel, so the coming shape gets one, two, three and then all of them in 420 ms, and the leaving one exactly the others. That needs no other shader program, no sorting and no noise. At most 16 cars and three squares of fronts are drawn twice at a time, nearest first. A level holds until the distance is 12 % past its limit, and limits grow with the size of the picture. Balconies leave with the plain front that they belong to. Trees turn leaf by leaf over a band four times as wide.

**Outcome.** The worst switches were a phone's cars losing wheels and grille at 15 m (0.62 % of the picture at once) and whole squares of fronts (up to 1.7 %). On the same walk, pictures with a jump of over 0.05 % went from 8 to 2 beside homes, from 14 to 3 on a shop street and from 21 to 16 beside Parc Jarry, on desktop in winter. On a phone they hardly changed, 22 to 21 and 4 to 3, but the largest jump on the shop street halved. Four runs of each build, in turns: 53.3 frames a second before and 53.0 after on desktop at a sharpness of 0.81 and 0.77, 43.8 and 43.0 in the phone profile. The phone holds 2 MB more JavaScript memory and 4 MB more in buffers. No program is made for it during a drive.

**What failed first.** Finest cars from 11 m, and fronts drawn in full 60 m further ahead of a car, cost a quarter of the sharpness on desktop. A finest car weighs 84,000 triangles, so its limit went back to 9 m. The first comparison blamed trees that were only swaying to another clock: the wind has to stand still in both pictures.

**Second round, for phones.** The same walk was drawn with one kind of thing at a time at its finest. Cars and fronts added almost nothing any more. Trees did: their middle level was 13 to 17 grey levels darker than the near one, because [the sprays painted on its boughs](street/app/villeray/leafage.ts) overlapped into solid clumps. With sprays a sixth narrower, painted evenly and lit 14 % stronger, the difference is 1 to 4 levels and the leaves cover the same area. The pictures of trees far away were already made from the near level. On a phone, patches that are more than 12 levels off the finest picture went from 4.5 to 2.6 % beside homes and from 3.5 to 2.2 % in Parc Jarry. Counted dot by dot, the leaps within one picture hardly changed, 11 to 9 and 8 to 7.

The processor time came back from the walk through the scene. [What stays in place](street/app/villeray/screened.ts) and lies outside the view is now left out of it, as what houses hide already was, and its place is worked out once. A frame takes the phone profile 5.2 ms instead of 5.8, and a desktop 6.2 instead of 6.9. Frame rate, sharpness and memory stayed the same. The sharpness that the first round cost was not won back.

**Limitations.** The walks stand still between pictures, so they do not show how late a busy phone gets its fronts. Cars and people of the traffic differ between two films. No real phone was tried.

**Next test.** Xavier drives the same streets and says what he still sees change.

<a id="knocked-over"></a>
## 2026-12-25 | Can people in the street be knocked over by a car, and be believed?

Cyclists used to slide aside when a car came near. They now steer: they look back, lean into the bend, move only along their wheels, brake for what crosses and put a foot down ([`cyclist.ts`](street/app/villeray/bustle/cyclist.ts)). Walkers step back, run or leap, late or not at all when a car is too fast. Whoever is hit becomes sixteen points held together by bones, with weight and momentum ([`tumble.ts`](street/app/villeray/bustle/tumble.ts)), rolls over the bonnet, slides, lies still, and is taken over by a recording of someone getting up. From 30 km/h they stay seated, one kneels beside them, one calls, others watch or film ([`mishaps.ts`](street/app/villeray/bustle/mishaps.ts)). The player on foot falls the same way ([`knocked.ts`](street/app/villeray/onfoot/knocked.ts)). Children, and whoever leads one, cannot be hit.

- *Outcome.* Four bodies falling at once take 0.10 ms a frame at the median and 0.15 ms at p95 on the mini, and nothing while nobody falls. The recordings weigh 225 KB (143 before), the voices 57 KB (webm) or 71 KB (m4a), loaded after the other sounds.
- *Counterexample.* The first body that a car pushed up was thrown four metres into a tree and then rode along inside the boot. A position that is corrected becomes a speed in this kind of physics, so what lifts a point must not throw it. A car is now a slope from bonnet to roof, slippery and round. A test runs over two poses at three speeds, three offsets, three heights of car and two headings.
- *Lesson.* The fall needs no recording and the rise needs one. Pose, place and heading of the recording's first moment are read from the file, so the body turns towards it and nobody jumps.
- *Limits.* The library holds no dive, so a leap aside is physics. Legs of someone lying on their back can cross a door mirror. A bag vanishes from the hand of whoever falls. The recordings of getting up come from Carnegie Mellon, free in products but not to be resold as data. Sounds were chosen by title, description and pitch, and nobody has listened to them yet.
- *Next test.* Xavier drives into a corner full of people on a real phone and with a controller, with the sound on.

<a id="lighter-memory"></a>
## 2026-12-25 | Where does the memory of a phone at the wheel go, and how much of it can leave with the same picture?

**Question.** A day of additions took the page to 467 to 472 MB of JavaScript memory at the wheel (phone build, snapshot after a full collection). Can it hold 280?

**Method.** Heap snapshots sorted by who holds each byte, and a hook on WebGL that adds up what the page asked the graphics chip for. Fixed spot on Rue Saint-Denis, 390 px, 4 s after Drive, plus 40 s of driving.

**Result.** With the day's other work merged on both sides and the same tool: 470 to 475 MB before, 280 after. Before Drive 439 to 444, then 253. It stays level over 40 s of driving. The graphics chip went from 449 to 403 MB. Shapes kept on both sides fell from about 100 to 13 MB. In the first seconds of a drive, tasks of 736 and 1068 ms became the start of the browser's sound, which has to happen in the tap (90 to 250 ms by how busy the machine is), and a few of 50 to 110 ms on a busy machine.

**What held the most.** Shapes drawn before their arrays could be dropped. Instance matrices of parts nobody has drawn yet (now 8 to 12 numbers and a palette, `folded.ts`). Playgrounds, street markings and landmark models far away (now built as someone comes near). Fractions read from the map files, each an object of its own in Chrome because one line of code filled lists of every sort (`columns.ts`).

**Counterexample.** The first try at the fractions gave the lists their own `new Array` and changed nothing: the line that fills them counts as well. A test that compared the lists before it looked at them failed too, because comparing turned them back.

**Wrong turn.** One frame of 6 MB beside Parc Jarry looked like the pond's first reflection. It was the camera jumping to the seat. The reflection itself sends 1.3 MB on a phone and 1.8 on a computer in its worst frame. It now takes in a few shapes per frame, 1 MB at most.

**Limitations.** Measured in Chrome with a phone's screen. Safari never makes an object of a fraction, so the 15 to 20 MB of that step do not count there. No iPhone was tried. Frame times were not measured on this busy machine.

**Next test.** An iPhone drives for ten minutes and the page does not reload.

<a id="street-people"></a>
## 2026-12-25 | Can the people of the street hold up close, and differ, at the cost of the old crowd?

Forty Rocketbox people replace sixteen, from children to elders, each with a pose of their own worked out on the page, so that hands can meet: a child holds the hand of the adult, a stroller has its handle held, a leash runs from wrist to collar ([`bearing.ts`](street/app/villeray/bustle/bearing.ts)). A number decides who someone is: gait, height, girth, dyes, and in winter coat, boots, gloves, tuque and scarf ([`persona.ts`](street/app/villeray/bustle/persona.ts)). They talk in small circles, wait for the bus, sit on stairs and park benches, and lead two kinds of dogs.

- *Outcome.* Looked at from three metres in summer and winter, on a desktop and at 390 px. Moving 56 people takes 0.2 ms at the median and 1.4 ms at p95 on the mini. The pictures and shapes weigh 4.2 MB for a desktop and 2.8 MB for a phone, loaded once someone drives.
- *Counterexample.* Greying every elder painted a grey patch on a bald man and grey strands on a blond head. The dark hair painted on the scalp is now told from skin, and fair heads keep their colour.
- *Lesson.* Dyes, coats and belongings on few bodies gave more variety for each megabyte than more bodies would. A look from three metres in the real street found what line-ups in an empty scene did not: feet that hung above a stair, and a walker who squeezed through a conversation.
- *Limits.* Coats are the body made thicker, so a long skirt under one stays narrow. There is no wheelchair: the library has no motion for it. Raised front walks are not known as floors, so the feet of someone on the stairs behind one sink a little into it. The gait of the dogs is drawn, not recorded. The mix of people is a judgement, not a census.
- *Next test.* Someone who lives in Villeray looks at ten people and says who does not belong.

<a id="more-cars"></a>
## 2026-12-25 | Can nineteen more vehicles join the street without a slower start or a heavier phone?

**Question.** Eleven models stood for every car. Can hatchbacks, family cars, pickups, vans, trucks, a bus, emergency vehicles and a few rare ones join them at the same quality?

**Method.** Models came from Sketchfab (CC BY 4.0, five authors) and BlenderKit (Royalty Free, nine models), each licence read at its source and noted in `street/public/licenses.txt`. `car_shapes.py` finds the parts by name, by the colour of a shared texture (`SWATCHES`) or by shape (wheels). `car_models.mjs` packs them as before. The start file only holds the first eleven models and the sizes of the rest. Their shapes come in a second file after the city beyond the district, are read one every 60 ms and reach the graphics chip a few rows per frame. Until then a car looks like a common one of its kind. `carMix.ts` says how many of each stand at the kerb, and `routes.ts` keeps buses to lanes with a stop and trucks to main streets.

**Result.** Thirty models on a desktop, 24 on a phone. The start files keep their size (1822 and 1321 KB). The later ones are 2554 and 1124 KB. Shapes take 26.8 MB of graphics memory on a desktop (10.7 before) and 14.6 MB on a phone (7.6 before). Buffers sized by how many cars can really stand near each other give 2.4 MB back. The graphics chip takes as long for a picture as before (median 6.8 to 7.9 ms on a desktop, 5.3 to 5.7 ms at 390 px). One parked car in about 400 is a classic, a beetle or a supercar.

**What failed first.** Drawn from few large triangles, trucks showed black wedges: the baked shade of one dark corner ran over a whole door, and simplification stretched thin black gaps. Such models now keep their triangles near the viewer and a floor under their shade (`coarse`). three.js hands an array of `ivec3` to the graphics chip as it is, so vectors in it arrive as nothing and every car vanished: it needs plain numbers. Numbers of 16 bits end at 4.1 m, so vehicles longer than 8 m are stored at half size.

**Limitations.** Buses follow lanes that have a stop, never a real line with its number. Badges are off, but shapes stay recognisable. Large vehicles never park. No real phone was tried.

**The slide.** The tail now also steps out at speed: in a bend part of the grip is spoken for, so a wide open throttle breaks the rear wheels loose sooner. Under a thumb the starting car reaches 27 degrees and catches itself.

**Next test.** Give the taxi stand and the bus stops their own waiting vehicles, and measure a real iPhone.

<a id="things-that-give-way"></a>
## 2026-12-25 | What can a car still drive through, and what should break instead?

**Question.** Xavier drove through benches, hedges and school fences. Which drawn things stop nothing, and which should give way?

**Method.** [`inventory.mjs`](street/inventory.mjs) samples everything drawn between 0.3 and 1 m above the ground in squares of 25 cm, and asks the solids of the game what a bumper meets there. A place that no car can reach counts as what surrounds it. Homes are sampled on one square of the map in four, the rest whole.

**Outcome.** Before, 194 playgrounds, 322 park benches, 851 garden beds and all 63 wire fences of schools and parks were air. Now each kind has a strength in [`strength.ts`](street/app/villeray/driving/strength.ts): an energy that breaks it and a weight that the car has to carry along. A car breaks it when it is fast enough for that energy, and keeps the speed that is left. Fences go bay by bay, and the bays beside a hole lean over. The pieces keep their own material in [`rubble.ts`](street/app/villeray/driving/rubble.ts), one drawing for each material, whose points move on the processor and cost nothing once they lie still. Landmark stairs and playground frames get their solids traced from the drawn triangles ([`traced.ts`](street/app/villeray/driving/traced.ts)).

**What failed.** Heavy tubs slid 86 m until the ground scraped 7 m/s² off them. Thin boards stood balanced on an edge until they were tipped over. Flying park benches were glaring white, because their colours are bytes that stand for shares and were copied as plain numbers. Tracing every hollow block gave 28 walls, so only what can be reached from outside counts.

**Cost.** While a car rams a pool fence, 0.13 ms a frame on average on the mini, and about 0.5 ms with the processor slowed four times. JavaScript memory of a phone at the wheel grows by about 10 MB, buffers of the graphics chip by nothing.

**Limitations.** Iron fences of the landmarks stand like walls. Church stairs stop someone on foot too, because nobody can climb them yet. The outer 40 cm of a deep hedge lets a bumper in. What lies about does not stop anyone. The water jet is silent, for want of a licensed sound. No real phone took part.

**Next test.** Let the landmark fences break, and drive this on a real iPhone.

<a id="street-works"></a>
## 2026-12-25 | Which street works does open data really give, and is it enough to build them?

Every source was fetched, not read about. Only one is usable here, and it is good: [Entraves et travaux en cours](https://donnees.montreal.ca/dataset/info-travaux) of the city (CC BY 4.0, daily, open to browsers), two lists joined by permit number. They give a point, dates, hours, a reason, the contractor, and per street the stretch, the lane and sidewalks closed and a width in steps of 3 m. Private works, Hydro-Québec, Énergir and the CSEM ask for the same permits, so they are in it.

| Source | State on 25 December 2026 |
|---|---|
| City permits, in the built zone | 6 active in December 2026, 27 in February 2026, 70 in August 2025, 97 in June 2024 |
| City feed in real time (CIFS) | answers 404 |
| Québec 511, ministry works | 48 in the province, none in the zone |
| 311 requests, building permits | large and open, but say nothing about a closed street |
| Water main repairs, Escouade mobilité | stopped in 2018 and 2021 |
| Hydro-Québec, Énergir, CSEM | outages, or nothing in machine form |

- *Outcome.* [Shared rules](street/app/villeray/works/places.ts) put 66 sites from the 70 permits of 8 August 2025 on their block and side, and 8 from the 6 of today. Four permits for a back lane, and seven stretches of other permits that the map does not have as a block, are left out. Lanes, parked cars, bicycles and walkers go around by the same shapes that are drawn. In winter the page asks the city for today's list and falls back on the kept one after 4 s.
- *Traps.* The dates are local days written as UTC, 4 to 5 h early. The portal keeps no past lists: only three copies exist in the Internet Archive, none from summer 2026, so summer shows 2025 and says so.
- *Cost.* In turns with and without the works: no difference in graphics time beyond the noise (about 8 ms on the desktop, 5 ms in a phone-sized window), three more shader programs, 5 to 10 MB. A change of season while driving stops the picture for up to a second, because the traffic is laid out again. Every light thing first took 5% of the speed of whatever car hit it. Along a row of cones that brakes harder than most engines push, so the rear wheels of strong cars spun and the tail came out (Berri, 25 December). They now slow a car by their weight; simulated runs of 17 classes past both sites of Berri end within 2 km/h of the same street without works. A getter handed to `Object.assign` is read once and never again: it hid the crews and the walls of the works until a picture was looked at.
- *Limits.* The length of a site comes from the kind of work, the side from a point that is often mid-street (then the right side), and the trade from the contractor's name when the reason is "Autre". Cones, machines and crews are arranged by rule. The pattern of drums and barricades was not checked against Tome V.
- *Next test.* Keep a copy of both lists every month, then compare a site with a dated street photo.

<a id="on-foot"></a>
## 2026-12-25 | Can the driver get out, walk about and take any parked car, without a pop or a sliding foot?

The player is one Rocketbox avatar with every corner of the shape, drawn by bones whose pose is worked out on the page for each picture ([`folk.ts`](street/app/villeray/bustle/folk.ts)). Recorded walks, a jog and a sprint flow into each other with their steps in time ([`gait.ts`](street/app/villeray/onfoot/gait.ts)), feet stay where they are put down, and each stands on what is under it: road, sidewalk, porch or tread. The front door of the car opens on its hinge while the driver sits down or gets up, and any car on the street can be taken, each with its own class of driving.

- *Outcome.* The whole round works with a simulated DualSense, a simulated Xbox controller, keys and touch at 390 px ([the check](street/drive-pad.cjs)). On the phone view 321 frames had a median of 10.8 ms and none over 50 ms. The figure adds 200 KB to download on a desktop and 140 KB on a phone, only once someone drives.
- *Counterexample.* A test with invented stairs passed while the player walked under the steps of a real porch. Steep outdoor stairs are a `flight` in the drawings, but the few steps of a porch are plain boxes, as shallow as a window sill, and were left out. Test on a real house first.
- *Lesson.* The view has to follow where the player gets out. With the camera across the car the car hid the player, so it now swings along it.
- *Limits.* Railings stop nobody. The jump is drawn, not recorded, because the library has none. Controllers and phone were simulated, no real one took part.
- *Next test.* A real DualSense and a real iPhone: the feel of the stick, and the sticks of the touch screen under two thumbs.

<a id="car-radio"></a>
## 2026-12-25 | Can the car play Montréal's real stations without slowing the drive?

Guides to GTA VI agree on a row of logos along the top: hold the left arrow, step with L1 and R1, let go to tune. Seventeen stations play straight from their broadcasters in one audio element, with no library and no server of ours ([list](street/app/villeray/driving/radio/stations.ts)). [The check](street/radio-walk.cjs) turns the knob with a made-up controller, keys and a finger, and plays every stream.

- *Outcome.* All 17 played in Chrome 159 and in Playwright's WebKit. Nothing of the radio is fetched before its first use. Four minutes of each stream gave its loudness, from -32 to -7 LUFS, and each is brought down to -17.
- *What failed.* Playwright's Chromium has no AAC, so half the stations look dead in it. The AAC stream of 99.5 stalled in WebKit while its MP3 played. A run of 25 s misjudges loudness by up to 8 LUFS.
- *Left out.* CBC/Radio-Canada allows links only, and Bell Media forbids framing "or similar means" without written consent. The terms of Cogeco could not be read behind a captcha.
- *Limits.* Page code cannot set the volume on an iPhone, so there the radio is only on or off. Quiet stations (KIC, CKUT, CKVL) stay quieter, because an element goes no louder than full. No real iPhone, controller or pair of ears took part.
- *Next test.* Drive with the radio on a real iPhone and a real DualSense, and listen to the balance with the engine.

<a id="clear-ways"></a>
## 2026-12-25 | Why does a city tree stand in the middle of a street?

Every tree, sign, lamp, pole and piece of furniture was tested against the roadway, the traffic lanes, the cycle tracks, the back lanes and the buildings. The city's full tree list, which our extract had cut short, also says in words which side of which street a tree is on and how far from the pavement.

- *Outcome.* The tree on De Castelnau has wrong coordinates at the source, by about 5 m: the same record puts it on the north sidewalk, 2.6 m from the pavement, and a 2023 photo shows it there. The words are the better witness: the distance agrees with our map for 10,213 trees with a median error of 2 cm, and the side for 10,194 of 10,206. [One step](neighbourhood/clear_ways.py) now corrects trees by their words and everything else to the nearest free ground: 83 trees moved, 3 left out.
- *Counterexamples.* A tree on asphalt is not always misplaced. Twelve planted islands had been read as bare asphalt from a 2018 photo, and on Christophe-Colomb the traffic lane was wrong, running through the median. In both cases the trees were right.
- *Trap.* `Coord_X` and `Coord_Y` of the list lie 1 m from its own longitude and latitude. The latter fit the map (41 trees on asphalt against 603).
- *Limits.* De Castelnau was rebuilt in 2026 and no photo shows it since. The raised islands are paved with a pit around each tree, while the real ones are planted. The drawn track of Christophe-Colomb still passes within 0.7 m of three trees.
- *Next test.* Compare the same words with the coordinates in another borough.

<a id="bixi-stations"></a>
## 2026-12-25 | Where along the kerb does a BIXI station stand, when the open feed only gives a point?

The live feed knew 6 stations here, because it was fetched in winter. Copies in the Internet Archive from June and November 2026 give 41, and the one from December gives the 7 that stay for the winter. [The bake](neighbourhood/bixi.py) lays each as a row of its real number of docks; [the rows that dated photographs show](neighbourhood/bixi_seen.json) win over the rule.

- *Outcome.* 25 of the 42 rows were read from Mapillary panoramas unrolled onto the ground. Docks stand 0.76 m apart. The row is on the street its name gives first, starts a few metres past the corner with the poster and runs away from it. Checked against those 25, that rule alone finds the right side of the street for 20 and the middle of the row to 5.5 m (median).
- *Counterexamples.* The point of the feed can be 25 m from the row. The rule fails on Lajeunesse, where the station faces the cycle track from the other side, and where a station stands on a bulge or a small square.
- *Limits.* 17 rows, one of them the winter place of a station seen in summer, follow the rule only. The bicycles in the docks are invented.
- *Next test.* Look at those 17 when photographs from the summer of 2027 appear, and take the lists again each May and December.

<a id="ground-materials"></a>
## 2026-12-25 | Can shader detail alone make the ground and the trees hold up from behind the car?

Nine spots were compared in summer, autumn and winter, seated in a car and on foot. Flat asphalt, vector-like cracks, clean gutters, lime leaves without depth, black trunks and foggy winter roads looked most artificial. The fixes are in the shared materials: `paving.ts`, `roadworks.ts`, `pavement.ts`, `leafage.ts` and `winterStreets.ts`. No tree, marking or piece of furniture moved.

- *Outcome.* Asphalt has stones, wheel tracks and a low sheen, kerbs are worn, gutters hold sand and leaves, front lawns have blades, crowns are dark inside and glow at the edge, and a light wind moves the nearest leaves. GPU timers at two spots found no cost above the noise of the machine, on desktop and in a phone-sized window, with the same number of programs.
- *Lesson.* A scan stretched along a road turns its fine grain into zigzags. Read it at a small mip level, then scale it by the contrast measured there: the asphalt scan keeps a third of its contrast at level 6.
- *Limits.* Judged by eye. Wear, cracks and stains are invented, only their style is common to the city. Not seen on a real phone.
- *Next test.* Compare the wear of one street with its panoramas, and check the wind on an iPhone.

<a id="wall-relief"></a>
## 2026-12-25 | Can walls hold up from two metres away without a slower drive?

Every wall was a flat colour picture that came back every 2.44 m. The tiles now carry their height in the fourth channel ([drawn here](neighbourhood/wall_textures.py)), and [one shader](street/app/villeray/relief.ts) for drawn homes and plain blocks turns the light by it, takes each brick from another place of the tile, and lays rain, soot and splashes over the whole wall. Doors show the numbers of their address.

- *Outcome.* About 0.2 ms more of graphics time per frame on the desktop view (6.3 to 6.5 ms, three places, two turns each) and nothing measurable on the phone view. No further shader program, the same page memory, 28,500 more boxes on 1.28 million, and 225 KB more to download.
- *Counterexamples.* The first tiles left their joints to the relief, which fades with distance, so walls 25 m away looked softer than before. The lit and shaded edges of each course had to stay in the colour. A helper function that saw the pixels of the tiles kept 14 MB alive for as long as the page was open, because the material's own function shared its scope.
- *Limits.* Judged by eye, on the mini only. The weather is invented, not read from photos. A home with several doors spreads the numbers of its address evenly from left to right, which can be wrong for one of them.
- *Next test.* The same walk on a real iPhone.

<a id="shop-portraits"></a>
## 2026-12-23 | Can street photos make each shop front recognisable?

Shops looked alike because they shared one window grid, a full-width board, frosted film, random colours and invented lamps and neon. Straightened Mapillary crops with rulers were read by Sonnet into a strict schema, then drawn by one shared compiler (`neighbourhood/shop_portraits.py`, `shopPortraits.ts`). A photo newer than the June 2025 survey of premises decides the name.

- *Outcome.* 365 of 741 fronts are drawn from a dated photo of that shop: 319 readings were clear, 63 partial, 14 showed nothing and 17 could not be used. Newer photos renamed 11 fronts. The others keep a generic front, more varied than before.
- *Limits.* Compared by eye, without an accuracy score. Villeray is now development data. Most photos predate the survey. Walls without a drawing keep a guessed colour above the shop, arched windows are square and corner entrances are flat.
- *Next test.* Take the colour of the upper wall from the same photos, then run the frozen method on an unseen street.

<a id="cycle-lanes"></a>
## 2026-12-23 | Can each cycle route be drawn as it was built?

Views from above made from the newest panoramas gave about 25 cross-sections, kept by city route number in `neighbourhood/cycling_seen.json` and tested as geometry (`cycle_lanes.py`). [Dates and disagreements per street](neighbourhood/cycling_notes.md) are listed apart.

- *Outcome.* All 194 routes have a cross-section: REV with blue lines, posts and platforms, kerbs, planted islands, painted lanes, sharrows, a vélorue and park paths. Parked cars, traffic lanes and stop lines make room. The current city network is identical to ours, yet photos contradict it: Jean-Talon has a lane on one side only, two blocks of Villeray have both, two of Chabot have none.
- *Limits.* Distances are within about 10%, from one or two views per block. The island on Christophe-Colomb from Villeray to Jarry is inferred from tree positions. De Castelnau and Chabot were rebuilt in 2026 and are drawn from 2024 photos. Removing the posts in winter follows practice elsewhere.
- *Next test.* Unseen streets, and photos of the works of 2026.

<a id="small-landmarks"></a>
## 2026-12-23 | Can small landmarks be modelled from street panoramas and lidar alone?

Twelve buildings were modelled by hand, each from several dates of Mapillary panoramas, with plan and roof from city data: the CPE Chez nous chez vous, the presbytery and the school Sainte-Cécile, Saint-Thomas-Apôtre, Maison Bellarmin, a former bank and a house with a copper parapet on Saint-Hubert, Centre Lajeunesse, Carrefour Villeray, Théâtre Aux Écuries, École Marie-Favery and L'Escargot Futé.

- *Outcome.* Twelve recognisable buildings of about 20,000 triangles up close and under 1,000 from afar. These are hand-made and count for nothing in automatic reconstruction.
- *What helped.* Panoramas flattened on the mapped wall. Swapping the two ends of a wall gives a mirror image, which reads as plausible. The map had L'Escargot Futé at 5.6 m and the photos at 8.3 m.
- *Limits.* Rears are guessed where no photo shows them, and colours are matched by eye.
- *Next test.* Flag every mapped height that disagrees with the photos.

<a id="correction-round"></a>
## 2026-12-24 | What does a reviewer still find wrong, and which faults are shared?

**Method.** Each new home is photographed in the viewer from the middle of its street, without trees or cars. A second reader compares it with its city photo, scores the likeness from 1 to 5 and weighs every difference. A home may be published with a likeness of at least 4 and no fault of weight 3 (`house_second.passes`). The others are read again beside their own drawing and the notes, then reviewed again. What still fails is left out (`house_release --refused`).

**Shared faults found this way, and mended in the method.**

- **Crooked photos.** The city's Pilot Era camera leans about 50 degrees on its car. On long stretches of six drives Mapillary recorded it as upright, on 877 photos by more than 20 degrees. The homes were cut at a slant and rejected: 28 of 29 in one batch of De Chateaubriand. A drive's lean is steady to about 2 degrees and its compass follows the street, so each photo now takes the lean of its drive (`camera_mounts.py`). 90 homes are read again, 10 of them already live.
- **Red brick.** On 162 homes the reader named brick about 9 points redder (Lab a) than the photos, and the drawn walls stayed redder than both the photos and the Drolet footage. The hue is now measured on the brick faces of up to three photos and blended with the reading (`house_colour.py`). Tan and golden brick keep the named colour: measured, they lose the warmth the footage shows. Against the footage the change is a small gain on one side of Drolet (12 of 15 better) and a small loss on the other (3 of 12 better), so the case rests on the city photos.
- **Fieldstone.** Irregular stones were drawn as level blocks. A thirteenth wall texture and one short question per stone wall changed 149 of 525 homes.
- **Roof edges.** Raised walls and piers now cut the sloping band instead of standing behind it. A small gable read twice is drawn once.
- **Porch gables.** The tip was measured on the wall, though it stands at the front of the porch, so low gables came out steep.
- **Open steps** take the colour of the stair, not of concrete. **Basement windows** move up whole when the ground hides their foot.

- **Entrances.** Steps stood at the main wall, hidden inside any section that projects: 58 entrances. Another 40 doors hung above the ground with nothing under them. `meet_doors` brings every entrance to the ground, `part_landing` and `both_ends` keep the second flight where two doors share a landing.
- **Level doors.** 64 homes whose doors were read as level with the ground stood up to 1.3 m above it, because the height of the yard is shared along the street. Their own door now sets their ground (`door_ground`).
- **Gables.** A peak over a section as high as the roof was drawn on the wall behind it. It belongs to the section: 15 homes. Porch gables have a closed front again.
- **A pad in the grass.** An olive slab under 856 homes came from a filter that dropped a piece by its place in the list. It now goes by what the piece is.

- **Phantom walls and floating trim.** Dividing a shared roof left strips a few millimetres wide along the next front on 538 homes, 446 of them live, and the viewer raised each as a full wall. `without_slivers` drops strips under 10 cm and kinks under 1.5 cm. The dark seams of a wide roof were cut to the whole building, so they crossed the sky over a lower home beside it. They now end with their own level.
- **Roof bands.** A pier at one end of a roof dropped the band everywhere to its left. A cut now counts only where it touches the stretch.
- **Lane galleries on side walls.** On a corner building, a wall beside one street's front turns its back to the other street and received wooden galleries. `backWall` asks for that front to be one home's depth behind.
- **Doors from afar.** Past a few dozen metres a door took a colour at random, even where the photo gave it. It now keeps its own.
- **Doors in recesses.** The simple fronts for faraway views were switched back on at street level, because each mesh shows itself when it comes into view. They stood before every recess, so set-back doors looked like glass panels and open balconies looked walled up. They now sit in a hidden group. This uncovered 24 recesses on 16 homes still closed by the city's own wall, which was opened only when it lined up end to end with the drawn front. Any wall between the front and the back of a recess now makes way.
- **Steps on the sidewalk.** Steps nobody saw leave 1.2 m of sidewalk free. Where they cannot, the door comes down to the ground.

**The paired judge.** One reviewer changed its mind on a quarter of the homes. A judge that sees the photo with the drawing before and after the correction, twice and in both orders, decides which one is kept and whether it may be published (`house_choice.py`). A home that fails is read as it was before or left out.

**Outcome.** Of 894 homes read, 774 passed both votes of the judge. Two more were admitted by eye after the recess correction, 7633 De Chateaubriand and 8157 Boyer. 118 are left out, 41 of which were live since the day before. 2,955 homes are drawn. The older homes with a recess were compared with their photos by eye. 154 older homes still fail the judge.

**Pictures taken too early.** After a jump of hundreds of metres the viewer needs about two seconds for the full fronts. 28 homes were judged on their far version, with black openings. Pictures of the live version had the same fault and hid its galleries and floating trim, so some faults looked new. The camera now waits longer after a jump.

**De Chateaubriand in leaf.** Most of its photos show leaves. With all mapped walls joined, 20 of the first 24 homes could be drawn, 7794 included. Its stair curves in reality and is drawn straight.

<a id="wide-homes"></a>
## 2026-12-23 | Can the 309 wide homes be drawn from photos nobody had read?

Yes, mostly. The unchanged reader (26dc648) read 309 homes at least 4.4 m wide with three or more public panoramas taken without leaves, in four batches. 250 are drawn and 59 held back, so 2,426 homes now have their own front. No earlier drawing was lost. Reading them moved the weekly Claude quota from 61% to 63% (last read before the final batch had finished).

- *Held back.* The front's width differs from the map, the openings or entrance do not fit, or one end is out of sight.
- *Checked.* 48 drawn homes picked at random, 12 per batch, were compared by eye with their photos. Doors, windows, balconies, brick and stone mostly agree. Misses: a carport passage drawn as a wall, low white railings drawn as picket fences, and side stairs left out or on the wrong side.
- *Limits.* The comparison was by eye, without a score. These streets are now development data.
- *Corrected the next day.* The list kept only the longest mapped wall of each address, so 50 of the 250 were drawn from a fragment of their front. The "narrow" homes left over are mostly about 7.6 m wide in several pieces. See [the correction round](#correction-round).
- *Next test.* The other 571 homes with photos without leaves, with every mapped wall of an address joined.

<a id="image-audit"></a>
## 2026-12-23 | Did we use every public photo of Villeray?

No. Mapillary holds 40,445 photos in the district, 35,205 of them panoramas; 10,081 were downloaded and 8,900 serve a drawn home. Of 9,428 addresses, 2,168 are drawn from their own photos, 294 were read and held back, 4,022 have photos in reach that nobody read and 2,944 have none.

- *Best next.* 880 homes with three or more panoramas without leaves, starting with the 309 wide ones (1,314 photos), then 1,665 wide homes seen in summer only. Quebec's lidar of November 2023 (CC BY 4.0) can correct heights and roofs.
- *Other sources.* KartaView adds about 98 homes. Google Street View, Apple Look Around, Bing Streetside, Centris and the CMM aerial photos may not be used.

<a id="roof-streaks"></a>
## 2026-12-23 | Why do some roofs show streaks?

Every block was raised without a browser, and level surfaces of different colours within 1.5 mm of each other were measured. Triangles without area flooded a whole row with one home's colour on 5 buildings, and stains shared one height on about 930. Each stain, repair and seam now has its own height: the overlap fell from 3,200 m² to 6 m².

- *Limits.* Walls and sidewalks were sampled by eye only.
- *Next test.* Sweep the lanes and a neighbouring district the same way.

<a id="moving-memory"></a>
## 2026-12-23 | Why does graphics memory grow while the view moves?

Measured on the mini with Chrome's graphics process, gliding for 72 s from 7413 rue Drolet at phone size, then hopping through the façade tour.

- **Repainted pictures.** The ground, the shop signs and the parking signs were thrown away and made again at each new place, about 2 GB over 60 stops. The chip gives that room back slowly. Each now keeps one picture and repaints it. While gliding, the shipped version (026a35c) climbs from 1,219 to 1,519 MB; this one goes from 1,063 to 1,141 MB.
- **Draw calls.** The chip keeps a work area for each call of every frame in flight, about 0.6 MB at phone size and 1.4 MB on a desktop, whatever the call draws: one box costs as much as a thousand. It never gives them back. Fewer triangles in more calls had therefore cost memory. Homes are now grouped by 80 m, walls by 600 m and road markings by 450 m. Frame times did not change. After 24 stops at phone size: 1,811 MB, against 1,915 MB for the shipped version.
- **Rejected.** Waiting for each frame to finish before the next saves 1.2 GB on a desktop but cuts motion to a third of its frames.

**Limitations.** At desktop size, close to the fronts, this version still holds about 0.5 GB more than the shipped one, because it makes more calls. No iPhone was measured.

**Next test.** Join the walls, panels and grounds near the viewer into fewer calls, then measure on an iPhone.

<a id="lighter-everywhere"></a>
## 2026-12-23 | What still makes the viewer crash on phones and stutter on desktops?

Every part of a frame and of the loading was measured again, on the shipped version (026a35c) and on this one, with Chrome on the mini at phone and desktop size and with Safari in the iOS simulator.

| | Shipped | This one |
|---|---|---|
| Phone, view of the district: graphics time of a frame | 7.9 ms | 6.4 to 6.7 ms |
| Desktop, view of the district | 21.2 ms | 13.9 to 14.2 ms |
| Phone at 140 m: longest frame on the processor | about 95 ms | 37 ms |
| Safari's page process while loading, highest of a run | 849 to 861 MB | 767 to 833 MB |
| Pictures on the graphics chip, phone | 293 MB | 121 MB |
| Chrome's graphics process, phone, at rest | 984 to 1,059 MB | 852 to 915 MB |

- *Parts nobody sees.* Roofs, roads, fronts and the city beyond are cut into squares whose triangles are sorted by width, so that a view leaves out what covers a small share of a pixel and the walls that look away (`pieces.ts`).
- *Pictures.* The graphics chip packs each picture into a quarter of its memory after loading, in ASTC on phones and BC7 on desktops (`squeeze.ts`). Pictures that hold unrelated numbers per channel stay as they are: packing moved curbs by up to a metre.
- *Work done while the view moves.* A block of homes was drawn within one frame, 50 to 100 ms at once. Homes now take 3 ms of a moving frame, roof details 2 ms and landmarks one at a time.
- *Loading.* The page made 17 GB of short-lived numbers. Each roof object asked every modelled building for its distance, each front searched every sidewalk of the district, and the bounds of each shape were measured point by point through three. Road markings were kept twice as plain lists.
- *A crash remembered.* When a page dies while in view, the next one in that tab draws with fewer pixels, smaller shadow maps and a shorter reach (`survival.ts`).
- *What looked like a loss.* From above, windows of distant homes became paler. Up close both versions draw the same light frames, so the black openings of the shipped version were the error.

Limits: no iPhone was measured, and the simulator keeps packed pictures unpacked. Times vary by about 10% between runs. Shorter peaks make a crash less likely; they do not prove its cause.

Next test: load it on the iPhone 14 and drag for two minutes, then read the crash report if there is one.

<a id="phone-memory"></a>
## 2026-12-23 | Why did the faster viewer crash on the iPhone?

Xavier could not load the version of [phone-smooth](#phone-smooth): the page crashed. Production went back to the previous version the same hour. The question: how much memory does the page hold, and what holds it?

Memory of the page's process in the iOS simulator's Safari, opening view, about 30 seconds after loading:

| Version | Settled | Peak |
|---|---|---|
| Previous (ec3a726), which loads on the phone | 915 to 953 MB | 928 to 953 MB |
| Crashed (75e8c39) | about 1,150 MB | about 1,150 MB |
| This one | 651 to 751 MB | 763 to 820 MB |

- *What made it worse.* A function made inside the loop that places the house parts kept every matrix of that loop alive, about 400,000 of them. Callbacks on long-lived meshes are now shared functions that keep nothing.
- *What was already wasteful.* Shapes and pictures stayed in memory after the graphics chip had its own copy. `uploads.ts` and `pictures.ts` let go of them after the upload. Shapes that can be tapped keep their triangles.
- *What broke on the way.* A shape shared by several meshes cannot be let go: throwing one mesh away deletes the chip's copy for all. The shop fittings did this (`keepShape`). Clones also need the bounds of their original.

Pictures match on ten views of phone and desktop, except for the random grain of grass. A session of 40 drags and three changes of season gave no error, and memory stayed flat. Speed is that of [phone-smooth](#phone-smooth).

Limits: that memory caused the crash is the likely explanation, not a proven one. No crash report was read, and the simulator has more memory than the phone. When the browser drops the graphics context the page now reloads, since it can no longer refill it.

<a id="phone-smooth"></a>
## 2026-12-23 | Can an iPhone draw the same picture in half the work?

Xavier found the detailed district far too slow on an iPhone 14. The question: what does each frame spend that never reaches the picture?

An iPhone-sized window on the mini's M2 Pro, median GPU time per frame while moving, before (ec3a726) and after:

| View | Before | After |
|---|---|---|
| Opening view | 17.6 ms | 7.9 ms |
| 140 m above the street | 14.5 ms | 6.3 ms |
| On foot | 10.8 ms | 6.0 ms |
| Pond | 11.2 ms | 6.0 ms |
| Whole district | 12.0 ms | 9.2 ms |

The longest freeze while panning at 140 m went from 155 ms to 65 ms.

What was wasted, in the order it paid:

- The ground computed its random patches dozens of times per pixel and tested 135 driveway cuts at every one. A repeating picture (`mottling.ts`) and a map of nearby cuts replace both.
- Cars, vents, stairs and balcony bars were drawn all around the viewer. `sight.ts` keeps only what the camera sees, with a margin; the rest only casts shadows.
- Bars under a fifth of a pixel wide are left out, and shadow maps skip what is finer than their own grid.
- The two shadow maps are redrawn separately, never both in one frame. Fronts, sidewalks and street furniture around a new place are built in turns.
- Moving pictures lost sharpness for good on a 60 Hz screen, because only frames under 15 ms counted as fast. `pacing` in `film.ts` now recovers it, and backs off when that proves too much.

Settled pictures of ten views, phone and desktop, summer, autumn and winter, were compared with the previous version. They match except for where the random patches in the grass fall.

Limits: the iPhone itself was not measured. Its GPU is several times slower than the mini's, so the opening view and the whole district may still give up some sharpness while moving. The next gains there are in the number of triangles in distant buildings and in tree cards at long range.

<a id="second-pass"></a>
## 2026-12-23 | What does a picky 3D artist still object to?

**Question.** Which faults does somebody who builds cities for a living see first, and does each come from a shared rule that can be fixed once?

**Method.** Two critics who had not seen the work each took about 45 pictures, from 2.5 km up to eye level, in four seasons and on a phone, beside about 200 reference photos of the same places. The first gave trees 4, materials 4.5, street 5, light 5, water 6, aerial 6.5 and landmarks 7.5. After one pass, the second gave trees 4.5, winter 5, light 6, street 6.5, materials 6.5, aerial 7, water 7, phone 7 and landmarks 8. The two scales were not calibrated against each other. A further pass on the second list followed, without a third score.

**Shared causes found.**

- *Sawtooth roofs on 111 buildings.* `home_heights.volumes` gave overlapping strips of ground to two homes in turn wherever they met at a corner. Each home now takes its strip whole. The worst outline fell from 165 sharp points to 9.
- *507 of 548 rooms on roofs were false.* Heights were compared with the whole row, so a taller home became a box. A room now needs a lower roof on three sides, a believable height and an edge in the 2018 photo (`roofs.py`).
- *Dark gaps under house fronts.* A front stood level on a sloping street. Every piece that touches the ground now reaches down to it (`facades.ts`).
- *8.7 km of streets without traffic.* `street_life.py` skipped every block with a sidewalk on one side only, so Saint-Laurent, Jean-Talon and D'Iberville had no moving cars, lane paint, lamps or tyre tracks. The far edge is now where the asphalt ends, and nobody parks beside a median. The 14 km still skipped lie on or past the edge of the map.
- *Candy-coloured roof edges.* Colours read on a shaded cornice were lit by full sun on top. Paint that looks up now carries dust (`snowfall.ts`).
- *A beige city.* The film curve had too little contrast and roofs kept the warmth of the aerial photo. The grade was set beside a drone photo taken over the island (`film.ts`, `roofSurface.ts`).

**Parks.** The Parc Jarry method ran on the other Villeray parks with no tracing (`parks.py`). At Jarry itself the stadium forecourt was traced by hand, because its tents read as paving.

**Outside the district.** Roads, lanes, lots, parks and rails are drawn from OpenStreetMap lines in the materials of the district (`outskirts.py`, `painted.py`), which removed the visible edge of the aerial photo.

**Landmarks.** 23 churches, civic buildings and métro entrances are modelled by hand from photos (`landmarks/`). This is an exception to the shared method, kept for buildings that exist once.

**Shops.** A shop with a real name shows nothing invented: no hours, prices or products. `shopNotices.test.mjs` reads every word drawn on one. Rooms, terraces and stalls are illustrative.

**Cost.** On the Mac mini the street takes 18 ms a frame and the air at 350 m 39 ms. The first picture arrives in about 4.5 s and the whole district in 9 to 11 s, from a local server. A phone-sized view holds about 700 MB. No real phone was measured.

**Limits.** Rear walls, yards, fences, sheds and rooms are plausible inventions. Rears of several landmarks were never photographed. Heights outside the district are guessed. There are no people.

**Next test.** Load it on a real iPhone, then run the same steps on a neighbouring district.

<a id="lived-in"></a>
## 2026-12-23 | What separates the model from a photograph of Villeray?

**Question.** Fronts held up at street level, yet the whole looked like a model. Which parts gave it away, and can open data fix each one without drawing it by hand?

**Diagnosis.** Compared with aerial and street photos, the worst were flat light, blank roofs, side walls with repeated windows, lime umbrella trees, a turquoise pond, empty streets and a map that ended like cut paper.

**Light.** The sky is a photographed HDR panorama that also lights the scene (`neighbourhood/skies.py`, `light.ts`). Shadows cover every distance in two maps. Each frame is developed like a photograph, with darkened corners and haze, and a still view is averaged over up to 28 frames (`film.ts`).

**Brick.** The correction of [22 December](#shown-colours) never touched the colour of a wall: the shader greyed the texture before the wall's own colour multiplied it. Red fronts showed a saturation near 0.65 where their photos have 0.35. The grey now comes after, and grows with the redness of the brick. Over six homes checked by eye beside their photos, reds and browns agree; ochre stays slightly warmer.

**Orthophoto.** Its colours are neutral in bright greys and teal in dark ones, so the cast is haze that adds light, and multiplying cannot remove it. Subtracting 0.003, 0.021, 0.022 in linear light gives neutral pavement and green trees (`HAZE` in `around.py`). A first version multiplied, and every roof came out beige.

**Reading the orthophoto.** The provincial JPEG 2000 file is one 98,145 by 70,066 tile. GDAL reads all 2 GB for each block and filled the machine's memory. The file stores coarse detail first, so its first 200 MB closed with empty packets gives the whole region at 1.6 m in ten seconds. `opj_decompress -d` gives 20 cm strips in 15 seconds each.

**Beyond the district.** `neighbourhood/around.py` adds terrain, 31,578 OpenStreetMap buildings, rivers, the elevated motorway with its ramps, and Mount Royal, the Oratory and the Olympic stadium on the horizon.

**Limits.** Heights outside the district are mostly guessed from the footprint. The motorway deck stands 8.4 m above the street everywhere, by rule. Agreement with photos was judged by eye.

**Next test.** Run the same steps on a neighbouring district and count what needs a hand.

<a id="gables"></a>
## 2026-12-23 | Can pointed gables be measured instead of guessed?

**Question.** Tall pointed gables over entrances came out flat or too low (7605 Christophe-Colomb, 7002 De Lorimier).

**Method.** A second, narrow question to the reader gives the peak and the two feet of each gable, for walls and porches ([`house_gables.md`](neighbourhood/house_gables.md)). Facings are cut along the slopes and small roofs are drawn behind.

**Outcome.** All 2,176 homes were rebuilt and none was lost. 24 gabled homes were compared with their photos, and shape, height and edge agree. 1225 Jean-Talon and 7521 Casgrain are parapets and stay as parapets.

<a id="main-streets"></a>
## 2026-12-22 | Does the reader work on commercial streets?

**Question.** Saint-Hubert, Villeray, Jarry and Jean-Talon mix shops, apartment blocks and homes. D'Iberville was read as a residential comparison. Earlier streets were mostly homes.

**Inputs.** 381 buildings with at least five city panoramas without leaves, read with the method frozen after Lajeunesse.

**Outcome.** 333 drawn, 48 held back: 86 of 106, 64 of 74, 62 of 72 and 59 of 66 on the commercial streets, 62 of 63 on D'Iberville. Most were held back because their width differs from the map or an end is hidden. The map now has 1,784 drawn homes. In 60 random pairs beside their photos, storeys, shopfronts, awnings and wall colours agree in nearly all.

**Failures.** 2360 Villeray has a street gable that became a plain hipped roof. 8000–8004 Saint-Hubert was drawn before and is now held back because its entrance does not fit. Octagonal windows come out square, and two pairs of stairs now cross. The stair side of a centred stair was judged from one edge of its bottom step, so mirroring did not flip it; it is now judged from the middle. Shop signs are simplified, and some lose their lettering.

**The remaining streets.** The last 455 buildings were read overnight with the same method: Esplanade 39 of 42 drawn, Saint-Denis 246 of 276, and 107 of 137 on the other streets. The map now has 2,176 drawn homes. Short side streets do worst (78%), mostly because an end of the building is out of sight. The 48 random pairs from this batch agree in storeys, balconies and colours for nearly all. 1100–1110, one of the corner blocks, is a poor match, and tall gables, as at 7445–7449, are cut flat behind a small triangle.

**Next test.** Draw tall gables at their real height, then try hidden building ends with neighbouring panoramas.

<a id="parc-jarry"></a>
## 2026-12-22 | Can a whole park be drawn from open maps and one aerial photo?

**Question.** Seen from above, every field in Parc Jarry is obvious. Can a common method place and draw them all without a visit?

**Inputs.** OpenStreetMap outlines, the city's list of outdoor sports facilities and its backstops, the 2018 provincial aerial at 20 cm, and the 2015 laser surface and ground at 1 m. The sharper city aerials forbid reuse, so they were not used. Photos from Wikimedia Commons and the city's website served as references and are not published.

**Method.** `neighbourhood/parks.py` slides official line templates (`park_shapes.py`) over the paint visible in the aerial. Clay, sand and pavement come from their colours. Stands come from the laser survey on a metre grid, measured from the dug-in court, with the aerial laid over the seats. The viewer adds nets, hoops, goals, fences, water and a flooded rink in winter (`park.ts`).

**Outcome.** 4 soccer fields, 10 outside tennis courts, 2 stadiums, 2 basketball courts, 4 clay and 3 sand diamonds, a rink, 2 pools, a wading pool, a skate area, playgrounds and a cricket pitch. Fitted lines fall on the painted ones. Clay outlines share 70 to 83% of their area with the photographed clay. Three soccer fields came out at about 100 × 60 m without being told.

**Failures and limits.** Paint on the fourth soccer field is faint, and its fitted width (71 m) is probably too large. Ramps, playground pieces and wading pool features are not in any open data: `park_traced.json` holds them, traced by eye from the aerial, so they would not transfer to another park. Most light masts are placed by rule beside lit courts. The view from above says nothing about outside walls, so the stadium's are plain. The aerial is from 2018 and shows a few tents and tables from that summer on the lawns.

**Next test.** Run the same script on another Villeray park and count what appears without tracing.

<a id="lajeunesse"></a>
## 2026-12-22 | Do the height and stair fixes hold on an unread street?

**Question.** Does the [camera correction](#true-lane) work on homes read after it was written?

**Inputs.** 119 homes on Lajeunesse with five or more leafless city panoramas, read with no change to the method.

**Result.** 102 of 119 pass the checks. Over the 37 with a flat roof in the laser survey, odd sides stand a median 0.16 m above it and even sides 0.63 m, and none is more than 1.2 m off. No two stairs cross. The even side is the weaker one: 0.3 m is what a parapet explains.

**Check by eye.** 12 at random (seed 7) against their front photo. All show their own house. 7475 and 7455 have three small arches over the door that are drawn as a flat canopy.

**Held back.** Mostly homes with an end out of sight (7), openings or an entrance that do not fit (8) or a width off the map (3).

<a id="shown-colours"></a>
## 2026-12-22 | Why does the brick look redder than in the photos?

**Observation.** On the ten homes shown to Xavier, red brick was darker and redder than its photo. The black stair of 7540 De Chateaubriand was white. Tall pointed gables over entrances (7605 Christophe-Colomb, 7002 De Lorimier) stopped far too low.

**Causes.** (1) The colour read was fine. The viewer gave a wall in the shade less than half its brightness, with a warm tint from the ground. (2) A stair took the colour of the balcony railing. (3) A pointed section was read in two pieces, its walls and its peak, and drawn as a flat box and a small triangle on the roof.

**Changes.** (1) Walls get more light from the sky and the ground, without a tint ([`surfaces.ts`](street/app/villeray/surfaces.ts)). At 7434 Papineau the wall was read as 128, 72, 62 and shows as 110, 62, 53. (2) [`house_stairs.md`](neighbourhood/house_stairs.md) now asks for the colour of the stair itself. 874 stairs already read were asked again from their saved pictures, six to a request. (3) [`house_trim.py`](neighbourhood/house_trim.py) joins both pieces into one gable. Nine homes have one.

**Joints.** On 912 walls the colour read for red brick was 2.25 times as strong as the whole wall in the photo (Lab chroma, median). The reader names the brick, and the photo also holds grey joints, dirt and haze. The Drolet footage says the opposite, by a tenth, but a phone strengthens colours. The viewer now takes a third of the colour out of brick walls. That share is a judgement between the two references and has not been measured.

**Check by eye.** Four of the nine gables and six other homes. The gables have their full height and the stair at 7540 is black.

**Limits.** Against the [Drolet footage](#drolet-rebuild), red brick is read slightly duller than the phone recorded it, so the reading itself was left alone.

<a id="true-lane"></a>
## 2026-12-22 | Why do the drawn homes look too tall?

**Observation.** Xavier saw homes drawn taller than they are, with too many steps, stairs of neighbouring homes crossing (8380 Henri-Julien) and front steps drawn too narrow.

**Causes.** (1) The city's car drove off its recorded position by about the same amount along a whole side of a street: often a metre, and nearly 4 m along part of Papineau. Widths were fitted to the map afterwards and heights never were. Odd sides came out a median 0.83 m above the laser survey, even sides 0.13 m. Part of Papineau was drawn 30% too small. (2) The upper stairs knew nothing about the home next door. (3) Front steps were never measured and stopped at 114 cm.

**Changes.** (1) [`house_lane.py`](neighbourhood/house_lane.py) finds how far each drive really was from the nearest nine homes on its side, using mapped widths and surveyed roofs, and moves the camera before anything is measured. The ground line that neighbours share moves with it. (2) Where the homes on both sides of a lot line have a stair, each stair stays on its own side ([`house_climb.py`](neighbourhood/house_climb.py)). (3) A new reading measures the front steps and counts them ([`house_steps.md`](neighbourhood/house_steps.md)). The count is kept when it makes steps of 12 to 25 cm.

| Measure | Before | After |
| --- | ---: | ---: |
| Odd sides, median height above the laser roof | 0.83 m | 0.35 m |
| Even sides, median height above the laser roof | 0.13 m | 0.31 m |
| Odd sides, more than 1.2 m off | 22% | 5% |
| Even sides, more than 1.2 m off | 10% | 4% |
| Pairs of neighbouring stairs that cross | 57 | 1 |
| Homes drawn | 1,324 | 1,350 |

A roof edge stands about 0.3 m above the roof the laser saw, so 0.3 m is the target. The survey also feeds the correction, so its agreement is not independent. Step height is: with the correction, the Papineau row drawn 30% too small gets steps of 18 to 20 cm. Over 912 homes the median is 20 cm, and 80% are drawn with exactly the number of steps counted.

**Check by eye.** 17 homes on six streets against their front photo: the ten shown to Xavier, and seven picked at random (seed 99) among wide steps, odd sides and the corrected Papineau row. Step widths and counts look right on nearly all.

**Lost.** 14 published homes are now held back and 40 others pass. Three are on Papineau, where the mapped width is 17 to 24% off. The others lost an opening, an end or a good part of the front.

**Limits.** 8% of the homes still get two steps or more too many, often where a car or shrub hides the bottom ones. One pair still crosses (7599 and 7605 Boyer), because the balcony itself passes the lot line. A side of a street needs five read homes. Upper stairs keep one standard width, which agrees with the photos. All these streets are development data.

**Cost.** 1,658 homes read again for their steps, about 1% of a week of the subscription.

**Next test.** Freeze this and measure it on the next unread street.

<a id="over-bays"></a>
## 2026-12-22 | Where do the windows above a low bay go?

**Observation.** Ten random homes beside their photos showed 7540 De Chateaubriand without two upstairs windows. The reader had them. The drawing step squeezed every opening over a bay into the bay's own height and dropped what did not fit. Seventeen drawn homes had a bay that stops well below the roof, and five of them had lost upstairs openings.

**Change.** The main wall over a low bay is now drawn as part of the front, with its own windows, brick and roof edge ([`house_blocks.py`](neighbourhood/house_blocks.py)). 40 homes change and 4 held back now pass (1,324 in total). None is lost. 12 of the 44 were compared with their photos and all have their windows.

**Limits.** Tall triangular gables over an entrance are drawn much too low, as at 7605 Christophe-Colomb and 7002 De Lorimier.

<a id="six-streets"></a>
## 2026-12-22 | Does the reader hold up over 800 homes on six streets?

**Inputs.** Unread homes at least 4.4 m wide with five city panoramas from November to April. Same reader and examples as for the [first 100](#bare-trees). Two shared rules changed on the way: the stair before the balcony and the [width check](#car-lane).

| Street | Read | Drawn |
| --- | ---: | ---: |
| Henri-Julien, the rest | 224 | 210 |
| De Chateaubriand | 77 | 76 |
| Boyer | 92 | 85 |
| Christophe-Colomb | 91 | 79 |
| De Lorimier | 163 | 156 |
| Papineau | 157 | 127 |
| Total | 804 | 733 |

**Check by eye.** 12 drawn homes per street, at random (seed 7), against their front photo. All 72 show their own house. Seen wrong: a stair on the wrong side (8532 Henri-Julien, corrected by the stair rule), a small balcony left out (7211 Boyer) and a winter car shelter drawn as a porch (8050 Papineau).

**Held back.** On Papineau, 21 of the 30 homes held back have openings that do not fit. Elsewhere the reasons are spread out.

**Also fixed.** Two long front paths on Christophe-Colomb sank up to 2 cm under the lawn. A path now rises with the ground between the steps and the sidewalk.

**Limits.** One author judged the sample by eye. Tan and orange brick is still too saturated.

**Cost.** Photos deleted after each street. Reading took about ten seconds a home with ten readers at once, and all 804 used about 7% of a week of the Claude subscription, other work of the day included.

<a id="car-lane"></a>
## 2026-12-22 | Why do so many right readings fail the width check?

**Observation.** On the rest of Henri-Julien the check held back 26 of 224 homes because the read width was over 16% off the map. The whole odd side read about 13% too wide and the even side about 7% too narrow.

**Cause.** The city's car sat about 1.2 m closer to the odd side than its recorded position. The reader had the right ends of the house. The drawing already fits every home to its mapped width, so only the check was wrong.

**Change.** A home is now held back when its width fits neither the map nor the nearest nine homes on its side of the street ([`house_check.py`](neighbourhood/house_check.py)). 26 more homes pass, 18 of them on Henri-Julien, and none that passed before fails. 12 of the 18, drawn at random (seed 3), all show their own house.

**Later.** The [camera itself is now moved](#true-lane), which also corrects the heights.

**Limits.** A neighbour's house read by mistake passes if it is as wide as the right one. The check never caught that. It needs five read homes on the same side.

<a id="bare-trees"></a>
## 2026-12-22 | How well does the reader do on photos without leaves?

**Question.** On a street nobody had read, how many homes pass when every photo dates from November to April?

**Inputs.** 100 homes on Henri-Julien, 7176 to 7786, with 241 city panoramas. Six stretches had 100 unread homes in a row, each with at least five such panoramas. We took this one because it runs beside Drolet, before looking at any photo. The method was frozen at `aab3417`. Corner walls and fronts under 4.4 m wide were left out. The ten homes of the stretch read earlier do not count.

**Result.** 95 of 100 homes passed the automatic checks. Of the 104 hidden homes read again earlier that day, about half passed. On most homes every photo agreed with the others. The five held back: two mostly hidden, one wider than the map, one without a visible end and one whose openings did not fit.

**Check by eye.** 16 of the 95, drawn at random (seed 7), against their front photo. All 16 show their own house. 14 have doors, windows, balconies and stair in place. On the other two (7258 and 7611) the stair left the end of the balcony instead of its middle.

**What changed afterwards.** (1) A stair the photos show leaving the middle of the railing now runs before the balcony, if the yard has room. Nine homes changed, four of them on other streets, and all nine agree better with their photo. (2) Shrubs and dry leaves came out brown in the summer scene. Orange to olive browns now turn green. Red leaves keep their colour. Henri-Julien is development data from here on.

**Limits.** One author judged the sample by eye. Orange and tan brick is still too saturated, as at 7247.

**Cost.** 4.8 M input and 0.77 M output Sonnet tokens for the main and detail readings, plus the smaller calls for doors and stairs. Cutting the photos took five minutes and reading them fourteen.

**Next test.** Freeze the method again and read another street. About 1,760 unread homes at least 4.4 m wide have five such panoramas.

<a id="load-by-area"></a>
## 2026-12-22 | Can the viewer carry thousands of drawn homes?

**Method.** [`homes.mjs`](street/homes.mjs) splits the drawings at build time: an outline of every home, the 200 homes others borrow most from, and the remaining pieces in squares of 320 m that load within 240 m of the visitor (160 m on a phone).

**Result, same 485 homes, phone at a quarter of its speed.**

| | All at once | By area |
| --- | ---: | ---: |
| First download | 9.3 MB | 8.2 MB |
| Triangles, opening view | 2.12 million | 1.11 million |
| Memory, opening view | 230 MB | 198 MB |
| Start | 5.6 s | 4.9 s |

The 95 homes above then added 0.1 MB to the first download. All at once they would have added about 0.5 MB. Desktop views from 140 m, 180 m and the opening distance look the same as before.

**Limits.** The outline still grows with the number of homes, by about 0.8 KB each, so 3,000 homes would need 3 MB. Limiting the patterns to 200 homes changed which drawing some undrawn homes borrow, 7413 rue Drolet among them. The aerial view and district map are most of the remaining download.

<a id="more-photos"></a>
## 2026-12-22 | What do the unused Mapillary photos add?

**Question.** The city's 2024 and 2025 panoramas leave many homes behind summer trees. Can the photos never used so far, by any contributor, date or kind of camera, show them?

**Inputs.** Records of 28,287 photos within 30 m of a home, through the project's own Mapillary client: city panoramas (17,156), the volunteer `une_abeille` (7,463), flat city photos (about 2,980) and small sets by others. A home counts as reached when a photo is within 24 m, holds 60% of the front, and no building stands between ([`photo_reach`](neighbourhood/photo_reach.py)). That is geometry only and says nothing about trees.

**Largest finding.** 2,529 homes without a drawing have at least five city panoramas taken between November and April, when trees are bare. They need 8,372 photos, on 52 streets. The November 2023 and March 2024 drives sit within 0.2 m in height and about 1 m along the street of the drives already in use.

**Outcome on hidden homes.** 173 homes had been held back. 104 had unused panoramas and were read again, and 16 on Drolet gained flat photos. 54 now have their own drawing, 50 from panoramas and four from Drolet's flat photos (7334, 7348, 7352 and 7461). None of the 431 drawn before was lost. The other 119 still borrow a drawing, mostly because every photo is blocked, the width differs from the map or the steps do not fit. 7413 rue Drolet is one of them: a tree covers it in all photos, though two sets of photos agree on three floors, brown brick and a stair on the left.

**What changed.**

- [`photo_match`](neighbourhood/photo_match.py) matches pictures with ALIKED and LightGlue instead of SIFT. Homes went from one or two photos that agree to most of them (16 of 18, 18 of 21).
- [`drive_match`](neighbourhood/drive_match.py) places a drive of flat photos against placed panoramas. The October 2019 drive on Drolet was recorded 4 to 8 m behind and 2 to 5 m beside its true place, with the camera about 1.2 m above the road. Seventeen unsolved frames borrow direction and lens from the frame before or after.
- Homes behind another building no longer count as seen.

**Counterexamples.** (1) Averaged over 30 frames, the flat drive was 3 to 4 m off, and 7424 and 7444 Drolet were drawn as the house next door. Each frame now follows the strong matches within two frames of it, and frames without any are dropped. (2) Reading the same leafy photos a second time let four homes pass the checks by luck. A second reading only counts with a photo the first did not have. (3) The skyline method fails on flat photos: too few roofs in view. (4) Posts seen from far aside landed metres beside their balcony. They now follow the balcony they carry. (5) The matcher cut the main photo of 7500 Berri about a metre off, and its second reading lost the right-hand stair and windows. Six homes that had passed were read again from the same photos, and all six keep their first drawing.

**Limits.** Where no panorama shows the wall, the flat drive has no place. That is the case for its last frames, beside a test home. Volunteer panoramas are only checked against the skyline when several frames of a drive are on the mini. Their camera height (2.1 m) comes from 13 matches in three drives. All homes here are development data and were judged by eye against their photos.

**Cost.** The first pass over 104 homes took 5.1 M input and 0.87 M output Sonnet tokens for the main and detail readings.

**Next test.** Read the 2,529 homes with bare-tree panoramas, street by street, after the viewer loads homes by area.

<a id="hidden-homes"></a>
## 2026-12-22 | Why do some homes look right and others clearly wrong?

**Question.** One home on the pilot street stood one floor short, in the wrong brick and with its stair on the wrong side. Which classes of error does it stand for, and can shared methods fix them?

**Causes.** (1) Its photos were rejected, rightly: trees or a van hide it in the three street views, and two others look at the corner building in front of it. It therefore borrowed the drawing of another home, chosen without looking at its brick or stair. On Drolet 19 of 54 homes are in that position. (2) One mapped roof covers 17 homes there and carries a single height, 7.5 m. The survey measures 10.3 m at a test home. (3) A fifth of the mapped street wall (21 of 107 km) belongs to no address, mostly the long sides of corner homes, and was drawn blank. (4) Side walls took one brick per block.

**What changed.**

- [Height per home](neighbourhood/home_heights.py) from the 2015 laser survey, corrected by the floors in the assessment roll, or from the photos where a home was drawn. 2,357 homes get their own. Against 421 photo-measured homes, before the photos were allowed to decide: more than 2 m off fell from 22.8% to 10.7%, median error from 0.90 to 0.76 m.
- [Facts of hidden homes](neighbourhood/house_facts.md): brick, floors and stair side, with "unsure" allowed. One low-effort Sonnet call per home, read for 169 homes held back so far. On the 21 Drolet homes with a measured stair for which it named a side, it agreed on 20. The other, 7407-7411, has a corner stair with its foot at one end and its landing at the other. The borrowed drawing now takes the brick and turns to put its stair on the known side.
- [Side walls](neighbourhood/side_walls.py): 1,322 stretches go to the nearest home and get plain windows.
- Solid walls take the brick of the nearest front. Homes with a brick porch no longer lend their drawing.

**Limits.** The windows, doors and ironwork of a hidden home are still borrowed. The windows on side walls are invented. The survey predates anything built after 2015. Photo colours of shaded brick are judged by eye. The prompt for the stair was corrected after looking at a test home, so that home is development data. The agreement above was measured with the corrected prompt.

**Replay.** Rebuild `facades.bin`, then `home_heights`, `side_walls`, `house_facts <reader roots>` and `house_release` again, which cuts the shared roofs at the new heights.

**Next test.** Facts need far less of a view than a drawing. Read them for homes on streets whose photos are not on the mini yet, and count stairs and floors against a hand-checked sample.

<a id="drolet-detail"></a>
## 2026-12-22 | Can city photos give every street the detail Drolet had?

**Question.** The hand-made Drolet had panes, stone heads, ironwork, planting and doors that the automatic homes lacked. Can the same city photos supply them?

**Inputs.** 770 homes with photos already on the mini, all development data. Sonnet 5.6 readings, no film and no earlier drawing. Code from `313a53b` to the commit of this entry on `photo-reader`.

**What was tried, and kept.**

1. *Full photo sharpness.* The first reading sees 70 pixels a metre. [`house_detail`](neighbourhood/house_detail.py) cuts the same photo at up to 150 and reads panes, heads, sills, brick mix, rails, posts, fixtures and garden. 14.25 M input and 2.03 M output tokens.
2. *Reusable parts.* The viewer draws these named parts in full within 90 m (60 m on phones) and as plain boxes farther away (`craft.ts`).
3. *Doors up close.* [`house_doors`](neighbourhood/house_doors.py) reads 2,211 enlarged doors. Only the 800 marked sure are used.
4. *Stairs from the ground up.* The saved crops ended 70 cm below the ground line, so the foot of any stair more than about 2 m out was missing. [`house_stairs`](neighbourhood/house_stairs.py) cuts wider and lower pictures. How low the bottom step appears gives its distance from the wall. [`house_climb`](neighbourhood/house_climb.py) weighs that against the usual slope and the shape seen. 330 stairs read; 300 of 303 drawn cases find a fit.
5. *Homes without a reading.* They borrow the drawing of a similar home (`typical.ts`). About 1,230 fronts split into narrow setbacks, formerly blank, now get doors, windows and balconies (`narrow.ts`). These are plausible, not measured.

**Failures found on the way.** Sharp crops first skipped the camera alignment: 126 of 344 homes were cut to the side, some by a whole house. They were realigned and read again. 17 of 540 still mismatch on a secondary view. Asked for positions on a 0 to 1000 scale, the model answered in pixels on tall pictures; pixels with the size stated worked in the seven cases checked by eye.

**Result.** 703 walls at 421 addresses come from photos and 11 hand-checked drawings remain. An AI reviewer ([`house_audit`](neighbourhood/house_audit.py)) compared 36 random read homes with their photos in each round.

| Round | Clearly this home | Recognisable | Stair remarks (severe) |
| --- | ---: | ---: | ---: |
| Second, sharp readings | 26 | 10 | 28 (6) |
| Third, doors up close | 26 | 10 | 32 (7) |
| Fourth, first curved stairs | 27 | 9 | 31 (6) |
| Fifth, stair feet | 31 | 5 | 30 (4) |
| Sixth, stair shapes kept | 31 | 5 | 30 (3) |

**Limits.** One AI reviewer, one vote, the same development homes each round, and the working photo as reference. Scores moved by up to two homes in each direction with little change in the drawings, so the last step shows no gain. Stair remarks stay frequent and only get milder. Nothing here measures borrowed homes, which most of Villeray still is.

**Phone cost.** With the processor slowed four times, street view on the fifth-round build takes 25 ms a frame against 33 before and holds 199 MB against 226. It draws 2.2 M triangles against 1.8 M. `facades.bin` went from 2.8 to 2.0 MB. Load times vary by about a second between runs.

**Next test.** Repeat the audit on homes from an untouched street, with reserved photos.

<a id="second-reading"></a>
## 2026-12-22 | Do the Drolet fixes change homes that were already published?

**Question.** 155 homes were drawn before the position, short-wall and balcony-roof fixes from [Drolet](#drolet-rebuild). Were they right?

**Inputs.** The same 155 fronts, read again from city photos with one Sonnet 5.6 request each. 142 reserved cameras stayed out. Reader and checks as in [the 290-home trial](#trial-290).

**Result.** 117 pass the checks and replace the first drawing. 95 of them have the same count of upper windows, upper doors, balconies and stairs as before, and 22 differ. In the photos, most of the 22 are clear corrections. One is worse: 7837-7841 Saint-Hubert gains a balcony.

**Main finding.** Some published homes were drawings of the house next door. The first reading used photos recorded 2 to 12 m from their true place, and the checks could not notice because the neighbour is a plausible house. 8150 Lajeunesse, 7929-7931 De Gaspé and 7992-7996 De Gaspé are examples.

**Rule added.** When the second reading is held back, the first drawing stays only if its main photo stands within 1.5 m of the same place in both (`house_release.misplaced`). 13 homes stay and 25 return to the generic front. At least one of the 25, 370-372 Crémazie, looked right: its main photo was simply not used again. The published total goes from 456 homes to 431.

**Blind check, and its weakness.** I counted 22 homes in reserved photos before opening the second batch. On the 18 that were redrawn, old and new readings each match 56 of 65 counts. The sample missed the wrong-house failure, and similar neighbours give equal counts. Matching counts do not prove that the right house was drawn.

**Limits.** The 22 differences were judged by me, knowing which reading was new. Depth was not scored.

**Next test.** Score identity as well as counts: compare each drawing with its own reserved photo and with the two neighbours, and ask which fits best.

<a id="wall-colour"></a>
## 2026-12-22 | Can wall colours be corrected for the light?

**Question.** City photos were taken under different skies. Can one shared rule bring wall colours closer to the truth?

**Inputs.** 38 Drolet homes. The reference is the original phone footage, sampled on clean patches of wall chosen by eye. A method had to help on both sides of the street. Learned corrections were fitted on one side and scored on the other.

| Method | Odd side, median error | Even side, median error |
| --- | ---: | ---: |
| Colour as read | 12.6 | 10.8 |
| Shared shift, learned on the other side | 12.1 | 12.3 |
| Sonnet 5.6 picks from a printed colour chart | 8.2 | 15.6 |

Using the sidewalk or road as a grey card was much worse, up to about 30. Measuring wall pixels directly gave 17.6 over both sides.

**Outcome.** Nothing passes, so nothing was released. Red brick is already close. Orange, tan and golden brick lose warmth. The errors differ from home to home with no common cast.

**Limits.** One street, one phone, and a reference that carries the phone's own colour processing.

**Next test.** Combine several drives per home. Two dates under different light may agree on the brick where one photo cannot.

<a id="drolet-rebuild"></a>
## 2026-12-22 | Can city photos replace the filmed block?

**Question.** How close does the automatic reader come to the filmed models of Drolet, on a street with only two or three city photos per home?

**Inputs.** All 54 mapped homes of Drolet between Faillon and De Castelnau. 45 city panoramas, no film, no reviewed drawing. One Sonnet 5.6 request per home ([`house_whole`](neighbourhood/house_whole.py)), then automatic checks ([`house_check`](neighbourhood/house_check.py)). The film models were photographed straight on and counted by a separate Sonnet request that never saw the city reading. There was no reserved camera, since the film is the check.

**Three shared faults found and fixed.**

1. *Position.* The 2024 drive recorded its positions 7 to 9 m late, one house off. [`camera_track`](neighbourhood/camera_track.py) slides each stretch of a drive until the city's roof heights meet the sky in the photos. It uses no film. The 2023 drive measured within 1 m and was left alone.
2. *Missing wall.* Mapped fronts skipped wall pieces under 2.25 m, so a home was often half its width. [`lot_fronts`](neighbourhood/lot_fronts.py) recovers them from the lot lines: 4,567 pieces at 3,159 homes in Villeray.
3. *Balcony roofs.* City outlines follow roofs, so a covered balcony reads as a wall one or two metres before the brick. `house_views.backdrop` puts the front on the brick beside the bump. This touched 38 of 54 homes.

| Published homes, against the film | Before fix 3 | After |
| --- | ---: | ---: |
| Passed the checks (rules as they stood) | 34 | 39 |
| Median error, opening centre across | 0.22 m | 0.14 m |
| Median error, opening centre up | 0.20 m | 0.13 m |
| Median error, roof | 0.49 m | 0.31 m |

The 40 homes that passed `doubts` contain 220 of the film's 248 openings within 0.9 m, 89%. Door count matches on 23 of 40, windows 21, balconies 35. Later checks lowered the published homes to 35 of 54.

**The film is not always right.** The even side was only filmed from across the street, and its models are partly guesses. At 7334 and 7359 the photos show balconies and windows the film model lacks. Two film lots are placeholders. The odd side is the fairer check.

**Colour is not corrected.** The reader copies the wall colour as it appears in the photo. The film model is no reference for it: the phone footage of 7349-7351 shows brown-orange brick where that model has yellow. See [the colour trials](#wall-colour).

**Checks changed after scoring.** Openings seen partly through leaves were as accurate as clear ones, so they no longer hold a home back. Openings the model inferred were wrong about half the time, so they still do. Homes with under two openings per storey are now held too. Drolet is therefore development data, and these rules need a fresh street.

**Outcome.** 37 homes published with wall textures, 17 held back and shown as generic homes. The film models, their loader and the guided walk left the viewer.

**Limits.** Streets released before this used the shorter walls and the balcony-roof plane. Their counts were scored, their depths were not.

**Next test.** Read the earlier streets again with fixes 1 to 3, and score a street nobody has looked at.

<a id="trial-290"></a>
## 2026-12-22 | Does the method hold on 290 homes it has never seen?

**Question.** With no person looking, how many homes can be published from photos already on disk, and are they right?

**Inputs.** 290 undrawn residential fronts on ten streets, each with at least two city photos: De Gaspé, Berri, Saint-Hubert, Boyer, des Écores, De Lorimier, Casgrain, Chabot, Lajeunesse and Henri-Julien. Reader, camera correction and wall rules as fixed on [Drolet](#drolet-rebuild). One Sonnet 5.6 request each. 30 cameras were kept out of every home's photos beforehand.

**Result.** 167 homes published, 123 held back. Most common reasons in the first pass: mostly hidden 32, width differs from the map 31, half the front blank 20, no entrance 17.

**Check.** I counted upper windows, upper doors, balconies and outside stairs in 15 of the 30 kept-out photos, those where the front was clearly visible, before opening the readings. Exact: windows 15 of 15, doors 14 of 15, balconies 15 of 15, stairs 13 of 13. The miss is one extra door at 8012-8016 Saint-Hubert.

**Rules changed after looking.** The viewer's generic shop front no longer covers a home read from photos. Homes whose steps would reach the road are held back.

At 7418 De Gaspé a tree hid the front, both ends included, and six steps in the photo became a blank base 3.9 m high. Two checks in [`house_check`](neighbourhood/house_check.py) now catch the class: no end of the front in sight, and a door more than four steps higher than the steps counted. They removed 11 of the 178 homes that had passed, and 2 on Drolet. The step limit was set after a stricter one removed 49 homes, many only one or two steps off.

**Limits.** 7531-7539 Casgrain looked sound and is held back by the step check. The 15 scored homes are the easy ones, and all sit among the first 58 on the list, so the score says little about trees or the other streets. The counts were made by the assistant that built the method. Depths, colours and ground floors were not scored. Shop signs are often blank. Mapillary refused further downloads during the night, so only homes with photos on disk could be tried.

**Next test.** Score homes from the other streets, including partly hidden ones.

<a id="corner-sides"></a>
## 2026-12-22 | Can a corner home show both its walls?

**Question.** Do city photos of the side street let the same reader draw a corner building's second wall?

**Inputs.** Every side wall that faces a road at a home already prepared for reading, with at least two photos on disk: 17 walls ([`house_sides`](neighbourhood/house_sides.py)). Same prompt, plus one note that the wall may have few openings and no entrance.

**Result.** 15 of 17 readings passed. The other two were hidden by trees or cut off. At 7400 De Lorimier the drawn wall was compared by eye with the photo: windows, brick bands, corner stones and shop front agree. No other wall was scored.

**Rules added.** A side wall may be mostly brick, so it skips the checks for entrances, blank walls and few openings. It is drawn only where the front is drawn.

**Published.** 9 side walls, among those whose front passed too. One wall on a lane was dropped because its steps had no sidewalk to reach.

**Limits.** Cut and rounded corners are still square. Most drawn corners have no side street photo on disk.

<a id="phone-faster"></a>
## 2026-12-22 | What made the viewer faster on a phone?

**Method.** Same measurement as [before](#phone-load). A physical phone was not measured.

| | Before | After |
| --- | ---: | ---: |
| Start, CPU slowed four times | 6 to 8 s | 3.6 to 3.9 s |
| Draw calls, opening view | 655 | 235 |
| Draw calls, 7413 rue Drolet at street level | 343 | 265 |
| Draw calls, whole neighbourhood | 2,318 | 255 |
| Texture memory, opening view | about 200 MB | 94 MB |

**What changed.** The filmed rows left. Each front path looked for its sidewalk among all 1,725 of Villeray, which took a quarter of the start time, and now skips the distant ones. The browser unpacks the map files itself. Above 900 m, crowns are drawn in 1,100 m groups, and roofs and walls in 500 m blocks. Phones get the aerial photo at half size.

**Limits.** Triangles per frame barely moved: 1.9 million in the opening view with the 290-home trial added. Before those homes, the opening view took 197 draws. Homes still download all at once, 9.3 MB on a first visit.

<a id="one-request"></a>
## 2026-12-21 | Can one request replace the whole review?

**Question.** Does a single Sonnet 5.6 request per home, covering measurements, trim, recesses, site and surfaces, match the six-call pipeline?

**Inputs.** Papineau (14 homes) and De Lorimier 7400-7499 (23), scored against the same counts as before. Code at `04fb162`.

**Result.** Papineau doors 10/11, windows 11/11, balconies 13/13, stairs 14/14. De Lorimier doors 14/15, windows 12/13, balconies 21/21, stairs 23/23. Both pipelines get 24 of 26 door counts. A request takes about 26,000 tokens in and 2,000 to 6,000 out, against about 90,000 before.

**Hold-back.** With no second look, [`house_check`](neighbourhood/house_check.py) refuses a home whose reading is mostly inferred, has no way in, does not fit the mapped width or leaves openings that cannot be placed.

**Limits.** These streets had almost no errors, so they could not show whether the checks catch the right homes. Drolet, above, was the first real test.

<a id="corner-survey"></a>
## 2026-12-21 | Which blocks do corners, shops, condos and public buildings need?

**Question.** Which pieces are missing for the buildings the earlier survey barely saw?

**Inputs.** 156 buildings drawn at random by type: corners, shops, recent condos, apartment blocks, schools and churches. Sonnet 5.6 read two or three straightened city photos of each and listed what the kit could not draw. Code: [`house_survey`](neighbourhood/house_survey.py).

**Result.** 135 were visible, 21 had no usable photo. Buildings needing each piece: sign lettering 49, curtain wall 17, pilasters 13, columns 12, murals 8, arched openings 7, car passages 6, many-pane windows 6, vertical fins 6, loading doors 6, towers 5, rounded walls 5, ramps 5, enclosed vestibules 4, set-back storeys 4, corner entrances 3. Fire escapes, rose windows and stairs inside a passage appeared once each. Wall air conditioners (27) and roof equipment (17) are common and small.

**Built.** Sign lettering, arches, many-pane, curtain and louvred windows, pilasters, corner stones, columns, fins, enclosed vestibules and dormers ([`house_parts`](neighbourhood/house_parts.py)). Ten wall surfaces (four bricks, painted brick, two stones, stucco, siding, panel) come from one 178 KB [generated image](neighbourhood/wall_textures.py). Sonnet chose a surface for the 254 homes already drawn.

**Limits.** One model did the counting and nobody checked it building by building. Towers, rounded walls, set-back storeys, murals, ivy, roof equipment and fire escapes are not drawn. The new pieces have unit tests but no released home uses them yet.

**Next test.** Read the new homes with these pieces offered and compare with the photos.

<a id="sonnet-reader"></a>
## 2026-12-21 | Can a cheaper model read the houses?

**Question.** Does Sonnet 5.6 measure façades as well as Opus 5.6, and what would the rest of Villeray cost?

**Inputs.** The first reading only, same prompt, photos and six worked examples, on Papineau (14 homes) and De Lorimier 7400-7499 (23). Code at `6495420`.

| Exact counts, scored homes | Opus, first reading | Opus, after review | Sonnet, first reading |
| --- | ---: | ---: | ---: |
| Papineau doors, windows | 11/11, 11/11 | 11/11, 11/11 | 11/11, 11/11 |
| De Lorimier doors, windows | 13/15, 12/13 | 13/15, 12/13 | 15/15, 13/13 |
| Upper balconies, both streets | 34/34 | 34/34 | 34/34 |

Against the final Opus readings, Sonnet's opening edges differ by a median of 1 pixel (90th percentile 3). It left 3 of 388 openings unmatched and gave 52 a different door or window type. Nobody checked which type was right.

**Cost.** The last 83 homes used about 90,000 tokens each over six calls, $0.69 at list price. The first reading costs $0.18 with Opus and $0.11 with Sonnet. The review rounds changed no count on these 37 homes. About 5,800 undrawn frontages have a plausible city photo and 3,300 have none.

**Limits.** Homes with uncertain counts are not scored, so the hard cases are missing. The counts were made by the assistant that built the method. Review, trim, recess and site readings were not tried with Sonnet.

**Next test.** Ask for the reading, trim, recesses and site in one Sonnet call, and compare on an unseen street.

<a id="phone-load"></a>
## 2026-12-21 | What slows the viewer on a phone?

**Method.** Headless Chromium on the mini at 390 × 844, pixel ratio 3 and CPU slowed four times, against the public site at `6495420`. A physical phone was not measured.

| View | Draw calls per frame | Triangles per frame |
| --- | ---: | ---: |
| Opening view | 655 | 1.6 million |
| 7413 rue Drolet, street level | 343 | 1.8 million |
| Whole neighbourhood | 2,318 | 2.4 million |

A first visit downloads 13 MB, 5 MB of it the two filmed rows of Drolet, which load wherever the visitor is. The page takes 6 to 8 seconds to start. Textures take an estimated 200 MB of graphics memory. The 307 public drawings hold about 61,500 boxes, so thousands of homes need loading by area.

**Walls.** Every wall outside the filmed rows shares one drawn brick pattern, tinted per home. Stone, siding and panels are flat colour.

<a id="permit-sectors"></a>
## 2026-12-21 | Which permit sector does each parking sign belong to?

**Method.** The municipal sign records leave out the sector number. The borough's public map lists 1,000 permit segments along the curbs and 20 zones. [signs.py](neighbourhood/signs.py) gives each permit sign the sector of the segment within 6 m, or of the single zone around it.

**Result.** All 1,340 permit signs in Villeray get a sector. 1,254 have a segment within 6 m, and the sign's hours match the segment's hours on 1,230 of them. That comparison was not used for matching. The other 86 take the number of their zone. Six signs belong to sector 383, reserved for car sharing.

**Limits.** Four signs name two sectors and show only the one we found. City photos are sharp enough to read the number at two poles on Boyer (159506 and 145994). Both say 296, as matched. Other sectors were not checked against photos.

<a id="four-new-streets"></a>
## 2026-12-21 | Does the house reader hold up on streets it has never seen?

**Question.** What breaks when the reader and its building blocks run on homes nobody picked for them?

**Inputs.** Four stretches chosen by municipal photo coverage and home count, not by looks: Saint-Hubert 7800s (23 homes), De Gaspé 7900s (23), Lajeunesse 8100s (23) and Boyer 7300s (14). 330 panoramas. The first pass ran unchanged from `8383b9d` on all 83 homes in about 14 minutes. The reviewer raised 44 issues at 32 homes in the first round and 15 at 12 homes in the second.

**What the first pass got wrong.** Openings, doors and balconies mostly transferred. This is a judgment by eye against the photos, not a count. The large faults came from trusting the municipal volumes:

- The map drew steps of about 2 m in fronts that are flat. The sideways slide between photos measures them at 0 to 0.12 m on Lajeunesse. The same check measures the real step at 7813 Saint-Hubert at 0.74–0.79 m (map 0.72 m) and the De Lorimier bays at 1.34–1.46 m (map 1.36–1.41 m).
- Roof heights copied from the map did not match the photos.
- Parts of the volume stood before the drawn front and covered its windows.
- Stairs ran past the sidewalk into the road.

**Change.** [house_depth](neighbourhood/house_depth.py) measures each mapped set-back and draws one plane where the photos show one. Heights come from the photo. A front moves ahead of a volume that would cover it. Stairs and steps end before the curb. The rules are shared and apply to the earlier streets too, where they also flattened nine Casgrain homes and one on De Lorimier.

**A fault of our own.** Steps leaving a landing sideways were drawn about 50 m from their house. A local variable had replaced the wall width in the drawing code. It affected 14 homes, two of them already public. A slab test on the new streets exposed it, and a test now checks that every piece stays near its wall.

**Result.** 79 homes were added. Four on De Gaspé (7901, 7918, 7930–7934, 7998–8008) were left out because the photos show less than half of the front. The public tour has 254 stops.

**Limits.** These streets informed the fixes, so they are development data now. De Gaspé only has photos with full summer leaves and is the weakest street. The even side of Lajeunesse is mapped about 2 m too close to the road, so its front gardens are missing. Corner homes still show one façade. Unnamed pieces of municipal wall stay blank, for instance around 7896 Saint-Hubert.

**Next test.** Freeze this version and count doors, windows and balconies on another unseen street before looking at the drawings.

<a id="roofs-and-yards"></a>
## 2026-12-21 | Can the kit draw small houses, towers and front yards?

**Method.** A separate reading, [house_site](neighbourhood/house_site.md), reports the roof shape, angled bays, entrance steps, chimneys and front yard. [house_roofs](neighbourhood/house_roofs.py) builds hip and gable roofs over the municipal footprint. Bay walls can turn away from the street, stairs can turn on a landing, and porches can stand on lattice. The viewer places fences, hedges and low walls along the sidewalk and leaves the entrance path open.

**Result.** We read the 66 released reader buildings again and added ten survey buildings chosen because a reviewer had noted one of these pieces. The bungalow at 2385 Villeray has a hip roof, 7185 Sagard a gable facing the street and 6968 Chabot a corner tower with a pointed roof. Side-by-side pictures against the municipal photos were judged by eye. There is no score.

**What went wrong first.** A ridge stands several metres behind the wall, so its height read straight from the photo came out too low. It is now corrected for an assumed 5 m setback. A tower was drawn twice, once as a raised roof line and once as a tower. Fence pieces under one metre looked like stray objects and are dropped.

**Limits.** The buildings were chosen for these pieces, so this does not measure how often a random street needs them. The ridge setback and roof depth in the preview are assumptions. Corner buildings still show one façade. One house was left out because its bay was read too low and left a hole in the wall.

<a id="recesses"></a>
## 2026-12-21 | Can balconies and entrances sit inside the building?

**Method.** A drawing can now hold recesses, each with its own back wall, sides, ceiling, floor, piers and railing ([house_blocks.py](neighbourhood/house_blocks.py)). The viewer cuts the same opening in the solid municipal shell. A separate reading, [house_inset](neighbourhood/house_inset.md), compares the left and right views and reports a recess only where an inner wall shows. Windows and doors photographed at the back are moved and enlarged by the camera distance, so a door keeps its real size.

**Result.** On the 61 homes of De Lorimier, Casgrain and Papineau it reported four recesses at three addresses. Three are drawn, at 7357–7359 and 7330–7332 Casgrain. The fourth, a corner shop entrance, was too narrow after making room for a window. We then ran six survey buildings chosen because a reviewer had noted a recess. It found the balconies at 7151–7157 Saint-Dominique, 7169–7171 Christophe-Colomb and 370–372 Crémazie Est, and the entrance at 8125–8127 Saint-Laurent. It reported none at 1615 Jarry Est and 2015 Bélanger, where the survey had noted a set-back entrance.

**Limits.** These buildings were chosen for their recesses, so this does not measure how many a random street would miss. Recesses are drawn at most 2.5 m deep. A stair inside a passage is left out.

<a id="missing-blocks"></a>
## 2026-12-21 | Which building blocks are missing?

**Question.** Which reusable pieces do Villeray buildings need that the kit cannot draw?

**Sample.** 158 buildings drawn at random from the district, viewed in municipal panoramas by four separate reviewers with one shared brief. 96 had a good view, 42 a partial one and 20 were too hidden to judge. Counts are visual judgments from one reviewer per building.

| Piece | Buildings | Now drawn |
| --- | ---: | --- |
| Wall in more than one material | 47 | Yes, as flat zones |
| Posts carrying a balcony roof | 41 | Yes |
| Pillars on the parapet | 38 | Yes |
| Recessed entrance | 31 | [Yes](#recesses) |
| Contrasting brick or stone course | 30 | Yes |
| Canopy over a door | 30 | Yes |
| Brick pattern | 29 | Diamonds, squares and crosses only |
| Flat balcony roof | 28 | Yes |
| Stepped parapet | 25 | Yes |
| Storefront | 25 | Yes, without its real sign |
| Bellied railing | 22 | Yes |
| Projecting wall section | 20 | Yes, square or [angled](#roofs-and-yards) sides |
| Glass block | 13 | Yes |
| Curved brick window head | 13 | Yes |
| Pitched roof | 12 | [Yes](#roofs-and-yards) |
| Recessed balcony | 10 | [Yes](#recesses) |
| Deep eaves | 9 | Yes |
| Ribbon window | 7 | Yes |
| Curved parapet | 6 | Yes |

A missing storefront, balcony roof or projecting section changed the look of a building most often.

**Method.** [house_blocks.py](neighbourhood/house_blocks.py) holds the pieces. A second reading, [house_trim](neighbourhood/house_trim.md), looks at the same photos and lists which pieces a measured house uses. It cannot change the door, window and stair counts of the first reading. It ran on the 61 houses of De Lorimier, Casgrain and Papineau.

**What we learned.** The kit already had gables, awnings, canopies and quoins that the first reading never asked for. A piece only helps once the reader's instructions name it. On 14 random survey buildings the drawings with the new pieces looked closer to the photos than those without. That comparison was visual, by the author of the pieces, and has no held-out score.

## 2026-12-21 | What can the reviewed street teach us?

The [reviewed De Chateaubriand pilot](neighbourhood/avenue.md) at revision `47b12c1` covers 53 addresses. It combines municipal geometry and photos with address-specific interpretations, corrections and component choices. Its detail is useful for comparison. Its accuracy cannot predict performance on a new street.

- A fence proposal agreed 93.9% with a drawing that enclosed the wrong part of a garden. Check panel positions and clear routes against photographs. Keep historical overlap as a diagnostic.
- A garage floor used as the street datum made a pedestrian walkway climb a metre. Separate the driveway, threshold and sidewalk elevations. Four reviewed garage examples show the component can render this configuration. They do not establish that an algorithm can identify it.
- An upstairs door can serve a balcony reached from an interior staircase. Do not infer an exterior stair just from a threshold. Mark unobserved circulation as unknown.
- [The transfer study](neighbourhood/transfer.md) found a façade where strong edge agreement coexisted with six missed doors. Report semantic counts and spatial agreement separately.
- A neighbour can change an apparently untouched view. Save the camera, source, drawing and rendered evidence for each evaluation. Re-check affected neighbours.

Next test the automatic pipeline on the same 53 addresses without feeding it any of these reviewed plans or their correction files. Then freeze it and run a separate street.

<a id="automatic-reconstruction"></a>
## 2026-12-21 | Can the automatic method transfer to another street?

**Decision.** Keep the reviewed viewer live. We can generate models at scale, but we cannot yet trust their entrances or openings. The largest measured loss on the second street occurred before any window detection.

**Design.** We built from [district geometry and municipal panoramas](neighbourhood/blind_inputs.md). The automatic path used no Frontage, previous plans, hand-selected views or per-address corrections. The [architect](neighbourhood/blind_architect.py) aligns image edges and proposes three layouts. The [reviewer](neighbourhood/blind_review.py) renders each in Three.js and compares edges across working cameras. Both steps use deterministic computer vision. AI agents inspected reserved photos independently for the Casgrain audit. Their descriptions never entered the generated models.

The [registration and scoring notes](neighbourhood/blind_benchmark.md) document the street selection and the role and position checks. We froze revision `fee3908` before projecting Casgrain. The source and development checksum list in `runs/blind/freeze.sha256` had SHA-256 `ecab39d45dd7541658861674f5b9d34a472fd309d9fab70f49d43c456cc1c2be`. All 21 entries verified after evaluation. Subsequent formatting of the reviewer is outside that snapshot.

| Sample | Working crops / cameras | Reserved crops / cameras | Draft edge score | Selected | Reviewed viewer |
| --- | ---: | ---: | ---: | ---: | ---: |
| De Chateaubriand, 53 | 268 / 36 | 53 / 15 | 0.406 | 0.412 | 0.454 |
| Casgrain, 24 | 131 / 42 | 24 / 15 | 0.219 | 0.222 | No reference |

Each row covers mapped addresses in the 7300–7499 range. One camera can show several façades. No reserved camera was used anywhere in that street's fit. On Casgrain 23 of 24 reserved views shared a date with a working view. The comparison uses mean edge similarity in a fixed central region of a 480 × 520 crop. It can reward trees, extra windows and neighbouring geometry. Compare methods within each row. These numbers cannot establish architectural accuracy.

### What failed on De Chateaubriand

- The first pass missed a floor at 7477–7479. Seven roof records supply heights for 53 civic ranges. Searching up to 3.6 m above the mapped height recovered the upper level here. The garage remained missing.
- Maximizing edge overlap alone changed 30 layouts and added 52 windows overall. Spatial window matches with the reviewed drawings fell from 48 to 47. Requiring stable photographic support for the proposed edges reduced changes to 10 and net additions to 15. All 10 gained edge score in the reserved camera. The spatial match count still fell from 48 to 47.
- The reviewed model beat the selected one on edge score at 40 of 53 addresses. The selected drawings matched 14 of 160 doors and 47 of 318 windows by role and normalized position. They proposed 45 upper balconies against 84 reviewed, no upper flights against 33 and no garages against eight. The generator has no garage proposal and the two-camera tread check accepted no flights. The reviewed drawings can also be wrong.
- At 7469–7471 the draft identifies multiple ground doors, but only models access to one. A single entrance assembly cannot express every visible access arrangement. An upper balcony door alone gives no evidence of exterior stairs.

### What the unseen block revealed

On Casgrain the selector changed five drawings. Three reserved views gained edge score and two lost it. Six of the 24 primary drawings had no openings. Three agents independently assessed eight reserved photos each without seeing the predictions. Ten photos were unscorable across all five roles. Darkness, extreme tilt, vegetation and crops cutting through a building made many counts uncertain. The [audit](neighbourhood/blind_audit.py) keeps those entries unknown. The selected model matched door counts on 1 of 4 scorable views, window counts on 0 of 4 and upper balcony counts on 4 of 13. It missed all three visible upper flights. No garage was visible in the ten scorable garage views. These small samples and ambiguous boundaries rule out a citywide accuracy estimate.

### Follow-up after inspecting Casgrain

The longest-wall rule discarded 3.30 of 414.56 m on De Chateaubriand (1 of 53 addresses had multiple segments). On Casgrain it discarded 61.45 of 160.82 m (19 of 24 addresses). These are summed segment lengths, including recesses. They differ from frontage width along a street.

The [multi-wall experiment](neighbourhood/blind_planes.py) at `3d0e2fa` reprojected the same cameras at each additional wall depth and ran the same inference and selection. It included 54 segments on De Chateaubriand and 45 on Casgrain. Eight of 21 added Casgrain segments still had no openings. One original Casgrain proposal selection changed when its neighbours appeared in the render. Recovering the walls does not prove their alignment or detail. At 7385–7389 the two mapped planes are roughly 1.7 m apart in setback. Independent fitting leaves one blank and misses the stair.

**Next experiment.** Estimate a common floor layout across the connected wall planes and check camera visibility before accepting an edge vote. Compare missing and invented features separately. Both streets now count as development evidence. Register a new street before testing transfer again. [Replay and file locations](neighbourhood/blind_benchmark.md#private-results).

<a id="house-reader"></a>
## 2026-12-21 | Do larger photos, whole houses and measured boxes help?

**Decision.** Replace the thumbnail reading with the [house reader](neighbourhood/house_reader.md). It measures one building at a time from a front view, a view from each side and, when enough photos align, a composite. Every opening is a pixel box, so sizes come from the photo and not from the kit.

**Most photos had never been downloaded.** De Chateaubriand used 51 of the 280 useful city panoramas, Casgrain 62 of 99. Fetch every frontal ID in the coverage plan before judging a street. On Casgrain the extra angles see around trunks and lamp posts.

**Method.** [Views](neighbourhood/house_views.py) straighten up to 24 panoramas on the main wall, align them and shift them to the median camera. The [drawing step](neighbourhood/house_drawing.py) corrects the lot offset, grows a wall into unmapped gaps, moves marks onto set-back walls and triangulates balcony depth from the sideways shift between views (189 of 254 platforms). A ground-floor balcony door never gets steps. The [review step](neighbourhood/house_review.py) lists errors and the reader corrects them, twice at most.

| Exact counts per building | Previous AI | House reader |
| --- | ---: | ---: |
| De Chateaubriand doors | 31/53 | 43/53 |
| De Chateaubriand windows | 35/53 | 42/53 |
| De Chateaubriand balconies | 44/53 | 48/53 |
| Papineau doors | 9/11 | 11/11 |
| Papineau windows | 5/11 | 11/11 |
| Papineau upper balconies | 13/13 | 13/13 |
| De Lorimier doors (unseen) | not run | 13/15 |
| De Lorimier windows (unseen) | not run | 12/13 |
| De Lorimier upper balconies (unseen) | not run | 21/21 |

Windows exclude small foundation windows on both sides. Papineau was used to develop the method. De Lorimier 7400-7499 was projected only after revision `1872ebb`. Its counts were made by eye from the reserved photos before opening the readings, by the same assistant that built the method. Eight or more fronts were left unscored per role where a boundary or a tree made the count uncertain.

**What did not matter much.** On 18 De Chateaubriand houses, worked examples changed one window count (15 against 14 exact). Removing the composite cost two balcony counts and nothing else. The correction rounds changed one or two totals. The reviewer's main value was exposing faults in the drawing code: missing stone storeys, wrong roof edges, steps in front of the wrong door.

**Limits.** Where a wall steps back, an opening can land on the wrong section (7419-7425 De Lorimier draws half a patio door on the stair tower). The older Casgrain counts come from one obstructed photo of one wall and miss stairs that other angles show (7363-7367, 7379-7383), so they cannot score whole houses. Some De Chateaubriand differences are faults in the reviewed drawings (7447-7451 has two upper doors and one below). Garages below the yard are drawn squat. Signs, awnings, canopies, porches and end piers are not drawn. Buildings hidden by summer trees in every photo remain guesses.

**Replay.** Photos, readings, worked examples and counts are private under `runs/reader`. Run `house_views`, `house_reader`, then `house_review` with the [benchmark environment](neighbourhood/blind_benchmark.md#private-results). `house_score` prints the table.

<a id="architect-transfer"></a>
## 2026-12-21 | Does a first AI reading transfer?

**Decision.** Use the AI reading to propose the building layout. Keep a separate measurement of geometry and a count of missed parts. The earlier automatic method aligned more image edges on all three streets. Masked reviewers generally preferred the AI drawings. The public viewer still uses the reviewed baseline.

**What the AI did.** ChatGPT inspected 606 working crops across 113 wall sections, including small thumbnails and larger shadow-lifted previews. It recorded a single [structured reading](neighbourhood/vision_reading.md) per anonymous section in this session. The code turns these into openings, landings, roofs and stair routes. No post-render edits, address exceptions, reviewed drawings as inputs or Frontage footage. The same assistant had seen previous development examples, including some reserved photographs in earlier work. Only Papineau tests a new street. A future run still requires a vision pass. Replaying saved readings tests the compiler.

**Four projects.** [Camera ranking](neighbourhood/vision_cameras.py) retains every assigned working view. [Pose correction](neighbourhood/vision_cameras_pose.py) reprojected 22 working crops from three Casgrain cameras using consistent neighbouring orientations. One lacked support. Reserved photos stayed unchanged. A truck still outranked some unobstructed views. [Connected geometry](neighbourhood/vision_geometry.py) fits nearby roof and opening lines and builds masonry returns at measured setbacks. [Architectural drawing](neighbourhood/vision_study.py) and [automatic height fitting](neighbourhood/vision_fit.py) preserve the proposed counts. The foundation facing leaves low thresholds clear. [Independent registration](neighbourhood/vision_holdout.py) and [masked review](neighbourhood/vision_results.py) separate working and evaluation evidence.

The code and reading protocol were frozen at `77fcbfe` before projecting avenue Papineau, 8100–8199. All 28 items in the local freeze list verified after testing. Of 82 municipal panoramas obtained for this band, 61 supplied 84 working crops, 14 were reserved and seven went unused. None of their IDs overlapped the prior 433 cached IDs. These are single-plane façades, often similar apartment blocks, all photographed on the same date. The test favours good coverage. It tells us little about complex setbacks or seasonal changes.

| Address ranges | Working crops | AI preferred | Prior automatic preferred | Mixed | Unclear | Mean edge score, prior → AI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| De Chateaubriand, 53 | 273 | 50 | 0 | 2 | 1 | 0.412 → 0.397 |
| Casgrain, 24 | 249 | 15 | 0 | 3 | 6 | 0.224 → 0.193 |
| Papineau, 14 | 84 | 14 | 0 | 0 | 0 | 0.496 → 0.417 |

Three AI reviewers split the 91 pairs. Each saw a reserved photo and two renderings with randomized left/right placement. Each pair received one vote. Reviewers could infer the method from style, and they share model biases. Preferences do not measure correctness. The comparator is the previous automatic method with all mapped wall segments. The reviewed public model is separate.

**Feature counts.** On De Chateaubriand, exact count agreement with reviewed drawings rose from 8 to 31 frontages for doors, 7 to 20 for window groups and 24 to 44 for upper balconies. Same-role spatial matches rose from 14 to 56 of 160 doors and 47 to 107 of 318 windows. On Casgrain the earlier independent photo counts support 3/4 doors, 3/4 windows and 11/13 upper balconies, versus 1/4, 0/4 and 4/13. Visibility and wall boundaries limit those counts. Six Casgrain wall sections remained without detected openings.

On Papineau another agent counted visible features in reserved photos without seeing either prediction. Each fraction counts frontages with the exact number of that feature. Uncertain counts were excluded by feature.

| Papineau | Previous automatic | AI | Unscorable |
| --- | ---: | ---: | ---: |
| Doors | 1/11 | 9/11 | 3 |
| Window groups | 0/11 | 5/11 | 3 |
| Upper balconies | 6/13 | 13/13 | 1 |
| Garages | 5/8 | 6/8 | 6 |
| Upper exterior flights | 12/14 | 14/14 | 0 |

There were no observed positive upper flights on Papineau. On Casgrain the AI recovered three visible flights but added two unsupported ones. Upper flight scores omit short ground stairs.

**Failure classes to test next.** At three Papineau blocks the AI interpreted six balcony door/window pairs per block as doors alone. That accounts for 18 of 20 missing window groups. Other blocks have real sliding doors with similar silhouettes. Use larger landing crops and test both interpretations. Ground-floor balcony doors also produced false paths to the street. Classify pedestrian entrances, doors to private platforms and below-grade garages before routing steps. Preserve uncertainty when a car shelter hides the driveway. Some nominal walls cut through windows. The commercial sample lacks signs, storefront proportions and roof profiles. Reserve another street for the next independent test.

**Evidence on the mini.** Private `runs/vision/{a,c,u}` hold the De Chateaubriand, Casgrain and Papineau sheets, observations, seals, fitted plans and render receipts. `runs/vision/summary.json` holds the metrics. The gallery is in `~/Downloads/Montreal3D-Architect.html`. Under the [mini environment](neighbourhood/blind_benchmark.md#private-results), regenerate with `"$python" -m neighbourhood.vision_results ~/Downloads/Montreal3D-Architect.html`. The archived readings and votes are private inputs. Keep this material out of public assets.

## Roofs, rears and plain blocks

**Question.** Can every roof carry its own colour and equipment, and every unphotographed wall believable openings, without delaying the first picture?

**Inputs.** The 2018 provincial orthophoto at 20 cm, city lots, buildings and laser survey. [roofs.py](neighbourhood/roofs.py) writes `roofs.bin`: colour, material, stains and detected objects for each home's share of a roof, and the rooms on top. Shadows and leaves are left out of the colour, and the haze is subtracted in linear light.

**Outcome.** 10,317 roof shares were read and 769 were not; those take the usual colours. Raising all plain walls and roofs at load takes about 1 s in place of 13.6 s on the same busy machine. [blocks.ts](street/app/villeray/blocks.ts) then adds parapets, windows, galleries and equipment for 300 m blocks around the view, a few milliseconds at a time.

**Limitations.** Rear and side openings are inferred from use, size and age; no photograph confirms them. Roof objects were compared with the orthophoto by eye only, without a counted sample. Small vents are near the limit of a 20 cm pixel.

**Next test.** Count detected hoods, skylights and hatches against a hand-marked sample of roofs outside the area used for tuning.

## Rooftop rooms and back lanes

**Question.** Which raised patches of the height survey are rooms on a roof, and can a back lane look lived in from open data alone?

**Inputs.** The 1 m height survey of 2015, the 20 cm orthophoto of 2018, lots, buildings and lane surfaces. No 20 cm height survey is stored in the project. [roof_rooms.py](neighbourhood/roof_rooms.py) judges rooms, [lanes.py](neighbourhood/lanes.py) places fences and yard things, and [lanes.ts](street/app/villeray/lanes.ts) draws them.

**Outcome.** Comparing heights with the median of a whole row had turned taller homes into boxes: 548 rooms stood on 368 buildings. A room now needs a lower roof on three sides, a believable height, edges in the photograph and space behind the front. 41 remain and 507 are gone: 312 were levels of the building, 105 had no lower roof around them, 54 had no edges in the photograph, 30 were taller homes, and the rest had a wrong height or no space. These are counts of the last run, over 551 candidates. Three surveyed roofs that failed and one with real stair heads are kept in [roof_rooms_examples.json](neighbourhood/roof_rooms_examples.json). Fences follow 7,423 lots beside the lanes.

Rooftop equipment is placed by its whole turned footprint, 0.5 m inside its own roof level and 1.6 m from buildings with their own model; [rooftops.test.mjs](street/rooftops.test.mjs) checks about 50,000 things on every roof, and both ends of every rear stair. Roofs above 900 m² carry invented seams, drains, pools and rows of units where the photograph records nothing. Another 6,244 service wires join the lane poles to houses that had none.

**Limitations.** Kept and rejected rooms were compared with the photograph by eye on two contact sheets, without a hand-marked sample, so missed rooms are not counted. The survey and the photograph are three years apart. The kind of each fence, its gate and the things in a yard are drawn at random from the lot; none is a record of that yard.

**Next test.** Mark rooms by hand on 100 large roofs outside the views used here, and count misses as well as false rooms. Compare the shares of fence kinds with lanes seen in open street photographs.

## Loading, memory and steadiness on a phone

**Question.** Why did the page take ten seconds to open, stutter while moving and reload by itself on a phone, and can that be cured without drawing less?

**Inputs.** The viewer at phone size (390 × 844, density 2) in Chrome with Metal on the mini, and the same page in the iOS simulator for memory. A frame log, a CPU profile and a log of every shader program linked, taken over the same drags and zooms before and after.

**Causes.** The page reloaded itself each time iOS took the graphics memory back. Two shader programs were thrown away and built again every 32 m of movement, because their materials were made anew. Shadows were drawn for plates and outlines that cast none. Sidewalks and landmarks were built on the page's own thread, and every matrix of the world was worked out for each frame.

**Outcome.** The page now opens on a picture of the first view within about 0.1 s, and the live view replaces it after about 2.2 s where it took 6.2 s. Homes, fronts, trees and landmarks are built in [workers](street/app/villeray/tasks.ts), which leave after a few idle seconds. A lost graphics chip is recovered in place from a [kept view](street/app/villeray/keepsake.ts). Directions, tints and small offsets are stored in [half the bytes or fewer](street/app/villeray/snug.ts), and a tap is answered from [outlines and heights](street/app/villeray/touch.ts) with no copy of the triangles. The worst frame of a drag fell from about 155 ms to about 45 ms, and dragging links no program. The page settles near 480 MB in the simulator where it held 812 MB. Paired pictures of nine views differ by less than half a level of 255 on average.

**Limitations.** These are readings of a Mac and a simulator; no real iPhone was measured. The peak while loading is still about 950 MB, and graphics memory about 520 MB.

**Next test.** Log frame times and lost graphics from a real iPhone, then lower the peak while loading.

## Loading on a slow connection

**Question.** What keeps the first live view waiting once homes and blocks are built outside the page's thread?

**Inputs.** The build that preceded this one and this build, both served compressed as in production, at phone size with the processor slowed four times and connections of 8 to 30 Mbit/s. Paired pictures of seven views on the same homes, and the iOS simulator for memory.

**Causes.** The map files repeated every key of every record. All six had to arrive before the first was read. Shader programs were linked at the moment a part first showed, which held up the page, and roads and fences were laid in one go.

**Outcome.** A build stores its map files by [columns](street/app/villeray/columns.ts), with nothing rounded: 3.3 MB for the first view where it was 6.5. Each file is read as it arrives, programs link in the background before a part is shown, and long work on the page [pauses for a breath](street/app/villeray/breath.ts). At 30 Mbit/s the first live view came after 5.9 s instead of 8.8, and the whole city after 7.1 s instead of 11.2. The memory peak in the simulator fell from 942 to 852 MB. The paired pictures of one season differ by 0.15 levels of 255 or less; in autumn 0.53.

**Limitations.** Dragging is no smoother than before: a twentieth of the frames took over 50 ms on a mini that was busy with other work. The simulator lacks depth comparison, so its shade says nothing about a phone. No real iPhone was measured. The figures by connection were taken shortly before the last changes to the linking of programs.

**Next test.** Shorten the outlines of the fronts (about 650 ms of the worker's opening) and the drawing of a frame while dragging.

## Graphics memory that never came back

**Question.** Why does the page still reload by itself on a phone, when it holds under 400 MB of shapes?

**Inputs.** A tour of the drawn homes at phone size in Chrome with Metal. The page's own count of its buffers, the footprint of the browser's graphics process, and that process's memory listed by the size of each block. Kinds of drawing were switched off one at a time over ten stops that always showed the growth.

**Cause.** Several shaders (walls, windows, cars, shop fronts, back lanes) hand `flat` values from the corners of a triangle to its pixels. WebGL takes them from the last corner, Apple's chips from the first. The browser therefore wrote the triangle list of each such drawing anew in every frame, in blocks as large as the largest shape drawn so far. After 120 homes it held about a thousand blocks of 1.4 MB.

**Outcome.** The page now tells the browser that the first corner will do ([WEBGL_provoking_vertex](street/app/villeray/scene.ts)), since all three carry the same value. The graphics process stays near 1.3 GB over 240 homes, where it passed 3.5 GB after 180. Paired pictures of eight views are the same but for moving water and leaves. What stands on the street is also [built a few milliseconds per frame](street/app/villeray/chores.ts), which shortened the worst stops of the tour from about 600 to 440 ms. The sidewalks near the viewer are laid the same way, shadows wait until all that is new stands, and flat see-through sheets are drawn once instead of twice. With the processor slowed three times, a twentieth of the frames of a long drag took over 44 ms, where it was 55.

**Limitations.** Measured in Chrome on a Mac. Safari on a phone uses the same translation layer, yet no real iPhone was measured. A new `flat` value must be equal at all corners of its triangles.

**Next test.** The same tour on a real iPhone, and why the page's own process grows from 1.3 to 2.1 GB over it.

## Second readings of 500 older homes

**Question.** Do the older homes hold up against their photos, and does a second reading cure those that do not?

**Inputs.** 500 released homes, each corrected from its own photo, drawn again and judged twice beside the first reading, with the order swapped between the two verdicts. 73 were corrected from an older photo than the released one at first, and were done again.

**Outcome.** Both verdicts were sound for 320: 271 second readings and 49 first readings that stayed. The other 180 were taken down and show the plain fronts of their type. 2,788 homes remain drawn.

**Limitations.** The judge is a model. A sample of its verdicts was checked by eye. The usual faults were a stair on the wrong side, a missing mansard and invented balcony posts.

**Next test.** Read the 180 once more with the judge's remark in hand, and release those that pass both verdicts.

## What a drawing could not hold

**Question.** Can the homes taken down after two verdicts be drawn soundly when the reader sees the judge's remarks?

**Inputs.** 298 homes held back so far: the 180 above and 118 from earlier rounds. Each was read again from its own photo with the remarks about its last drawing in hand, drawn, photographed and judged twice beside that drawing.

**Causes.** Often the reading was right and the drawing had no place for it.

- **Lower wings.** A home had one roof height, so a low garage or side wing rose to the main roof. A wing now has a [wall of its own](neighbourhood/house_drawing.py), its own height and its own band.
- **Two stairs.** Only the first stair was kept. A second one that starts level with it is now drawn, and two that meet at a landing share the last run.
- **Stairs on the wrong side.** The builder ignored which end of the balcony a stair leaves. A curved or turning stair now [leaves that end and comes back](neighbourhood/house_climb.py) in front of the balcony. A straight one along the wall does not: tried on two homes, it was worse on both.
- **Stairs through a neighbour.** The room beside a front now ends at the building next door. Fifteen stairs that ran up to 2 m into its wall moved.
- **Basement doors.** A door below the yard was cut off by the lawn. It now opens on a sunken landing with walls and steps.

**Outcome.** 288 of the 298 could be drawn, and 124 passed both verdicts. Two of these were already published in a hand-reviewed drawing that was closer, and keep it. The other homes keep the drawing or the plain front they had. 34 published homes whose drawing moved were judged the same way: 21 were better, 13 were not, mostly where a stair gave up its curve to stay out of a wall.

**Limitations.** The judge is a model, and the sheets were checked by eye. Two published homes on De Chateaubriand lost windows in this build for a reason that was not found, and are held back. What remains wrong is mostly curved stairs drawn straight, side balconies, stepped gables and wide blank walls behind trees.

**Next test.** Stairs that keep their curve in the room they have, then the homes where only the stair was refused.

## Forecourts and first programs

**Question.** What still holds up the first live view and a long drag?

**Inputs.** The viewer at phone size in Chrome on the mini, with the processor slowed three or four times, and paired pictures of eight views before and after.

**Outcome.** The paving before the homes was laid in one go for each yard. It is now kept per yard and laid a few milliseconds per frame. Water, cycle routes and what answers a tap are made while the workers start, and the first programs link earlier. A twentieth of the frames of a long drag took over 28 ms, where it was 44, and the worst about 52. The first live view came after about 5.4 s on a slow connection and processor, where it took 6.1. Page memory stays level along a long drag. The pictures are the same but for moving water.

**Limitations.** No real iPhone was measured. What remains of the opening is mostly the outlines of the homes (about 600 ms) and the plain blocks (about 475 ms), both in workers.

**Next test.** The same drag on a real iPhone.

<a id="driving-feel"></a>

## How driving feels, and a controller (25 December 2026)

**Question.** What makes driving in a large commercial game feel heavy and precise, and how much of it does a flat car in the browser need?

**Inputs.** Footage of GTA 6 and GTA 5 as players published it, looked at three frames a second. Nothing of it is in the project. The Gamepad specification, MDN's compatibility data, and the controller code of WebKit, Chromium and Firefox.

**What the footage shows.** The eye is low, about two metres up and seven behind the middle of the car, and looks almost level: the horizon stands a little above the middle of the picture and the roof just under it. The car fills about a quarter of the width. In a bend the car swings to the outside of the picture and shows its flank, while the camera looks inward. In a slide the camera follows where the car goes, not its nose, so the car is seen from the side. Smoke is thin, in rags, and starts at the wheels. Only the edges of the picture smear. Brake lights are the brightest thing on the road.

**Method.** [The car](street/app/villeray/driving/car.ts) has two axles whose tyres hold best at about eight degrees and share their grip between pushing and turning, five gears, and weight that moves to the nose or the tail. Below about 15 km/h the wheels simply go where they point, since the slip of a wheel that hardly rolls means nothing. Letting go of the wheel steers into a slide, and holding it with the throttle open keeps the slide going. [Springs](street/app/villeray/driving/suspension.ts) carry the body, and the wheels stay on the ground while it leans. The [camera](street/app/villeray/driving/follower.ts) hangs on springs too. [Smoke, snow and tyre marks](street/app/villeray/driving/whirl.ts) are two draw calls whose movement the graphics chip works out. The [controller](street/app/villeray/driving/pad.ts) is asked once a frame.

**Found on the way.** The body used to lean into its bends. A camera that follows the nose makes a handbrake turn sickening, one that follows the way of the car does not. Smearing the picture when the camera turns is unpleasant as well, so only its travel smears.

**Controllers.** Chrome and Safari give a DualSense the standard layout, and so does current Firefox. Older versions of Firefox list its buttons and axes as its cable tells them, which `pad.ts` reads too. According to the compatibility data, Safari on an iPhone has no vibration. A controller's button is no gesture for the browser: whoever starts with one hears nothing before a tap or a key, and the page says so.

**Cost.** Over the same 25 seconds on Jarry, the live site and this one take 14.9 to 15.6 and 10.9 to 12.5 ms a frame on a desktop. On a phone made four times slower they take 21.4 to 26.8 and 21.3 to 34.4 ms (medians). One of the three phone runs of this one also stalled for up to 2.6 seconds, while the machine was swapping; the other two did not. The machine was busy throughout, so this shows no large cost, and cannot rule out a small one on a phone.

**Limitations.** No real controller was connected. Everything about it was tested with a made-up one, in Chrome alone. No real iPhone was used.

**Next test.** A DualSense by Bluetooth in Chrome and Safari on the Mac, and in Safari on an iPhone.

## A camera that lets the car turn first (25 December 2026)

**Question.** The camera followed every turn of the wheel, and the right stick threw it around. What does the camera of GTA do instead?

**Inputs.** [Names of the settings](https://alexguirre.github.io/rage-parser-dumps/dumps/gta5/b2802.html) that modders read from GTA V, which come without values. The [camera](https://allthings.how/gta-6-driving-settings-explained/) and [controller](https://playday.one/2026/11/18/all-in-game-options-in-gta-6/) menus of GTA 6. Footage by players, in which far-off points tell how fast the camera turns. Two repositories that looked like leaked source code were left unopened.

**What they do.** GTA V pulls the camera round between a lowest and a highest speed of the car, with a spring. A stick has a power curve, a gathering speed and a top speed. In a right-angle bend filmed from GTA V the car points an estimated 20 to 30 degrees into the bend while the camera turns at up to 43 degrees a second, and it settles in about 0.6 seconds without passing the car. Looking around beside a standing car, it turned at a steady 105 degrees a second in GTA V, and at 107 to 144 in GTA 6, and stayed there. GTA 6 lets the driver set the speed of the return and a delay, which is 0 unless changed.

**Method.** [The camera](street/app/villeray/driving/follower.ts) keeps one direction of its own. While the car drives, it turns by twice the angle still missing each second, at most 100 degrees. The stick, the mouse and a finger turn that same direction, after which the pull rests for 1.3 seconds of driving and comes back over 0.9.

**Outcome.** In a right angle at 25 km/h the camera is 22 degrees behind instead of 6, and never passes the car. Weaving 10 degrees left and right once a second moves it 0.9 degrees instead of 5.7. The stick used to reach 1,113 degrees a second, since it set a place and not a speed. It now turns at 120 all the way, about 31 half way, and 72 or 192 when set to slow or fast.

**Limitations.** The angles of the car in the footage are read by eye. What GTA V does in reverse, its limits up and down, its slack in the stick and its delay were not found. Here the camera turns round after 0.7 seconds above 9 km/h backwards. No real controller was connected.

**Next test.** Xavier drives with the DualSense and says which look speed feels right.

<a id="driving"></a>

## Driving a parked car

**Question.** Can the map be played like a driving game in the browser, without an engine and without slowing it for those who only look?

**Inputs.** The 19,332 parked cars, the outlines of buildings, streets and sidewalks, and the places of trees, poles, signs and bins that the viewer already had. The drawings of the homes gave the stairs, porches and low fences.

**Method.** [The car](street/app/villeray/driving/car.ts) is flat: speed ahead, sideways slip and spin, with tyres that hold only so much. It touches things as [four circles against lines and posts](street/app/villeray/driving/obstacles.ts), 120 times a second. A parked car that is hit slides with locked wheels, and [light things](street/app/villeray/driving/loose.ts) tumble away. The shadow maps stay as they are, and the [shadow of the driven car](street/app/villeray/driving/shade.ts) is worked out for each point of the ground.

**Outcome.** 370 m at up to 59 km/h in Chrome on the mini: no frame over 50 ms on the desktop view, two on the phone view with the processor slowed four times, the longest 62 ms. Memory did not grow. Setting off costs one pause of about 0.1 s.

A by-product: three.js writes a separate program for a shape without normals. Meshes that wait for their shape asked for that one first, and two of winter's were invalid. They now [start with an empty normal](street/app/villeray/empty.ts).

**Limitations.** No real iPhone was measured. Hedges, trees in back yards and bicycle racks let the car through. A thin tree stops a car as firmly as a thick one, and nothing shows damage. Without traffic or people the streets are quiet.

**Next test.** Drive on a real iPhone.

<a id="street-life"></a>

## Traffic, cyclists and people

*25 December 2026*

**Question.** Can the streets fill with life while someone drives, on a phone too, without a collision that nobody meant?

**Inputs.** The street axes with their widths, lanes and one-way directions, 435 traffic lights and 368 stop signs that the viewer already had. Sixteen people of Microsoft Rocketbox (MIT) with their walking, standing and running motions.

**Method.** [Lanes](street/app/villeray/bustle/streets.ts) come from the axes and are joined by smooth bends. [Every mover](street/app/villeray/bustle/traffic.ts) looks along its own path for anything in the way and holds the bend it takes, so that crossing paths never fill together. [People](street/app/villeray/bustle/walkers.ts) follow a line along the sidewalk that avoids posts, cross with the light and jump aside. Everyone comes and goes where nobody looks. The 593 cars that stood in the lanes are the traffic. [People](street/app/villeray/bustle/crowd.ts) are three draws, one per level, moved by their bones in the vertex shader, and their shadows are thirteen bars worked out for each point of the ground.

**Outcome.** In minutes of simulated traffic with 44 cars, 10 bicycles and 40 walkers nobody touched, ran a red light or passed a stop sign without halting. A moment of all this takes about 0.2 ms on the mini. The people add 1.4 MB, plus 0.3 MB of pictures on phones and 0.9 MB on desktops, fetched at the first drive. Traffic drives around a car left in its lane once the road beside it is free.

**What failed first.** A car and a bicycle turning right side by side blocked each other for minutes, and left turns waited through several lights. One of the two now waits, and left turns go when the others stop.

**Limitations.** Cyclists do not put a foot down at a light. There are no children, dogs or strollers. No real iPhone was measured.
**Next test.** Drive on a real iPhone, then decide about traffic.

<a id="street-sounds"></a>

## 2026-12-25 | Can recordings that anyone may use make driving sound like a good game?

**Question.** The first engine was three oscillators and sounded like a toy. Can free recordings replace it, small enough for a phone?

**Inputs.** 31 recordings from Freesound, each marked CC0 on its own page (listed in `licenses.txt`). None gives an engine at steady speeds under load, but several have its speed rise and fall.

**Method.** [The scripts](street/sounds/README.md) follow the firing of the cylinders through a recording, play it back at the pace that keeps the engine even, and join whole turns into loops of 1.2 to 2.4 seconds. The small car mixes contact microphones on a Mini with the exhaust of a Mazda; the van is a Mercedes diesel. [Seven recordings with the throttle open or at idle and three with it closed](street/app/villeray/driving/engineLoops.ts) blend by engine speed and load for the small car, fewer for the van. They begin with the same stroke, so the lines of a spectrogram run through every change of recording. Everything else hangs on [one mixer](street/app/villeray/driving/sound.ts): tyres by surface and slip, wind, knocks, horns, and up to six (three on phones) passing cars with place, distance and Doppler. A mark at the start of the sheet corrects for decoders that move the sound.

**Outcome.** 82 seconds of sound in 470 kB of Opus or 589 kB of AAC, loaded after someone presses Drive. A scripted drive played by the same code against an offline clock measures -16.6 LUFS with a true peak of -4.5 dBFS; full throttle is about 9 LU louder than idle. Its spectrum lies between recordings of real cars.

**What failed.** A loop cut from a rising engine swells once per round, although its pitch is even: each band of the spectrum needs its own steady level. A van under load at low speed was not found; those two loops are the pushed engine with a brighter tone. Distant voices and most recordings of audible signals had too much noise to use, so the crossing signal is two plain notes, as from its loudspeaker. Which crossings have one in Villeray is not known.

**Limitations.** Judged by measurements and spectrograms, not by ear. No real iPhone was tried.

**Next test.** Listen on an iPhone and with headphones, then set the balance between engine, tyres and street.

<a id="opening-at-the-wheel"></a>

## 2026-12-25 | How fast can a visit start on the street instead of above the district?

**Question.** A visit opened on a map of the whole district, which needed every home, tree and landmark before the first picture. What does a view from behind a car need, and how much sooner can it stand there?

**Method.** The build divides the homes by what they are needed for: a sketch of all of them, their shells by blocks of 300 m, their details by squares of 160 m, and a written list of who borrows whose drawing. Two workers then make the blocks and the fronts side by side, the nearest first. The page draws nothing until the street around the car stands, then fetches lanes, parks, landmarks, people and the fine maps of the ground.

**What failed first.** Moving the work to a worker without ordering it made the opening slower: far blocks were made before the near ones. A block that was ready waited for three others to appear with it. The film counts still pictures, and a street with traffic never holds still, so the cover never lifted.

**Limitations.** Workers cannot be slowed in the measuring browser, so a real phone needs longer for the homes than the figures say. No real iPhone was measured.

**Next test.** Split the car models by level, the forecourts by square and the borrowed homes by block, which together are 1.7 MB of what the first picture still waits for.

<a id="real-cars"></a>

## 2026-12-25 | Can parked cars and traffic pass for real ones, on a phone too?

**Question.** The first cars were soft shapes from the early 2000s with lamps painted on. Can free models of real cars take their place without a heavier page?

**Inputs.** Eleven models from Sketchfab (CC BY 4.0) and BlenderKit (Royalty Free), between 35,000 and 3.5 million triangles each, listed in `licenses.txt`. Badges and names are off, and only the back has a plate.

**Method.** [Blender](neighbourhood/car_shapes.py) names what each part is made of. [The bake](neighbourhood/car_models.mjs) finds the plane between the two sides, keeps one half, one wheel and what differs, drops what nobody sees and makes five levels. From 26 m on (15 m on phones) the body is [one closed skin](neighbourhood/car_skin.mjs), carved out of a block by depth pictures from 90 sides and moved onto the real surface. Paint has a clear coat and flakes, glass shows the seats, and [the street in the reflections](street/app/villeray/reflections.ts) has houses, trees and parked cars. The driven car always has the finest level.

**Outcome.** About 37,000 triangles for the finest level, 20,000 on phones. The file for phones is 1.32 MB, where the old one and its picture were 1.14 MB. At the middle level, the painted area whose faces disagree with their normals fell from 35 to 90 % to 6 % at most (the van, a plain model, had 1 %).

**What failed.** Fewer triangles straight from the source made camouflage: walls of door gaps and the inner sides of panels came through the paint, and the coarse mode of the simplifier shredded what was left. A body 6 mm off the middle of its tyres counted as uneven and got a tenth of its triangles. An older sedan never came clean at its bumpers and was left out. A test now measures both faults at every level.

**Limitations.** No old, rusty or damaged cars, and few makes. Doors do not open. Glass is opaque from 15 m on phones. No real iPhone was measured.

**Next test.** Drive on a real iPhone, and count which kinds of cars stand on a few streets in the photos to set the mix.

<a id="parked-the-right-way"></a>

## 2026-12-25 | Do parked cars face the way traffic runs beside them?

**Question.** Whole rows of cars stood against the traffic of their street. Is the direction of the street wrong, the side, the car, or the place?

**Inputs.** The 14,599 cars parked along streets in `streetlife.bin`, OpenStreetMap, the Géobase of the city (`SENS_CIR`) and 28,287 Mapillary images. The bake from freshly fetched sources gave the shipped file again, record for record.

**Outcome.** 171 cars faced against their lane, all on streets drawn as two carriageways: Esplanade 72, Jarry 69, Papineau 19, Jean-Talon 7, Saint-Laurent 4. The kerb of a side was measured straight across the other carriageway, so each half parked a second row at the far kerb, in its own direction, and that row often won the place. [`Street.part`](neighbourhood/street_life.py) now finds the axis that lies between, and nobody parks beyond it. None face against their lane now. The same mistake sent traffic onto the median of Christophe-Colomb and the wrong half of Villeray, and laid one cycle track twice. A test holds every shipped car against the lanes that traffic drives, and another checks that every model has its red lamps behind.

**The directions themselves.** OpenStreetMap and the Géobase agree at 3,605 of 3,667 matched places. Most others are streets with two carriageways that the Géobase draws as one line. Of 356 passes of a camera at more than 18 km/h along one-way streets, 337 went with the arrow; the three photos opened from the other 19 show a cyclist. On Louis-Hébert, where the two sources are opposed, a photo of 2020 shows both rows facing as OpenStreetMap says.

**Limitations.** No photo settles one block of Henri-Julien near (667, 981), where the sources are opposed, nor two blocks of De Liège Est and one each of De Castelnau Est and Saint-Urbain that only the Géobase calls one-way. They follow OpenStreetMap, as traffic does. Christophe-Colomb has two lanes each way in OpenStreetMap, but one fits beside the room kept for its cycle track.

**Next test.** Read the arrow signs in photos of those blocks.

<a id="crashes"></a>

## 2026-12-25 | Can every car in the street be pushed, dented and wrecked at no cost to the others?

**Question.** Only the driven car had a body, and it slid along the rest. Can parked cars and traffic crash like in Grand Theft Auto, and keep their damage, within a drawing scheme that has one shape per model?

**Method.** [Bodies](street/app/villeray/driving/pile.ts) exist only while something moves them, with a mass by size and an outline of eight corners. [Contacts](street/app/villeray/driving/contact.ts) trade momentum by impulses with friction and bounce, in steps short enough for 120 km/h. [Damage](street/app/villeray/driving/dents.ts) is a lattice of 12 by 4 by 6 offsets per hurt car, 1.2 kB, that the shader of the cars reads to move metal, scratch paint and break glass and lamps. The outline shrinks with it.

**Outcome.** Tests hold momentum, energy, chains of five and a pile of 24 cars that comes to rest. A pile of 30 takes 0.05 ms a frame on average and 0.17 ms at worst on the mini. Nine crashes in a row at 80 km/h show no longer frames than the same drive without them.

**What failed first.** Two bumpers that meet flat have two contacts close together, and solving one before the other turned both cars. Such contacts are now merged into one in their middle. A regular pattern of creases looked like quilting, so folds follow noise. Cyclists who only steered away were still hit, and now also brake or hurry.

**Limitations.** Cars tip on two wheels and never roll over. Bumpers sag and do not come off. No real iPhone was measured.

**Next test.** Drive on a real iPhone, and set the strength of the damage by playing.

<a id="quebec-plates"></a>

## 2026-12-25 | Can the plates pass for real ones from Québec?

**Question.** The plates were Helvetica on white, sixteen in all, without the crest, the frame or the bolts. What does a real one look like, and can a phone show it without more memory?

**Inputs.** Photographs of a 2025, a 2009 and a commercial plate on Wikimedia Commons, used only to measure. The [plate categories of the SAAQ](https://saaq.gouv.qc.ca/en/vehicle-registration/categories-licence-plates), [Wikipedia](https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Quebec) and [licenseplates.cc](https://www.licenseplates.cc/QC) for the series. Electric cars were 7.6 % of light vehicles in Québec in 2025 ([Institut de la statistique](https://statistique.quebec.ca/en/fichier/panorama-des-regions-du-quebec-2026-transport-electrique.pdf)).

**Method.** [One picture](street/app/villeray/plates.ts) of 1024 by 512 with a single channel holds the empty plate and the 33 characters, drawn as strokes with the proportions of the dies. A table has 512 numbers, 128 for each of four kinds: passenger, electric, commercial and electric commercial. The shader stamps the characters on the plate, mixes white with blue or green, and tilts the light at their edges. The model decides how often a car is commercial or electric. Cabs wear F plates, because T plates ended in March 2021.

**Outcome.** 0.67 MB with its smaller copies, as before on phones and 2 MB less than before on desktops, with four times the sharpness on phones. No draw is added. Plates on leaning tailgates were up to 6 % too tall and now measure 12 by 6 inches everywhere, at the back only.

**What failed first.** Blue and white mixed as light made thin strokes fade with distance. The number of a plate would have changed whenever the brake lamps came on, because the lamps share a number with the seed, so seeds now come in whole steps.

**Limitations.** Wikipedia mentions a pictogram on electric plates; the drawings of the SAAQ show none, so there is none. No photograph of a green plate was found, and its green comes from those small drawings. The shares of commercial plates are estimates.

**Next test.** Count green and F plates on a few streets in the photos.

## 2026-12-25 | Can every street sign look like the one that really stands there?

**Question.** The rosette on the street-name plates was four red blobs, stops of every line shared one invented sign, and most road signs were missing. What do the real ones look like, and where do they stand?

**Inputs.** Street photos (Mapillary, Commons), the city's own vector emblem, drawings of Transports Québec, 1,273 signs that Mapillary detected in the district, and the STM timetable. All are credited in `licenses.txt`.

**Outcome.** [One baked sheet](street/sign-faces.mjs) with 179 faces replaces a sheet drawn in the page: 2.8 MB of graphics memory on a phone instead of 11.2. Names hang like flags on signals, lamps and stop posts, with the emblem beside the post. One-way arrows and the tabs of all-way stops follow from the street axes. [606 posts with road signs](neighbourhood/street_signs.py) come from the photos, and 204 of 220 bus stops show their real lines.

**What failed.** The facing of a detection leans about 20 degrees towards the camera. Snapped to the street it was right for 65 of 74 stop signs. Detection classes have foreign names: "no parking" is a ban on lorries here, so each class was checked on photos first.

**Limitations.** Older enamel plates, the yellow "Corridor scolaire" ovals and hours below turn signs are left out, because no record says where they are. The arrow below a cycle route always points ahead. The board of Parc Villeray stands at the nearest street, as its photo has no exact place.

## 2026-12-25 | Why does a drive look choppy at sixty frames a second?

**Question.** Xavier found the framerate a little choppy although the median frame took 14 ms. What does the eye see that the median hides?

**Inputs.** The same drive along Saint-Denis on the live site and on each build, in a browser window that follows the 120 Hz beat of the screen, with the time that each frame took on the thread and on the chip.

**Outcome.** On a fast screen each frame stayed for one, two or three refreshes at random, and its length changed by 9 ms from one frame to the next. [A cadence](street/app/villeray/cadence.ts) gives a drive the quickest even beat that the machine holds: every refresh, about sixty a second, or half of that. Sharpness now changes in steps of 6% and gives way before the beat does. The ground is drawn after what stands on it, which saves the chip about 2 ms of 22. Parked cars are sorted by the square, and the sharp shadow map leaves out those that cannot reach it (2.2 instead of 3.0 million triangles).

**What failed.** A headless browser has no steady beat: frames of an empty page come 7 to 27 ms apart, so its p95 says little about evenness. Leaving out a refresh made Chrome miss every third one after it, until a faint speck changed on the page in between. Fewer samples for the dark corners, no smear and no light meter saved under 2 ms together. Most of the cost is the shading of surfaces, not triangles.

**Limitations.** Never measured on a 60 Hz screen, in Safari or on a real phone. Other work kept the machine busy through most of the measurements, so compare builds only within one session.

### The wall of light around the zone built in detail (2026-12-25)

**Question.** How does someone see where the detailed part ends, and what happens to a car that goes on?

- *Outline.* `neighbourhood/zone.py` starts from the boundary the map was cut out with. That line runs along the middle of the streets at the edge, where a wall would stand in the way of whoever drives along them. The outline moves out to the far kerb instead: every 4 m the drawn width of the street (over medians, with the motorway's decks) is measured, and the median over 48 m either way hides side streets. Closing and opening the shape with buffers left a bump at every crossing. The result is one ring of 108 corners, 10.4 km long, 5.75 km² inside, at least 1.7 m from any building. For a larger map: `python -m neighbourhood.zone <name>`.
- *Light.* `zoneWall.ts` is one instanced drawing. Pure added light vanished on snow and against the sky, so it also takes a little of what shines through. From further than 720 m inside it is not drawn. On the map it is a line of constant width.
- *Beyond.* A car could already leave the zone, but drove as on grass, went through every building and met an unseen wall 150 to 280 m later, at the edge of the map's rectangle. The ground outside had a ledge there of up to 4 m, because its cells are 64 m or wider. The first cells now lean on the district's own ground, the plain buildings stop a car, and one can go on to 2,750 by 2,500 m from the middle (2,190 by 1,990 m on phones, where low buildings end), where a line says that the map ends.
- *Cost.* With and without the wall in turns: no difference beyond the noise of a shared machine (10.1 and 10.1 ms filling the screen on a desktop). Not measured on a real iPhone.

**Limits.** Streets beyond are only painted, so grass there drives like asphalt. Trees and the motorway's columns out there are not solid.

### Windows and kerbs for the plain city beyond the zone (2026-12-25)

**Question.** Why did the windows of the plain buildings dissolve into speckle up close, and what can the streets there have for little?

- *Speckle.* The place along a wall was the product of world coordinates of 1 to 2 km and a direction taken from screen derivatives, whose tiny noise then moved a window by decimetres from pixel to pixel. The place is now the distance from the wall's own corner, which every triangle of the wall knows. The chance that gives a window its blind was noisy for a similar reason, and is now worked out once per corner. Each edge covers its exact share of a pixel. Colours are stored in half the space, which makes room for each wall's length and height, so windows are spread evenly and none is cut.
- *Kerbs.* Finding kerbs in the painted ground gave wavy lines, worst on phones at 4 m per pixel. `neighbourhood/plain_streets.py` uses the OpenStreetMap lines the ground was painted from, so both agree. The district's own sidewalk code lays them within 90 m of the viewer.
- *Cost.* 119 kB to download. Frame times and buffers before and after lie within the noise of a shared machine.

**Limits.** Only primary, secondary and tertiary streets with traffic both ways have a centre line, always solid yellow. Sidewalks are 2.2 m wide everywhere and run on across lanes and driveways. A car does not feel these kerbs.

<a id="walkers-off-the-medians"></a>

## 2026-12-25 | Do people walk only where there is a sidewalk?

**Question.** Xavier saw people stroll along the median of Saint-Laurent. Is that one street, or how every walk is laid?

**Inputs.** The outlines of roadway, junctions and pavement of the city, 665 crosswalks rebuilt from their painted stripes, the street axes, and 107 places over the whole district, simulated for 180 seconds each.

**Cause.** Every street axis got a sidewalk on both sides, whether pavement was there or not. A street drawn as two carriageways has two axes, and the inner side of both is the median. The pavement layer of the city does not help by itself, because it draws traffic islands and bare kerbs like the pavement of a block.

**Outcome.** A piece of ground that the roadway closes around, without a house or a park on it, is an island. [`unwalked`](neighbourhood/clear_ways.py) lists those and [`footways`](street/app/villeray/bustle/footways.ts) lays walks only on the rest. People cross over painted crosswalks, with a halt on the islands in between, and unpainted corners keep a crossing only where another street meets. Walks along islands went from 8,223 m to 2 m and in the roadway from 4,856 m to 133 m. The same number of people is out. Crémazie, Christophe-Colomb, Papineau, Jarry Est and Villeray had the same fault. Two parked cars stood on islands, and traffic near Saint-Laurent and Villeray cut the edge of a median.

**What failed.** Stripes of two crosswalks that meet at a corner merged into diagonals until a row had to keep one direction. Asking for pavement under every step made the first look around four times slower, until straight walks without obstacles took a short way.

**Limitations.** People still walk through parked cars that stand on a crosswalk. Some wait at the edge of the kerb, just over the roadway. On a refuge island they stand at the level of the road. The first second of street life has a few steps of about 5 ms more.

**Next test.** Keep parked cars off the painted crosswalks, and raise people on refuge islands.

<a id="kinds-of-cars"></a>

## 2026-12-25 | Can each kind of car drive like itself, and slide under power, without punishing a beginner?

**Question.** Every car drove alike, backed up at 32 km/h and never lost its rear wheels to the throttle.

**Method.** [One table](street/app/villeray/driving/builds.ts) gives 17 classes their mass, power, drive wheels, height of weight, grip, brakes, gears and springs, from typical figures of real cars. Driving, crashes, springs and sound read the same numbers. A driven axle that is asked for more than its tyres hold spins, and [a spinning wheel](street/app/villeray/driving/car.ts) rubs against the way it slides, so little is left to hold the car in line. That alone gives rear-drive cars their slides and lets front-drive ones run wide.

**Outcome.** From 0 to 50 km/h: 1.9 s for the supercar, 3.1 s for a compact, 4.5 s for a van, 10 s for a garbage truck. Full throttle in a bend steps the tail of the five strong rear-drive classes out by 30 to 37 degrees, and it is back in line 1.2 s after the wheel is let go. At 40 % of the trigger no class slides more than 11 degrees. Backwards, a compact reaches 28 km/h after a second and 51 at most; before it was 32.

**What failed first.** Rear-drive cars backed up at a third of the pace of the others, because the weight leaves their rear wheels. In reverse all four wheels now push. A strong engine spun its wheels up to the red line, where the push ended and with it the friction, so that a sports car needed 5.9 s to 50 km/h.

**Limitations.** A thumb on a button asks for everything at once, so there the throttle opens gradually and the wheels spin less. No real phone was tried. Top speeds end at 220 km/h.

**Next test.** Xavier drives a pickup, an electric car and a compact with the DualSense.

<a id="day-and-night"></a>

## 2026-12-25 | Can a day pass in 24 minutes, with hundreds of lamps at night, without a hitch or a second set of shaders?

**Question.** Xavier asked for a real cycle of night and day, one minute for each hour. The light was one afternoon, and part of it was painted into photographs of the sky.

**Method.** [The sun and the moon](street/app/villeray/hours.ts) follow Montréal's latitude on one date for each season. [A table by height of the sun](street/app/villeray/evening.ts) gives sky, clouds, exposure and fill as shares of the hour at which a visit opens, so that the opening picture stays the same. Shadows are drawn [a part per frame](street/app/villeray/shadowCast.ts) into a spare map that takes over when it is whole. The light of all 2,975 street lamps lies in [one small picture](street/app/villeray/lampField.ts): how much arrives at each place and from where. [Every lit surface reads it](street/app/villeray/cityLights.ts), together with the beams of the car at hand, in the same program by day and by night. Homes and shops keep hours that follow from their place, never from their address.

**Outcome.** Nothing is compiled at dusk (no program was linked in any measured drive). In a film from 19:38 to 20:32 the middle of the picture never changes by more than 1.4 % of full brightness between two shots 0.7 s apart. On the mini, from a parked car at 2400 x 1500, a frame takes the graphics chip 12.5 ms by day against 12.1 ms before, and about 0.4 to 1.1 ms more at night. In a phone-sized picture the day is the same within the noise and the night takes 0.2 to 0.7 ms more.

**What failed.** Two maps of the lamps, near and wide, took one program past the 16 pictures that a shader may read; they now share one. Full gloss from every lamp on rough asphalt cost more than all other night light and could not be seen. Dawn and dusk first came out darker than midnight under the lamps, until the exposure opened up before they lit. Summer mornings then stayed nearly black in the shade (mean road brightness 20 of 255 at 6:00 against 64 at midnight). One cause was too little sky light while the sun is low. The other was a single pixel: right across from the sun, rounding gave the sky the power of a number just below zero, which is no number, and the light meter answered by darkening the whole picture. With both mended the road is at 92 at 6:00, and at every whole hour measured between sunrise and sunset it is brighter than at night, in summer and in winter. [A test](street/hours.test.mjs) holds the light of a shaded road above the night's through 24 hours in every season, from a simple model fitted to one street; it does not run the shaders, so it would not catch such a pixel.

**Limitations.** Lamps stand where a rule puts them along the streets, not where the city's inventory has them, and all are drawn as 3000 K LED. Light from lamps passes through trees and cars. A moon that is almost full rises every night. The mini was so busy that drives in a window went from sixty to thirty frames a second with and without this work, so how even a drive through dusk is stays open. No real phone was tried.

**Next test.** Xavier drives through dusk on a phone.

**Two flickers, seen in a recording of the live site on 25 December 2026.** Right across from the sun a rounding gave the sky a point that is no number, and the light meter darkened the whole picture for a frame. After dark the lamps went out for a frame or two: three.js sent the chip only the tiles added before the first frame, so the wide map stayed empty, and light of shops that changed threw out the tiles close by before new ones were ready. A drive of 40 seconds in WebKit that measures every frame had 214 leaps of brightness before and none by day, at dusk and at dawn after. At night three were left, all of a wall passing before the camera.

<a id="broken-cars"></a>

## 2026-12-25 | Can crashes break a car part by part, each with its own way to drive, until it stops for good?

**Question.** A crash dented a car and little else. Xavier wants the kind of accident to decide how it drives afterwards, up to a car that no longer runs.

**Method.** [`faults.ts`](street/app/villeray/driving/faults.ts) reads where, how hard and against what a car was hit, and shares the blow among radiator, engine or battery, four wheels with their tyres, four lamps, steering, brakes, gearbox, drive shaft, horn and radio. Below 3 m/s nothing breaks. A heavier class takes more. What is broken then changes the numbers that [the car](street/app/villeray/driving/car.ts) already drives by, such as power, grip per wheel, play and pull, and sound, rumble and smoke read the same record. Any car on the street keeps its record, so one that is taken over keeps its faults.

**Outcome.** A sedan is dead after 8 head-on hits against a wall at 29 km/h, 3 at 50, 2 at 72 or 1 at 119. A truck needs 7 at 50 km/h. A flat tyre pulls and thumps, a worn engine misses and stalls, a dead one lets the car roll to a stop. At night a hit corner loses its lamp and that half of the beam. A hint then offers another car or a repair.

**What failed first.** An engine killed by the first blow never coughed, because only a running engine could die. Electric cars were nearly immune to hits from the front. Steam looked right beside a standing car and vanished at speed, where the wind has to draw it into a plume. Someone who left a dead car was offered the same car again.

**Limitations.** The shares and thresholds were tuned in simulation and by looking. Nobody has yet listened to the sounds, felt the rumble or tried a real phone.

**Next test.** Xavier wrecks a compact, an electric car and a truck with the DualSense and says which fault was unclear.

<a id="felled-street"></a>

## 2026-12-25 | Can lamps, poles, shops and porches give way by weight and speed, without a slower drive?

**Question.** Xavier wants far more of the street to break, lamp posts first. Fences and hedges already did. The rest was either solid or not there for the car.

**Method.** Each kind of thing has [an energy it takes to break it](street/app/villeray/driving/strength.ts), so the mass of the car counts as well as its speed. A street lamp shears off its base and falls [as a stiff pole](street/app/villeray/driving/falling.ts) that comes to rest on roofs, walls and the ground. A Hydro pole leans under a compact and falls under a 14 t truck, with its wires. A felled lamp flickers, goes out and takes its pool of light off the ground. Felled signals leave an all-way stop. Terraces, stalls, planters, low walls, railings, doors and ground-floor windows [scatter](street/app/villeray/driving/shopThings.ts), shift, dent or shatter. Outside stairs [bend](street/app/villeray/driving/bends.ts) and house walls keep a scar. The town learns of these things square by square around the car, and all of it stands again at a new game.

**Outcome.** On the mini, half the frames of a crash take 11 to 16 ms and 95 % take under 27 ms on ordinary streets. Sixty pieces in the air at once cost 0.21 ms a frame on the busy mini, against 0.53 ms before the loop over their points was tightened. At the wheel, the phone version holds 385 MB of JavaScript memory against 391 MB in production.

**What failed first.** A pole felled close to a house leapt backwards through its wall. A pot of soil flew like a chair until weight entered the launch. The whole picture went dark for single frames after a crash, because the exposure took one flash of sun on dented metal for a brighter street. Late shader programs held up the first drive in a new place for 150 to 400 ms. One cause was a placeholder mesh without a position attribute, for which three.js writes another program. The other was house outlines that arrived during the drive without having their programs made.

**Limitations.** The energies are estimates checked against how a crash looks. At most six stairs stay bent, and a bend is hard to see from the car. A felled lamp still counts in the wide map of light beyond about 200 m. No garden sheds are drawn anywhere, so none break. The first drive past the pond in Parc Jarry still has single long frames, 412 to 1,276 ms under the profiler on an overloaded mini, while the reflection loads shapes it has not drawn before. No real phone was tried.

**Next test.** Xavier rams the same lamp, pole and porch with a compact and a truck, and says which one gave way too easily or not at all.

<a id="walking-signal"></a>

## 2026-12-25 | Do people on foot obey the signal that is drawn?

**Question.** Xavier saw pedestrians cross on red. Is that a few careless walkers, or a fault in how crossings learn about their light?

**Method.** 24 places with signals all over the district, 300 seconds each. A judge in [the tests](street/bustle.test.mjs) reads the lamps of the nearest pole, not the rule that the walkers follow. It counts the seconds that people spend on the road after they set out without a white figure, and in front of cars that have a green light.

**Cause.** Where a boulevard parts, 57 arms only had signals along the other street, and [`groupFor`](street/app/villeray/bustle/lights.ts) gave them the light of that street. Cars and people there went on red. Pairs of crossings side by side named their halves of the turn in opposite ways. Some crosswalks did not know the signal beside them. Everywhere else people set out while the hand blinked.

**Outcome.** Of the time on the road at signals, 2,151 of 8,374 seconds were against the signal before and 126 of 9,930 are now. Time in front of cars with a green light fell from 2,011 to 58 seconds. By the signal of their own crossing, nobody sets out without the white figure. People set out only with the white figure, wait apart behind the kerb and hurry when the hand blinks. Without a light, drivers who can still stop let those at a painted crossing go. Traffic runs a little better, at 4.8 instead of 4.5 m/s on average.

**What failed first.** Grass before the road counted as road, so people waited 8 m from the kerb. The first judge stood in the middle of the junction and held up all traffic, and took people at a corner for people on the other street. Someone caught between a waiting car and a bicycle stood there for over a minute until they could squeeze through.

**Limitations.** The 126 seconds are mostly steps over the kerb at a corner, and skew corners where the judge cannot tell which street someone crosses. At 149 of 512 ways over a street with signals, no pole faces those who cross, so nobody sees the figure that they obey. Refuge islands still lie level with the road.

**Next test.** Add walking signals of their own where the data has no pole that faces a crosswalk.

<a id="fuel-stations"></a>

## 2026-12-25 | Why do fuel stations look like empty lots, and which open data puts them back?

**Question.** Xavier found the lots of fuel stations empty and wants each station in its real place, with detail, as a part of the game.

**Class of failure.** The city's roof layer records a canopy as a roof like any other, so the viewer closed it with brick walls, doors and windows. The rest of the lot has no layer at all: no pumps, no sign, no asphalt, only the ground around a house with its grass, weeds and garden trees. Any structure without walls that the roof survey holds (canopies, shelters, car ports) fails in the same way.

**Method.** [`fuel.py`](neighbourhood/fuel.py) takes the open stations from the province's price register, and their canopies, shops and car washes from the city's roofs, the property roll and OpenStreetMap. Pump islands follow from the size and heading of the canopy, entrances and the price sign from the sides of the lot along a street. [`fuelPlan.ts`](street/app/villeray/fuelPlan.ts) takes the stations out of the surveyed roofs, out of the roof parts that neighbours' drawings carry and out of the plain city, and gives their lots the ground of a street. [`fuelShapes.ts`](street/app/villeray/fuelShapes.ts) draws each one in a single shape, within 420 m on a desktop and 240 m on a phone, over plain shapes that are always there.

**Outcome.** 35 stations stand on the map and in its ring, with 98 pump islands. All 14 open lots with fuel as their use on the property roll were found. One station of OpenStreetMap is closed and is left out, and six carry another brand than there. A station takes at most 466 KB while someone is near.

**What failed first.** The first bake took the nearest large building for the shop, which was a neighbour four times. One canopy came back as brick walls because the drawing of a home on the same surveyed roof carried it along. Signs on a lit band showed as pale rectangles at night until band and letters shone alike.

**Limitations.** The number of pumps, the front of the shop and the place of the sign are inferred. Plans were compared with the 2018 aerial, not with today's street. Prices are those of one day. Traffic does not stop for fuel.

**Next test.** Compare the pump islands and signs of the six stations in Villeray with recent street photos, and count how many are off by more than one island.

<a id="room-for-each-other"></a>

## 2026-12-26 | Can everything on the map stand clear of everything else, by rule and without a browser?

**Question.** Xavier saw buildings, cars and street things standing inside each other all over the map, and flickering from it.

**Method.** [An audit](street/clashes/audit.mjs) turns the published map into about 850,000 boxes and bars and lists every pair deeper in each other than it may be, by class. Each class was then settled in the rule that places the thing. The homes and the city's own lists stay, and what the map placed by itself gives way: see [the README](street/README.md#things-standing-inside-each-other).

**Outcome.** From 9,984 pairs to about 525 with the same audit on the same data. The largest classes are gone: back galleries through lane fences (2,405), parked cars in back stairs (1,473), bins in fences (1,138). 345 of 19,235 parked cars found no free place and left.

**What the audit found beyond placing.** 1,500 walls, a fifth of those kept home by home, carried a generated back wall with windows and balconies in the plane of their drawn front, because their corners are rounded to a tenth of a metre and the comparison allowed half of that.

**What failed first.** An audit that worked out the borrowed homes again did not match the page, which borrows from at most 200 lenders, so it now reads the published files. Cutting flower beds was not stable on a second run until the pieces were tested without tolerance.

**Limitations.** Rails and porches that end inside the wall of the house next door (83 pairs) are hidden in it and were left. About 50 porches, balconies and railings still touch a trunk that the city measured there. Crowns, awnings, shop terraces, landmarks, snow banks and moving traffic were not in the audit.

**Second round.** 749 of 1,928 outside stairs ended more than 10 cm above the ground (worst 58 cm) and now end on stones. Crowns more than about half a metre inside a wall went from 1,923 to 253 of 15,008 trees by a lean of at most a sixth of a radian and up to 40% less width (4 KB). Traffic touched 26 things in its lanes and turns, now 3. Roof edges shared by two homes went from 822 to 54, 21 of them level with each other: the drawings let each edge run 2.5 cm past its wall. In the car models, wheels against arches turned out clean once only what can be seen counted. The interior lent to two cars came out through their roof by up to 8 cm, and the light bar of the police car was read as its roof, which put the driver half a metre too far back.

**Next test.** Add crowns and what shops put on the sidewalk, and see whether any class there passes a hundred.

<a id="heavy-vehicles"></a>

## 2026-12-25 | Can the buses and trucks look like those of Montréal, at the weight they had?

**Question.** Xavier found the trucks, buses and garbage trucks in need of polish, and asked to look at how they look in Montréal.

**Method.** Freely licensed photographs of a city bus, a school bus, an ambulance of Urgences-santé, pumpers of the fire brigade, refuse trucks, dump trucks and delivery trucks gave the proportions, colours and details. Seven vehicles are now [drawn by a script](neighbourhood/heavy_models.mjs) from [one kit](neighbourhood/heavy_kit.mjs): a hull around rounded corners that windows, stripes and seams are cut into without overlaps, and [shared parts](neighbourhood/heavy_parts.mjs) such as twin rear wheels, arches, lamps, mirrors, reflective tape and words. A vertex can carry one of 21 fixed colours and can belong to one of four variants, so one model shows four bus lines of the neighbourhood or several companies without another draw call or program. The bus lines come from the city's timetable. No logo is drawn.

**What was wrong before.** The bus was an American one with a blue skirt and no destination. The garbage truck and the fire engine dated from the 1970s, the ambulance had the front of a European van and the school bus had no words. Rear wheels were single. There was no dump truck.

**What failed first.** The flat of the roof of a short cab folded over itself, because the reach from both ends was longer than the cab, and a hood drawn only up to the windshield showed a notch. Headlight bowls lay behind the skin of the front. Words with every point of their outlines took a third of the triangles at middle distance; they are now simplified there.

**Limitations.** The dimensions are estimated from photographs and published lengths, not measured. Every ambulance and fire engine carries the same number. The doors of a bus open as one panel, and its driver gets in at the front right. The postal van and the white van are as they were.

**Next test.** Xavier drives the bus and the garbage truck and says what still looks wrong beside a photograph.

## Shapes that stayed on the graphics chip when a neighbourhood went

**Question.** Why does an open map take more and more memory?

**Inputs.** The live map in Chrome with Metal on the mini: ten minutes at rest from above and at street level, and laps of four places in La Petite-Patrie that take the area down and put it up again. Every buffer on the graphics chip was compared with what the scene still draws, and a traced build named where the others were made.

**Causes.** At rest nothing grew. Each return of the area left 28 to 38 MB behind. The street side of an area stands outside its group, so nobody gave back its painted lanes, cracks and patches (about 20 MB). The ground and the panes of the landmarks share their points between shapes. three.js only hears of the end of a shape that it has drawn, so the points stayed when the last to go had never been on screen.

**Outcome.** [`letGoOfShapes`](street/app/villeray/discard.ts) also gives back the street side, and [`uploads.ts`](street/app/villeray/uploads.ts) has three.js release shared points with their last user. After three laps the chip holds 239 MB of shapes, the same as after one, where it held 340 MB and rose by about 30 MB a lap. Three views before and after a return look the same.

**Limitations.** Buffers were counted, not pictures, whose number did not grow. The graphics process still takes about 1.4 GB for one open map at 1440 by 900.

**Next test.** What fills those 1.4 GB, and what a hidden tab could give back.

## A phone ended the page while someone was driving

**Question.** Why do iPhones end the page during a drive, and what helps?

**Inputs.** The built page in WebKit with the size of an iPhone 14 and in the iPhone simulator, on the Mac mini. Memory as the system counts it, WebKit's own list of live objects with the shortest path to each departed neighbourhood, and the same trips on the version of 30 December 2026: a steady drive from Villeray to Le Plateau, and jumps between the three neighbourhoods.

**Cause.** Neighbourhoods that were taken down stayed in the page. Chrome shows only a part of it, since WebKit holds on to more:

- An aborted signal stays, with every callback that still listens to it. Those that clean up after a neighbourhood now listen `once`.
- An async function or a generator keeps all that it worked with, for as long as a function made in it lasts. `start` in [`scene.ts`](street/app/villeray/scene.ts) and `gathered` in [`bustle.ts`](street/app/villeray/bustle/bustle.ts) last for the whole visit, so neither gives a neighbourhood a name, and `gathered` makes no function of its own.
- The minifier folds a function that is used once into the one that calls it, which brings the cause back. The readable build was clean while the built page was not. `/*#__NOINLINE__*/` at the call prevents it, so measure the built page.
- The list of stops for a visit of the façades was made for everyone.

**Outcome.** After a trip from Villeray to La Petite-Patrie and Le Plateau, WebKit's list holds only the neighbourhood that stands: 167 MB of live objects where it held 230, and the page takes 816 MB where it took 981. With jumps in the simulator the page takes 961 MB on average and 1,321 MB at most, where it took 1,082 and 1,447. A worker that is done leaves a phone after 1.5 seconds instead of 8, which saved about 100 MB on a steady drive. [Tests](street/leftAreas.test.mjs) read the source for each of these causes.

A page that the phone ends anyway now comes back at the wheel, on the same street and at the same hour, instead of at the start menu. Checked by ending the process of the page during a drive.

**What did not help.** Giving the worker that raises homes less to remember made the steady drive about 100 MB worse, because it had to fetch and read more again.

**Limitations.** No real iPhone was measured, so memory as the reason for its restarts is likely, not shown. Runs differ by about 50 MB. Right after the page opens it still needs the most.

**Next test.** The same drive on a real iPhone, and ready-made shapes of homes, so that phones need no worker for them.

## Leaves in steps on a phone, and a button that Safari painted in part

**Question.** Can leaves on a phone look less like squares without slowing it, and why was the button to get into a car missing?

**Inputs.** A screenshot from an iPhone 14, the same view in Safari in the iOS simulator, and WebKit and Chrome at phone size.

**Outcome.** The screenshot was drawn 257 pixels wide: a page that the phone had ended once kept a lower sharpness for as long as its tab lived, and gave up more while moving. That lower sharpness spared about 18 MB, so such a page now keeps only the smaller shadows and the nearer details. Four samples a pixel hardly soften a dark leaf against a bright sky, because the average of the two is nearly as bright as the sky. Phones now smooth edges in the last step, where neighbours are weighed as the eye sees them. It takes the chip of a Mac mini 0.05 ms more a frame.

Safari painted only a corner of the button that came when a car was near. A button that is always there and only shown or hidden is painted whole.

**Limitations.** The time on a real iPhone was not measured. The simulator cannot draw every compressed picture and shows some walls black or pink, before and after.

**Next test.** The same street on the iPhone.

## Which photo drawings look worse than a simplified home?

**Question.** A drawing can pass its measurements and still not look like the home. Should such a home go back to the simplified version?

**Inputs.** 1,915 fronts of Le Plateau, each drawing beside its photo, several homes to a sheet, with a closer picture only for the doubtful ones. Then the 249 that still failed after corrections, each beside its photo and the simplified version, without saying which was which.

**Outcome.** 380 fronts failed the first look. The two shapes that were missing most, [steep slate storeys with dormers](neighbourhood/house_slates.py) and [large masonry arches](neighbourhood/house_spans.py), and [corrections read from the photo](neighbourhood/house_repaint.py) brought 131 over the bar. About 35 of those would probably have passed a second judgment without any change. Of the 249 that still failed, the drawing was closer to the photo than the simplified home in 242, so failing alone is a poor reason to drop a drawing. 27 were dropped, because the drawing was impossible, looked like another building or was no closer.

A home that changes depth moves what stands around it, so trees, fences and cars were placed again and the collision rules run on both halves.

**Limitations.** The judge was a model. Turrets, gables and rounded bays still have no shape of their own.

**Next test.** A turret and a gable, on the homes that failed for those.

## Buses that left their line at a boulevard, and other faults in the traffic

**Question.** Why do so many buses lose their line on the Plateau, and why do some cars wait more than a minute and some sidewalks lead through posts?

**Inputs.** The built maps of Villeray, La Petite-Patrie and both parts of Le Plateau, with main at 009e34b as the comparison. Eight throws of the dice of 420 seconds each for the traffic. OpenStreetMap, and the city's street network for the places where it disagreed. No map was built again.

**Causes.**

- The street data leaves out the few metres between the two roadways of a boulevard, so a cross street ended at the first one and a bus had to turn. [`streets.ts`](street/app/villeray/bustle/streets.ts) now carries the street on to the crossing behind the median, unless a raised island stands there.
- A car that turned left at a green light waited for as long as others kept turning in front of it. Whoever has waited 15 seconds now goes first. Only the paths of cars were compared with each other, so bicycles from a two-way track rode into turning cars.
- A sidewalk was checked for posts every 2 m. A thin post fits in between.
- The test of the roadworks looked up lanes by their place in a list, which shifts when the map closes one. No lane beside roadworks lacks a turn.

**Outcome.**

| | Before | After |
| --- | --- | --- |
| Buses that lose their line, Plateau 1 | 25 of 61 | 1 of 61 |
| Plateau 2 | 22 of 76 | 5 of 76 |
| La Petite-Patrie | 4 of 79 | 0 of 79 |
| Villeray | 2 of 59 | 4 of 59 |
| Longest wait in traffic, Plateau 2 | 408 s | 51 s |
| Plateau 1 | 108 s | 78 s |
| Villeray | 117 s | 73 s |
| La Petite-Patrie | 45 s | 36 s |
| Sidewalk through posts, Plateau 1 | 124 m | 1 m |

The allowed share of sidewalk through posts went down from 0.4% and 0.6% to 0.1%. In Villeray four buses that used to stop at Jean-Talon now drive about 480 m farther, to a hole of 390 m in the street data.

**Counterexample.** Of 105 streets carried over a median, three exist neither in OpenStreetMap nor in the city's network: Drolet at Saint-Joseph, Berri at Bibaud, and Villeray at Saint-Dominique. On our map they look like the others, with the same gap and no island, so no rule tells them apart. [`closedMedians.json`](street/app/villeray/closedMedians.json) lists them, and nobody drives over them. At Villeray and Saint-Dominique a cycle path does go through, which our bicycles miss.

**Limitations.** In Plateau 2 cars still touch seven times in those 56 minutes (six before), all where one street steps sideways by 3 m. Stairs reach into side lanes at 12 homes in La Petite-Patrie and 7 in Plateau 1, where the test allows 4, before and after. Laying out the streets takes up to 41 ms instead of 26 on a Mac mini, spread over steps of about 2 ms, and an average frame costs about 0.01 ms more. No phone was timed.

**Next test.** Fill the hole behind Jean-Talon in the street data and run the same buses. Compare the medians of each new neighbourhood with the city's network before it opens.

## Which roof shapes do the refused Plateau homes lack, and does drawing them help?

**Question.** A reviewer still refuses 249 Plateau homes drawn from photos. How many lack a turret, a gable or a rounded bay, and do they pass once they have one?

**Method.** The refusals were sorted by what was missing, with about 48 photos checked by eye beside their drawing. Sonnet then measured the missing shapes of 97 homes in the pixels of the front photo. [`house_turrets.py`](neighbourhood/house_turrets.py) draws the turret roofs and dormer tops, and [`house_shapes.py`](neighbourhood/house_shapes.py) puts bays, parapets and mansards into the reading. Each new picture was compared blind with the live one, twice with the sides swapped. It had to win at least once, lose never and show nothing impossible that the live one did not. 60 refused homes that did not change were judged again as a control.

**Outcome.** 97 of the 249 lack a shape: 32 a turret, 23 a gable, 19 an angled bay, 14 a parapet, 5 a round bay and 4 a mansard. 92 homes came out different and 56 of them stay: 57 won the comparison, and one of those was turned down by eye for a second turret over the wrong window. 30 of the 56 now pass. Judging again without a change passes 4 of 60, and 1 of 91 with the live pictures of the homes concerned. A home gains 274 bytes packed at the median. With no measured shapes, the drawings of both halves are identical to the byte.

**What failed first.** The code drew a turret as a grey box, because a raised part had no other form. Many bays had been read all along and then lost, since the map gives a bay walls of its own and a bay was only drawn on a home with one wall. Turrets with a wide flat top came out up to a metre too tall: the photo shows the front edge of the top, and the height had been worked out for its middle.

**Limitations.** Open loggias under a turret are still solid wall, which alone explains three refusals on avenue Laval. Bays of two upper floors only are left out. The blind comparison and the verdict come from the same model. A home with a turret lends its front to nobody, so about half of the undrawn walls of the Plateau now borrow from another home than before.

**Next test.** Draw the open loggia, then see whether the homes of avenue Laval pass.

<a id="fuel-canopies"></a>
## 2027-01-01 | Which fuel stations have no canopy, and where do the doubtful ones stand?

**Inputs.** 37 of the island's 227 drawn stations: the 26 on a standard plan, two with canopy and shop swapped, and those with a doubtful canopy or no entrance. The pictures are the province's `Imagerie_GQ` layer, which for all 37 says spring 2022 at 10 cm a pixel. OpenStreetMap and the heights of the city's survey were read beside them.

**Method.** Somebody read each picture under a grid of metres and wrote the canopy, pump islands, shop and entrances into [`fuelSeen.json`](neighbourhood/island/fuelSeen.json). Walls lean by up to 2.5 m in the picture, so readings were moved to the survey's outline where there is one. [`island/fuel.py`](neighbourhood/island/fuel.py) puts a reading before every rule and copies it into [`fuelRegister.json`](neighbourhood/island/fuelRegister.json). Open pumps are drawn on their slab with lamps on posts, as the pictures show.

**Outcome.** 11 stations have open pumps. 19 canopies moved to where the picture has them, and five of the eight stations without an entrance got one. The other three are entered through the car park of a store. At 2848 des Sources the rule had taken the car wash for the canopy, and at 12645 Sherbrooke Est a restaurant. Tests compare every drawn canopy, island count, shop and entrance with its reading.

**Limits.** The readings are by eye, by one reader, and have no second check. 6155 Henri-Bourassa Ouest was an empty lot in 2022, and 9531 Gouin Ouest shows neither pumps nor a canopy, so both keep the standard plan. At 12651 Sherbrooke Est a plain roof 5 m high is most likely the canopy. 3335 des Sources has a second canopy of open lattice that is not drawn, and the hipped roof at 18401 Antoine-Faucon is drawn flat. A station rebuilt since 2022 would be wrong. The 190 others were not compared with a picture.

**Next test.** Draw 30 of the 40 canopies that come from the survey at random and compare them with the picture. That says how often the rule is right where no map knows the answer.

<a id="island-fuel"></a>
## 2027-01-01 | Does every fuel station of the island stand on the map?

**Inputs.** The province's price register of 1 January 2027 has 228 open stations on the island. We compared it with the lists of the four released neighbourhoods at `2da77b8e`, with OpenStreetMap (233 stations) and with the lots that the city's property roll holds for fuel. The roll covers the linked cities too.

**Before.** 23 of the 228 stood on the map, all in released neighbourhoods. Elsewhere their canopies were plain buildings with walls and windows.

**Method.** [`island/fuel.py`](neighbourhood/island/fuel.py) uses the plans of `fuel.py` on the published tiles of the island. A canopy comes from a neighbourhood's own list, else from OpenStreetMap, else from the surveyed roof on the lot that looks most like one, else from a standard plan along the street. On 77 lots where OpenStreetMap knows the canopy, the choice among surveyed roofs was right on 73. Without a fuel lot on the roll a station gets an apron of 9 m around it. [`fuelRegister.json`](neighbourhood/island/fuelRegister.json) says for each station which of these it used.

**Outcome.** 227 stand: 53 from neighbourhood lists (the 23 of before and 30 of neighbourhoods that are not released yet), 100 from OpenStreetMap, 48 from the survey (three of them went into the Plateau lists, which lacked them) and 26 on the standard plan. 7067 Newman is left out, because the register has it inside a shopping centre and no other map shows it. 31 stations of OpenStreetMap are more than 60 m from any open one in the register and stay out. Tests hold every station of the register to a place or a reason, and clear of roads, water, buildings and each other.

**What failed first.** A coarse tile counted a building in the square of its first corner, so the plain station stayed under the real one in Verdun. It now counts in the square of its middle. Homes of the Plateau are divided by the number of a wall, so a station added to a list breaks the page until `homes.mjs` and `plots.mjs` have run again. A strip less than 3 m wide, left where two outlines of one roof differ, stood under a canopy on rue Masson and is now dropped.

**Weight.** The 242 files have 283 KB together and 4.2 KB at most. Around one station six are read, 6 KB. The script grows by 10 KB (5 KB compressed). On the mini, in three rounds in turns with and without the stations in Verdun, the graphics chip took 10.4 and 10.5 ms a frame from above and 8.8 and 8.2 ms in the street. At phone size buffers grew by 0.4 MB and the time differed by less than the rounds did. The mini was busy with other work, and no phone was timed.

**Limits.** The standard plans, two swapped canopies and the stations without an entrance are corrected in [a later entry](#fuel-canopies). Prices are those of one day.

**Next test.** [Done](#fuel-canopies) for the 26 standard plans. Next are the canopies that come from the survey.

## 2027-01-01 | What clips in the windows of the Plateau?

**Question.** Parts of homes stand in windows and doors on the live map, in the Plateau in particular. Where, and why?

**Method.** 74 close views from the sidewalk in both halves, then [an audit](street/clashes/panes.mjs) that sends 64 rays out from the glass of every window and door, as the viewer draws them, and names what they meet. It also looks for a wall behind both ends of each sill and lintel, and for two fronts on one wall. The worst hits of each kind were checked by eye. 306,000 openings in four areas; 26 to 39 s an area on a busy machine.

**Causes and outcome.** All are settled by rule, when the files for the viewer are made or when a home is drawn close by. No home needs a new drawing.

| What, before and after | Plateau 1 | Plateau 2 | La Petite-Patrie | Villeray |
| --- | --- | --- | --- | --- |
| Openings a fifth hidden by a cornice or the edge of a roof | 0, 0 | 100, 0 | 4, 0 | 0, 0 |
| By anything of the next front | 18, 6 | 174, 7 | 49, 30 | 47, 30 |
| By corner stones, bands or panels | 15, 2 | 17, 3 | 33, 7 | 35, 27 |
| By a downspout | 3, 0 | 0, 0 | 102, 0 | 37, 0 |
| Ends of sills and lintels without a wall | 1,140, 306 | 1,443, 272 | 1,819, 217 | 1,834, 124 |

- Two addresses of one building can share a stretch of wall, and both borrowed a front. Now [one keeps it](street/app/villeray/typical.ts).
- Corner stones and cornices were drawn without regard for the openings. [`openings.ts`](street/app/villeray/openings.ts) cuts them there.
- A band took its depth from the middle of the front, so one that met a bay ran on through the air, on 134 homes. Arches lay flat over windows on the turned sides of a bay, on 9 homes.
- Sills and lintels ran a fixed length past their window, also round a corner.

**What failed first.** The first pictures after the fix looked the same as before, because the page reads `public/plots`, which `plots.mjs` writes after `homes.mjs`. Ending a sill where the wall under its window ends doubled the count of hanging stones: a window over a door rests on the wall beside it. The audit missed the bands and the arches, which only the pictures showed.

**Limitations.** Flicker was looked for in nine pairs of views 3 cm apart, and none was found on walls or windows. Changes with distance were not compared. What is left: the corner post of a bay over the edge of a slanted window (8 and 9 homes of the Plateau over a fifth of the glass), fronts behind another building or a shop, 2 homes with slates over a dormer window, and the letters of some shops inside their awning.

**Next test.** Draw the windows of slanted bay sides clear of the corner post, and add bands and awnings to the audit.
