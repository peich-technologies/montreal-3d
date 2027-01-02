# Montréal 3D

[Open the public map](https://montreal3d.org/). A fresh visit starts in Villeray in French. The start screen shows a different landmark every four seconds. You can pause the slideshow. It starts paused if you prefer reduced motion. The photos have no effect on where you start. Open Point de départ to start near a landmark or on Rue Saint-Denis or Rue Beaubien Est. Choose Conduire, À pied or Survoler (Drive, On foot or Fly over in English). On the aerial map, scroll or pinch to zoom. Links with `view=street` open at street level and links with `facades` open the tour. Zoom out to leave either. The previous host redirects to this domain. Run `node city-walk.cjs https://montreal3d.org` after deployment to test the map and catalogue.

## Traffic

Only `https://montreal3d.org` sends data to Vercel Web Analytics. A page load counts once. The address excludes the query and fragment. Moving around the city does not count as a page view. `Game start` counts departures from the menu by mode.

`Visible time` reports seconds when the page goes into the background, with periodic reports for stays of five minutes or more. Each report covers only the time since the last one. To estimate average time per page, sum the seconds across reports and divide by page views. The duration groups describe individual intervals. A page left open can count even if the player is idle, and a sudden browser exit can lose the last interval.

## Entrances and yards

A static Next.js export streams both rows from the same origin. A shared URL preserves the position in metres and which side the viewer faces. The site requests no indexing. Anyone can download the public geometry and its material textures.

## Rebuild on the mini

From this directory, the source folder is the private Gardens build with the Entrances and even-side exports installed. The packer takes the street mesh and odd façades from Entrances, the phone model from the even-side experiment and the sun directions from the daylight study. It removes proxy buildings from the road and places the even-side buildings along the street grade.

```sh
npm ci
npm test
src="$HOME/Library/Application Support/Drolet Gardens/site"
node pack.mjs "$src" public/blocks
npm run build
```

The packer writes a hashed manifest in app/route-data.json. The generated blocks stay on the mini. Use an empty blocks directory when repacking to keep stale exports out of the release. Each file is a gzip stream containing a meshopt GLB. Serve it as binary without a Content-Encoding header. The browser decompresses it before handing it to Three.js.

## Publish

The Vercel project `peich/montreal-3d` builds the GitHub repository from `street`. To check the same export from a fresh clone, run `npm ci && sh publish.sh` there. It fetches the published map and display assets, checks the island version and produces `out/`. Source photographs, private environment files and review tools stay out of the export.

French is the default. Choose English on the start screen, in Pause or in About. The browser remembers the choice. A shared link can set `?lang=en` or `?lang=fr`. Add `?fps=1` to see frame rate and the 95th percentile frame time while playing.

For a rebuild, keep a copy of the original district exports. In each fresh district run `node clear-traffic.mjs` after `node make-room.mjs`, with `AREA` and `FILES` set and `ACROSS` unset. From `street`, run `node join-areas.mjs le-plateau-mont-royal-1 le-plateau-mont-royal-2` once. It updates neighbouring files too. From the repository root, run `python -m neighbourhood.road_links le-plateau-mont-royal-2 petite-patrie path/to/street/osm.json` with the extract from the second area. Run `node plots.mjs` and `node beyond.mjs` in `street`. Check the result with `node --test border.test.mjs` and `node plateau-drive.cjs http://localhost:3000` against the running game.

Refresh the GitHub release `map` when the map changes. Use a distinct filename for each release and set the same filename in `map.sh`. From the repository root, include only released districts and the island version named by the viewer.

```sh
island=$(node -p 'require("./street/app/villeray/island/version.json").folder')
COPYFILE_DISABLE=1 tar --format ustar -czf map-plateau-5.tar.gz --exclude .DS_Store -C street/public district plots "island/$island" areas/petite-patrie/district areas/le-plateau-mont-royal-1/district areas/le-plateau-mont-royal-2/district
gh release upload map map-plateau-5.tar.gz
```

## Villeray district

The [district viewer](https://montreal3d.org/#overview) uses five generated public assets in public/district. See [Build a neighbourhood](../NEIGHBOURHOOD.md) for geodata, tests and pictures. A fresh export needs the original blocks, the district assets, the three WebP maps in public/paving, all 13 files in public/greenery and the public catalogue. The complete staging area on the mini is runs/chateau/gardens/release. The original runs/public-walk/release only contains the Drolet walk and catalogue. The district source credits are in public/district-sources.txt.

[Look along Drolet](https://montreal3d.org/?q=7473+drolet&view=street&look=along) to inspect the asphalt and sidewalk materials shared by both viewers. The district uses municipal sidewalk outlines and estimates a 10.5 cm rise above the terrain. The cracks and slab joints are illustrative. Run `node paving-walk.cjs https://montreal3d.org` to check texture loading, road contrast, crossing paint and the mobile walk.

The search accepts business names, for example [Huis Clos](https://montreal3d.org/?q=huis+clos). A link with `?shop=<key>` selects an exact survey record. Each storefront card distinguishes estimated designs from signs drawn with a photographic reference. The city survey describes past occupancy. The viewer does not confirm that a business is still open.

## Areas

`app/villeray/areas.json` lists every area, also those that are still being built. The map shows those with `"released": true`, and `AREA=<slug> npm run build` shows that one as well. Release an area once its files are built, its rules pass and its neighbours are built again. `?area=petite-patrie` opens the second one, and a link without `area` opens Villeray. Everything that belongs to a place lies in its own folder under `public`, Villeray's at the root and La Petite-Patrie's in `areas/petite-patrie`, with the same names in both:

| folder | what it holds |
|---|---|
| `district`, `greenery` | the map, streets, homes, lanes, parks, ground, trees and yards |
| `signs` | the sheet of sign faces and where signs hang |
| `around` | the plain city around the area |
| `place` | `zone`, `bixiStations`, `fuelStations`, street works in `summer` and `winter`, and `spots`, places picked by hand |

An area needs its district, streets, forest, ground pictures and surroundings. It does without any other file. Cars, people, sounds and building materials are shared, and the landmarks and Parc Jarry are code that only Villeray downloads (`landmarks/villeray.ts`). Coordinates are metres from the `origin` of the area. `AREA=petite-patrie node --test <file>` reads the files of that area.

All areas stand in one scene, in metres from the origin of the first area, with one renderer and one traffic simulation. At street level, the viewer looks up to nine seconds ahead along the car’s velocity. It asks for the next area within 180 m of the current or predicted position (110 m on a phone). It can release a previous area beyond 520 m (360 m on a phone). The aerial view uses 650 m and 1,100 m, respectively. Phones keep at most two automatically selected areas. See `nextArea` in `neighbours.ts` and `tend` in `scene.ts`. `quarter.ts` puts up everything of one area and takes it down again. `plots.mjs` writes the files of every area but the first in the metres of the first, in `public/plots/<slug>`. Where no area is up, `openCity.ts` draws the light tiles of the island. The address and the header follow whoever crosses a border.

Work beside the drawing has to stop and go on. Long steps are generators that `inTurns` (`breath.ts`) runs, and all of them together get a third of each frame once the page is open. What an area took on the graphics chip is given back by `letGoOf` (`discard.ts`), which leaves alone what another area is still drawn with. three.js frees lists of numbers that two shapes share as soon as one of them goes, so `uploads.ts` counts their users. An area must be out of sight before its parts are disposed of: a part that is drawn once more goes back to the chip and stays there.

What an area draws from its streets depends on a few things over its edge: the other arms of a crossing for the one-way arrows and the tabs below stop signs, bus stops and driveways that a snow bank leaves free, streets and permits for the street works. `node beyond.mjs`, part of the build after `plots.mjs`, collects them from the finished files of the other areas in `district/beyond.bin`, some 13 kB for each area (`beyond.ts` lists what it holds). So a street looks the same whether or not the next area is up. Works stand in the area that has their street. `node --test beyond.test.mjs` compares the signs with one map of the whole city.

## Build another neighbourhood

`app/villeray/areas.json` lists the neighbourhoods: a slug, the name that visitors see, the name in the city's list of [sociological neighbourhoods](https://donnees.montreal.ca/dataset/quartiers-sociologiques) (`quartier`), its boroughs, the middle of the map in EPSG:2950 (`origin`), where a visit begins and the folder of its files (`base`). With an entry there, one command from the repository root (with the Python of `setup.sh`, `.venv/bin/python`) builds everything that the viewer shows of it:

```sh
AREA=petite-patrie python -m neighbourhood.build_area            # all of it
AREA=petite-patrie python -m neighbourhood.build_area --list     # the steps, and which are due
AREA=petite-patrie python -m neighbourhood.build_area roofs      # up to and including one step
AREA=petite-patrie python -m neighbourhood.build_area --whole    # also the steps that ignore what changed
```

It needs numpy, scipy, shapely, pyproj, rasterio, opencv and Pillow in that Python, `uv` for the steps that use geopandas, and `npm ci` done here. La Petite-Patrie takes about 15 minutes on the mini. A step runs again only when its code or a file that it reads has changed. Each says what it wrote and how long it took, and writes its own log to `runs/areas/<slug>/work/log/`. Outputs go to `public/areas/<slug>/`, of which `district/` stays out of git. Inputs and what lies between go to `runs/areas/<slug>/`. Files of the whole city stay in `runs/areas/city/` for the next area.

| Source | How it arrives |
|---|---|
| Boundary, roofs, spot heights, roads, sidewalks, parks, trees, surface, ground and canopy grids | `extract.py`, from the city's portal. Each function there says its rule. |
| Assessment units, establishments, parking signs, cycling network, hydrants, sewers, traffic lights, green lanes | Fetched from the portal by the step that reads them, one file at a time and ten seconds apart |
| Streets, paths, poles, playgrounds, the city around | `gather.py`, from OpenStreetMap |
| Bus lines | `gather.py`, from the STM's timetable. `city_map.py` writes the routes and service calendar to `public/map/buses.bin` and stop times by line to `public/map/times/`. The game uses Montréal dates and the in-game clock. Beyond the calendar it repeats the nearest matching weekday |
| Billboards | `public/ads/places.json`, by hand from OpenStreetMap (`advertising=billboard`), in metres of the map. `billboards.ts` adds more over the shops |
| Chain shops and well-known shops | By hand: `chains.ts` and `emblems.ts` hold their fronts, `chains/` draws their signs (`node chains/print.cjs emblems` for original drawings, `map.sh` for the chain sheets whose source logos stay with their owners). A shop is found by its name in the city's survey, so it gets its front in any area |
| Traffic signs that photos show | `gather.py`, from Mapillary, with a key in `MAPILLARY_KEY`. Without one the area has none of these signs |
| Houses newer than the city's roofs of 2016 | `newer.py`, from OpenStreetMap. Their storeys, and those of what was rebuilt since the survey of 2015, come from the assessment roll |
| Orthophoto of 2018 | By hand, once: `runs/areas/city/sheet-2018.tif`, sheet 31H12 SE of the province (CC BY 4.0) as a tiled file. Never read the JPEG 2000 file itself in a build, it takes 5 GB each time. What lies beyond the sheet is black |
| Drawings of the parking signs | By hand: `runs/areas/city/faces/`, the city's sign catalogue |
| Street works of a summer and a winter day | By hand: `runs/areas/city/works/{summer,winter}/{permits,impacts}.csv` |

Homes that `house_release` draws change the height and walls of those homes and the flower beds beside them, and nothing else on the map. Steps that ignore these do not run again: `build_area` puts the new heights and beds into their last result. `views` in `build_area.py` says what such a step uses of a file.

When one is missing, the build stops and names it. `shops_seen.json` and `boards_seen.json` hold what somebody saw in photos of Villeray. Another area works without them, or keeps its own in `neighbourhood/areas/<slug>/`.

A home without a drawing borrows one by type, width, storeys and year. An area with few drawings of its own borrows from Villeray's too, except those whose parts stand in their own stairs.

`node --test rules.test.mjs` runs the rules of the map (cars that face along the traffic, nobody on a median, nothing standing in anything) in every other area whose files are on the machine. `AREA=<slug> node --test clashes.test.mjs` runs one file of it. Tests about one known house or park run in Villeray only.

Villeray itself was gathered file by file, so the driver refuses it. To see what a change does to it, run one script into a folder of its own, which starts as a copy of `runs/district` (as `work`) and `public`: `BUILD_FOLDER=/tmp/compare python -m neighbourhood.lanes`.

When an area beside Villeray joins the list, Villeray's streets along that edge have to be drawn again. With `AREA=villeray` and `BUILD_FOLDER` set to such a copy, run `beside`, `cycling`, `markings`, `signs`, `street_names`, `widen`, `street_life`, `walking-signals.mjs`, `street_signs`, `bixi` and `share` in that order. `python -m neighbourhood.graft <that copy>/public`, with `BUILD_FOLDER` set to a second copy of what is published, then takes the 30 m along the edge from the new build and leaves everything else as it is published, less what is now the neighbour's. Finish there with `share_places`, `ground`, `around`, `plain_streets`, copy `<first copy>/work/beside.json` to `runs/areas/villeray/work/`, `make-room.mjs`, `sign-faces.mjs` and `first-ground.mjs`. The homes do not change.

A quarter larger than the map (4096 by 3584 m, with 150 m around it) is built as several areas. [`quarters.py`](../neighbourhood/quarters.py) cuts it along its streets, and `quarters.json` keeps the cuts, because the edge of a built area must not move. `python -m neighbourhood.quarters` lists every part of the city, and `uv run --no-project --with geopandas python -m neighbourhood.quarters "Rosemont 1"` (without `PYTHONPATH`) prints its entry for `areas.json`. The map keeps one size because the viewer, its shaders and the grid of heights count on it, and because a phone loads and drops an area as a whole.

### Where two areas meet

Every area follows one rule, in `neighbourhood/seam.py`, so that together they hold each thing of the city once:

1. A thing belongs to the area whose quarter holds its middle: the point itself, the centre of an outline, or half way along a line.
2. When no listed quarter holds its middle but its outline touches one, it belongs to the listed area nearest to its middle. A sidewalk that sticks out over the edge stays whole.
3. Everything else belongs to nobody, and only the light layer of the island draws it.

What hangs on a building goes with it, the fences and things of a back lane go with their lot, and a wire goes with its first pole. A lot of the assessment roll may reach over a street, also one of the next area, so `lanes.py` cuts its fences, weeds and things where any roadway or sidewalk in view lies, and `border.test.mjs` counts what still stands there. A place on a street that no listed quarter holds, such as the lamps on the far side of an outer street, belongs to the nearest listed area.

The quarters meet in the middle of Jean-Talon, Bélanger and Papineau, and a street can only be furnished when both its kerbs are known. So an area is built with 150 m of its neighbours in view and gives their part back at the end:

| Step | What it does |
|---|---|
| `beside` | cuts the outlines and the ground of every listed neighbour within 150 m to `runs/areas/<slug>/beside/`, on the neighbour's own grid, so both have the same height at every node |
| `cycling`, `markings`, `signs`, `street_names`, `ground`, `zone` | read the neighbours' streets with their own |
| `widen` | adds the neighbours' outlines, houses and trees before `street_life` |
| `share`, `share_places` | keep only what is this area's own. What stands across the edge goes to `work/beside.json` |
| `make-room` | keeps its things clear of those across the edge (`runs/areas/<slug>/work/beside.json`, or the file that `ACROSS` names), and leaves those where they are |

Nothing names one area: a third one joins by its entry in `areas.json`. The areas that touch it are then due again, because their `beside` changes.

`node border.mjs` reports what does not fit between every two areas on the machine: things in both files, things on the wrong side, streets that stop, traffic along the edge, heights and ground pictures. `node border.mjs villeray=/tmp/compare/public` takes the files of one of them from elsewhere. `node --test border.test.mjs` holds them to it.
## The rest of the island

Every building, street, park and bridge of the island in one light layer, without photographs. Its tiles are in
`public/island/<hash>/`, out of git: near (512 m), middle (2048 m) and one far file. `/island-look?at=x,z,range,angle,tilt`
shows it alone in development, with `street`, `season=winter`, `hour=21`, `phone` and `detailed=17,32` for the quarters
that have their own map.

```sh
uv venv --python 3.12 runs/areas/island/env
uv pip install --python runs/areas/island/env/bin/python numpy scipy numba shapely rasterio pyogrio geopandas pandas pyproj opencv-python-headless osmium
# Montreal.osm.pbf from download.bbbike.org goes to runs/areas/island/raw/montreal.osm.pbf
for step in elevation openmap "land relief streets" buildings "land trees raised" tiles places report publish; do
  runs/areas/island/env/bin/python -m neighbourhood.island.${=step}
done
```

The first step takes 40 minutes and 1 GB, because it downloads three elevation files for each of 33 boroughs and
municipalities and deletes them. The others take eight minutes together. `places` writes `places.json`, the borough or
municipality of every 64 m, and `streets.bin`, the streets and house numbers that the search knows out there. All goes to
`runs/areas/island/draft` until `publish` moves it to `public/island/<hash>/` and writes that name to
`app/villeray/island/version.json`. Commit that file and copy the folder with it: browsers keep the files for good. `report` counts buildings, measured heights and
what is missing by place. When a neighbourhood joins `areas.json`, run `land relief` and `tiles` again: the light ground
then ends at that neighbourhood's own heights (`ISLAND_AREAS` names another public folder to read them from).

Who draws what is decided at run time by the numbers of the city's quarters, so a neighbourhood that appears only hides
stretches of an index. Bridges are the exception: no neighbourhood has decks of its own, so those of the island always stay.
`openCity.ts` opens and closes the tiles around the viewer, and `furnish.ts` parks cars and lights lamps only where no
neighbourhood does. `tiles.ts` and `shapes.ts` are pure and run in a worker. `looks.ts` holds the materials.

## Loading homes by area

`npm run build` first runs `homes.mjs`, which divides `public/district/facades.bin` into what the viewer downloads. `homes.bin` has where every drawn home stands, its colours, shops and signs, and who borrows whose drawing. `shells/` has walls, panes, balconies, stairs and the parts of the roofs, by blocks of 300 m. `homes/` has the remaining pieces in squares of 160 m, and `patterns.bin` the 200 homes that others borrow most from. `grounds.bin` has the outlines of the parks. The names in both folders carry a hash of the drawings. A home shows its outline until its square arrives. Leave `facades.bin` out of the release.

`first-ground.mjs`, also part of the build, makes `cover-first.webp` and `ground-first.webp` from `cover.webp` and `ground.webp`: the same two maps of the ground, 768 pixels wide. The page shows them until the full ones have come (0.35 MB instead of 4.1 MB on a desktop and 1.6 MB on a phone). Run `node opening.cjs <base> [folder] [names...]` against a local capture build with a desktop budget of 12,000,000 pixels in `film.ts`. It renders the five landmarks at 4320 × 2700 and writes wide and portrait WebPs at two resolutions. It also makes the seven starting point thumbnails. The market uses two camera positions to keep the arch in frame. The default destination is `public/opening`.

### Checking the first drive

Run `node start-walk.cjs http://127.0.0.1:3724` against a static export served on that port. It checks the French menu, credits and English preference, then drives for six seconds in each of two fresh browser sessions. It measures time to two rendered street frames in milliseconds, frames per second, 95th percentile frame time in milliseconds and encoded response bytes in decimal MB. The menu holds the car still until the player chooses a mode.

The desktop viewport is 1440 × 900 at double density. The phone viewport is 390 × 844 at triple density, with touch and a fourfold CPU slowdown. Both use the host graphics chip. Traffic and collisions vary. A loopback test measures browser work without a cellular connection. Check frame pacing, heat, image quality and memory on physical phones too.

The initial district still needs its base geometry, road network and tree inventory. Walls and roofs arrive in 300 m blocks, with the nearest blocks first. At street level a phone draws full blocks out to 260 m and simpler ones out to 900 m. After a block falls another 300 m behind, its geometry can go. The island beyond keeps a coarse outline, with more detailed tiles around the player. The stadium and water load on approach or from above.

## Fuel stations

`python -m neighbourhood.fuel <cache> <assessments.gpkg> <surface.tif> <ground.tif>`, run from the repository root, writes `place/fuelStations.json` in the folder of the area: every open station of the province's register on the map and in the ring around it, with its canopy, shop, pump islands, price sign, entrances and the prices of the day. The cache folder keeps the register and the OpenStreetMap answer. Delete them there to fetch today's. Then run `npm run build`, because the homes are divided without the stations' roofs. `node --test fuel.test.mjs` checks that everything on a forecourt keeps its distance.

`python -m neighbourhood.island.fuel <cache> <montreal.osm.pbf> <property roll.zip> <limits.geojson>` does the same for the rest of the island. It reads the published tiles of the island layer and writes one small file for each square of 512 m with a station or a part of a lot in `public/fuel`, the list of those squares in `app/villeray/island/fuelTiles.json`, and `neighbourhood/island/fuelRegister.json`, which has every open station of the register with how it was placed or why it is missing. `neighbourhood/island/fuelSeen.json` has what was read by eye in aerial pictures, and a reading there wins over every rule. Without `canopy` it only adds what it has, and `islands` without a canopy are open pumps. These files are in the repository, so a new register needs no new island tiles. A station on the ground of a released neighbourhood that its own list lacks is added to that list. After that, run `node plots.mjs` and put the plots in a new release archive. Run it again after the island layer, a released neighbourhood or the list of a neighbourhood changes. `python -m unittest neighbourhood.island.fuel_test` and `node --test islandFuel.test.mjs` check the result.

The page reads the file of a square together with its tile in `island.worker.ts`, where `fuelTile.ts` cuts the station out of the plain buildings. `openCity.ts` draws the stations of a square until a neighbourhood in detail has drawn its own.

## Entrances and ground materials

[View the corner from the sidewalk](https://montreal3d.org/?q=7479+drolet&view=street&look=entrance) or [look into the next garden](https://montreal3d.org/?q=7473+drolet&view=street&look=entrance). The entrance link aims across the setback for addresses with a mapped façade.

The district uses the municipal sidewalk and estimates the wall from the roof edge. The modeller clips the ground between them against streets, sidewalks and neighbouring buildings. It uses the colours in Québec’s 2018 aerial photography to suggest vegetation and paving. On the filmed block, seven frontage segments also have a consistent signal from at least two municipal panorama masks. Shadows, cars and trees obscure many yards. The exact material and joint pattern are estimates. Where the evidence is ambiguous the address selects a stable variation. The 12,234 patches in `greenery/yards.bin` include split polygons and fronts without civic numbers.

The viewer clips each procedural entrance path to the yard and splits triangles along the terrain grid.

From the repository root on the mini, the compiler needs the aerial raster, district, frontages and saved camera poses and masks. Keep these inputs private.

```sh
export PYTHONPATH="$PWD/runs/city-only/lib:$PWD/runs/entries/pysun:$PWD/runs/layers/packages"
runs/align-dec19/env/bin/python -m unittest neighbourhood.test_forecourts
runs/align-dec19/env/bin/python -m neighbourhood.forecourts
cd street
npm run build
node --test forecourts.test.mjs survey-ground.test.mjs
```

Each entry in `app/villeray/ground-materials.json` records a Poly Haven source ID, tile width in metres, colour calibration and relief. The renderer uses the order for finish IDs, with lawn and approach slabs at 8 and 9. To regenerate the WebP files, run `node ground-scans.mjs ../runs/district/forecourts` from `street`. The local folder holds the 1K diffuse JPEGs named by source ID. Credits are in `public/licenses.txt`.

## Trees and gardens

Tap a public tree at close range, or choose **Map layers** and **Identify nearest tree**. Compare a [silver maple](https://montreal3d.org/?tree=134,636) with a [younger maple](https://montreal3d.org/?tree=126,633). The link uses the local stem coordinates in metres. A new survey may move a stem.

The inventory lists 15,011 public trees. Botanical names include cultivars and some genus-only records. The city measured trunk diameters at different dates. We estimate height and crown width. For 6,581 trees, nearby 2015 canopy samples inform the estimates. We skip those samples for later plantings. Crowns can overlap in the survey. The 2018 aerial image suggests where vegetation grew. The shrubs and flowers in 3,125 possible planting strips are illustrative.

The 20 most common species and two named hybrids account for 11,291 trees. We count cultivars with their parent species. The botanical profiles in `app/villeray/forest.ts` describe how the branches spread and which leaves grow on them. The other 3,720 trees use shared shapes. At a distance the renderer simplifies all crowns and keeps each tree’s seasonal colour.

Press Drive to take the nearest parked car. W, A, S and D or the arrow keys drive, the space bar is the handbrake, H the horn and E gets in and out. On foot, E beside a bicycle rack or a BIXI dock takes a bike, which is left anywhere with E. V changes the camera, C looks back and P pauses. A PS5 or Xbox controller works in Chrome, Edge, Firefox and Safari once one of its buttons is pressed: R2 and L2 drive, the left stick steers, the right one looks around, cross or circle is the handbrake, triangle gets in and out, R1 changes the camera, R3 looks back, L3 is the horn and Options pauses. How fast the camera turns in the hand, and whether up is down, is chosen while paused, with the arrows of the controller or a click. On a phone, slide a thumb on the pad to steer. M, or the touchpad of a PS5 controller, opens a map of the island. N turns the sound off and on. How the sounds are made is in [sounds/README.md](sounds/README.md). Run `node drive-walk.cjs https://montreal3d.org` after a change to `app/villeray/driving`. `node drive-pad.cjs` does the same with a made-up controller.

`app/villeray/signPosts.ts` hangs the street signs. `python -m neighbourhood.street_signs FOLDER` writes `public/signs/wayside.bin` (road signs seen in photos, lines at bus stops), then `node sign-faces.mjs FOLDER` draws every face on `public/signs/faces.webp`. Run the second again when a street name, a stop or a bus line changes; `node --test signs.test.mjs` says when a face is missing.

`node ads/print.cjs` draws the advertisements of bus shelters and billboards from `ads/drawings.cjs`. Every shop in them is made up.

While someone plays, `app/villeray/bustle` fills the streets around them with traffic, cyclists and people. `npm test bustle bustleLights bustleWalks bustleGame` watches them for some minutes. Every car can be pushed and dented, and crashes break its parts until it no longer runs (`node --test faults.test.mjs`); the pause card repairs the one being driven, and all are whole again when the game ends. `node --test crash.test.mjs` checks the crashes. `neighbourhood/moves_bake.py` makes their movements, and `people_bake.py` and `people_sheet.sh` make `public/people` from the Rocketbox avatars.

[Start a walk at Parc Jarry in autumn](https://montreal3d.org/?q=pique+nique+jarry&view=street&season=autumn). Use the season icon beside Search to change the scene without moving the camera. Links accept `season=spring`, `summer` (default), `autumn` or `winter`. The colours, sun angle and snow cover are artistic presets. The separate guided walk has fixed materials. Run `node seasons-walk.cjs https://montreal3d.org` from the street directory to check all four views and the façade tour.

Rebuild after changing the district or façade geometry. On the mini, run these commands from the repository root before the Next.js build. Records are joined to the trees of the district file by their order, so keep the inventory and district files together and correct both at once with the last command. It moves what the sources put on asphalt, in a lane or inside a building to the place the city's record describes, or the nearest free ground, and changes nothing when run again. Its folder keeps the city's tree list, 104 MB, fetched when absent. `street_life` runs the same step at its end.

```sh
export PYTHONPATH="$PWD/runs/city-only/lib"
runs/align-dec19/env/bin/python -m unittest neighbourhood.test_forest
runs/align-dec19/env/bin/python -m neighbourhood.forest
runs/align-dec19/env/bin/python -m neighbourhood.clear_ways runs/city
```

Run `node forest-walk.cjs https://montreal3d.org` from street with the browser settings below. Check the two tree cards and [Parc Jarry](https://montreal3d.org/?q=pique+nique+jarry) after publication.

## Things standing inside each other

```sh
node clashes.mjs                      # how many pairs overlap, by class
node clashes.mjs "car x gallery" 5    # five examples of one class, with links
node clashes.mjs traffic              # what a car, a truck and a bus touch in every lane and turn
npm test clashes clashesDriven clashesGrown   # fails when a class grows past its ceiling
npm test panes                        # what stands in the windows and doors, by `clashes/panes.mjs`
```

The audit in `clashes/` turns the published map into boxes and bars (homes with their stairs, balconies and plants, the galleries behind them, trees, posts, wires, fences, cars, bins, park furniture, awnings, fuel stations, landmarks, street works) and lists every pair deeper in each other than `allowed` in `clashes/audit.mjs` lets them be. It reads what `homes.mjs` wrote, so run that first. It measures from the ground and needs no browser. Crowns against walls and the swept path of moving traffic have tests of their own. Shop terraces and snow banks ask the page's lists for room when they are placed (`stands.test.mjs`), and the parts inside a car model are not checked except for the seat of its driver (`onfoot.test.mjs`).

What gives way, in this order:

- `homes.mjs` keeps stairs, balconies and porches on their own lot (`withinLot.ts`), opens railings where steps go through them (`stairways.ts`) and mirrors a borrowed home where that leaves its neighbour freer.
- `joinery.ts` ends a stair that would hang above falling ground on stones that lead down to it.
- `withinLot.ts` ends the edge of a roof with its wall, so that two roofs in a row do not share a strip.
- `masonry.ts` hangs no gallery where another home shows its street front.
- `typical.ts` draws one front on each stretch of wall. Where two addresses share one, the home drawn from photos or the wider front keeps it, and the other ends there.
- `openings.ts` cuts corner stones, bands, panels and cornices around the windows and doors they run into, brings a band from the front of a bay back to the wall behind it, and puts a downspout beside the glass. `homes.mjs` applies it to every drawing, so a home needs no new one.
- `craft.ts` ends sills and lintels where the wall beside their opening ends (`bearing`).
- `make-room.mjs` runs right after `homes.mjs` in the build. It reads what the neighbours have along the edge by itself, and stops when that file is missing beside a built neighbour. It moves shelters, poles, yard trees, lane things, parked cars and bins to the nearest free place on the same kind of ground (a shelter first looks for one wholly on the sidewalk), leaves out parked cars that a turning truck or bus would hit, cuts fences, hedges and flower beds, and leaves out what finds no place. A tree beside a wall gets a lean and a narrower crown (`besideWalls` in `forest.bin`), while its trunk stays where the city measured it. It rewrites `public/district/{streetlife,lanes}.bin` and `public/greenery/{yard-trees,forest}.bin`, and a second run changes nothing. To place everything afresh, first write these files again from `neighbourhood/`.

## Municipal façade tour

[Tour De Chateaubriand](https://montreal3d.org/?facades=47) visits the drawn homes. The first 46 stops cover Saint-Denis and Henri-Julien. The next 53 cover both sides of the De Chateaubriand study. The next 61 are De Lorimier, Casgrain and Papineau. The next 15 are single buildings from the block survey. The last 79 are on Boyer, Saint-Hubert, De Gaspé and Lajeunesse. These groups are drawn by the [house reader](../neighbourhood/house_reader.md). The arrows visit each address. Add `model=base` to the link to see the procedural façades from the same camera. Closing the tour leaves you in the street with the reconstructed façades visible. Some entrances, floors and stairs are missing. The two joined fronts share a simplified roof outline in both views.

From the repository root, use the Python environment in [the transfer notes](../neighbourhood/transfer.md). Run `python -m neighbourhood.kit_triplex_trial --select` to reproduce the selected drawings and `python -m neighbourhood.kit_public` to write `street/public/district/facades.bin` and update the credits. Then run the [avenue export and release](../neighbourhood/avenue.md) to include De Chateaubriand. For the house-reader buildings, run `python -m neighbourhood.house_trim` on each reader run to list its [extra pieces](../neighbourhood/house_trim.md) and `python -m neighbourhood.house_inset` to find its [recesses](../neighbourhood/house_inset.md) and `python -m neighbourhood.house_site` to read its [roof, steps and front yard](../neighbourhood/house_site.md) and `python -m neighbourhood.house_depth <root> --images <panoramas>` to check its set-back walls, then `python -m neighbourhood.house_release runs/reader/new runs/reader/c runs/reader/u runs/reader/recess runs/reader/single runs/reader/streets2`. It replaces only those addresses and leaves out homes the photos mostly miss. Then run `python -m neighbourhood.home_heights`, `python -m neighbourhood.side_walls` and `python -m neighbourhood.house_facts` with the same folders to give the other homes their own height, side walls and brick, and `house_release` once more. Keep the committed `forest.bin`: regenerating it drops garden beds on De Chateaubriand. The exporter verifies the signatures and includes geometry and colours only. It centres each wall on its mapped span and compresses deep recesses to clear the municipal shell. The renderer fits the entry paths to terrain. Keep the local review photos and survey notes outside staging.

Run `node facade-walk.cjs https://montreal3d.org` from street with the browser environment below to verify the route. Preserve all five district files and the catalogue when staging. The eight-stop photo study has its own deployment.

## District performance check

Serve the static export locally on a free port. From street, run the benchmark with Playwright and a matching Chromium. The mini has a global Playwright installation. CHROMIUM selects the installed headless shell. Omit METAL on other platforms and compare runs on the same renderer.

```sh
export NODE_PATH="$(npm root -g)"
export CHROMIUM="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell"
results="../runs/district/mobile/$(date +%s)"
mkdir -p "$results"
METAL=1 node district-benchmark.cjs http://127.0.0.1:3169 "$results" 48 >"$results/metrics.jsonl"
```

Each 390 × 844 viewport starts in a fresh browser context. The script saves the initial view and measures alternating zoom steps after six warmup frames. The first draw can be a shadow pass. Memory covers the V8 heap and backing stores after forced garbage collection. GPU memory, Safari behaviour and performance on physical phones require separate measurement. MAX_RETAINED_MIB sets an optional cap across all four cases.

## Surfaces that fight for the same pixels

Two surfaces in one plane, or closer together than the depths can tell apart, flicker as the camera moves. `seams.cjs` looks for them in a finished build that is being served:

```sh
export NODE_PATH="$(npm root -g)"
VIEWS=120 SWAPS=1 SHOTS=60 node seams.cjs http://127.0.0.1:3917/ /tmp/seams
SEASON=winter DRIVE=1 KIND=phone VIEWS=45 node seams.cjs http://127.0.0.1:3917/ /tmp/seams-winter
```

It draws the same frozen moment twice with a near plane that differs by about one percent. Nothing in the picture may change, so every pixel that does is a fight, and the end lists which shapes fight with which, how far apart they are and from where to look. `SWAPS=1` also turns the order of drawing around, to find what lies at exactly the same depth. The settings are at the top of the file. `node --test seams.test.mjs apart.test.mjs unstack.test.mjs folds.test.mjs depths.test.mjs` checks the shapes themselves without a browser.

What keeps them apart: [`depths.ts`](app/villeray/depths.ts) counts depths down in floating point where the browser can, [`apart.ts`](app/villeray/apart.ts) gives walls, roofs and openings of neighbouring volumes planes of their own, [`unstack.ts`](app/villeray/unstack.ts) does the same for faces of a modelled building, and [`folds.ts`](app/villeray/folds.ts) raises painted bands over the bends of the ground. A shader that reads a depth, or a direction out of a shadow matrix, has to ask `USE_REVERSED_DEPTH_BUFFER` which way depths run.

## Street detail in the district

[7413 Drolet](https://montreal3d.org/?q=7413+drolet&view=street) opens at walking height. Every detailed home comes from city photos through the [house reader](../neighbourhood/vision_reading.md) and lives in `public/district/facades.bin`. `neighbourhood/house_release.py` adds a street to it.

Drag to pan, pinch or scroll to zoom around a point, and twist or right-drag to rotate. Slide two fingers up to tilt toward the horizon or down to return to an overhead view. The compass resets north. Run `node map-walk.cjs http://127.0.0.1:3169` with the Playwright environment above to exercise a served export.

### Drolet entrance fit

From the repo root, use the local survey Python environment with NumPy and Shapely. The fit reads runs/opposite, runs/lidar and the district and plan JSON files. The registry links the two Blender exports to reverse-city.glb and reverse.glb. Keep the input data and working files private.

```sh
fit=runs/district/navigation/fit
python row/porch.py "$fit"
for model in city phone; do
  blender -b --factory-startup -t 3 --python-exit-code 1 -P row/opposite_mesh.py -- "$fit/$model.json" "$fit/$model.glb"
done
```

After the web build, stage only the blocks named in app/route-data.json and app/villeray/captures.json. Earlier survey binaries can remain in the export directory.

## The zone built in detail

Blue light marks the outer edge of the detailed neighbourhoods. You can walk or drive through it. The overhead view and the city map show the same outline. Where two neighbourhoods overlap, the street stays open without a crossing notice.

`public/place/zone.json` holds its name and outline, by which the page tells where someone is and which areas to bring up. After the map grows, run `python -m neighbourhood.zone <name>` from the repository root (it needs numpy and shapely, and reads `public/district/district.bin` and `public/around/around.bin`). Then run `python -m neighbourhood.plain_streets <folder with roads.json>` in the Python environment of the transfer notes: it writes the sidewalks, roadways and centre lines outside that outline to `public/around/streets.bin`.
