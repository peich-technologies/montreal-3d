# Build a neighbourhood

This is the whole path for one neighbourhood, written for you and for the Claude Code that helps you. The commands use Outremont. Replace `outremont` for another place.

You end with a pull request. Xavier checks the edges, joins it to the map and publishes it.

## 1. What you need

| | |
| --- | --- |
| Computer | A Mac with Apple silicon and 16 GB of memory. Ubuntu 24.04 on x86 works for everything but reading and judging homes (see section 8). Windows is not |
| Disk | At least 20 GB free for the build and one batch at a time. City files and the build take about 3 GB, packages 1.5 GB, a batch of 260 homes 2.5 GB. All photos of a neighbourhood come to 15 to 40 GB, and those of a finished batch can go |
| Programs | `brew install uv node git gh`, and [Claude Code](https://claude.com/claude-code) |
| Claude | Your own subscription. Run `claude auth login` once |
| GitHub | `gh auth login`, with the account that Xavier invited |
| Mapillary | A free account. On [the developer page](https://www.mapillary.com/dashboard/developers) register an application (any name, any website, only "read") and copy its *client token* |
| From Xavier | One archive, `outremont-handover.zip`. It holds the area's cut of the 2018 orthophoto (the original sheet is a 1.9 GB file that takes 5 GB of memory to read), the drawings of the parking signs, two days of street works, worked examples for the reader and the built files of the areas next door |

```sh
gh repo clone <repo> montreal3d && cd montreal3d
echo 'MAPILLARY_KEY=<your client token>' > .env
AREA=outremont ./setup.sh ~/Downloads/outremont-handover.zip
```

Type the `.env` line yourself, in your own terminal, so that the key never stands in a chat. Git ignores the file. Setup ends with a check that you can repeat at any time:

```sh
AREA=outremont .venv/bin/python -m neighbourhood.ready
```

It lists what is there and what is missing by stage. You can build once the `build` stage is complete. Do not build before the Mapillary key is there: the build keeps an empty list of traffic signs without it. (If that happened, delete `runs/areas/outremont/work/street/features.json` and build again.)

## 2. Claim it

One neighbourhood, one person. `neighbourhood/claims.json` holds the claims:

```json
"outremont": { "by": "your GitHub name", "since": "2026-12-26" }
```

If it is free, add yours in a small pull request before you start. If it already carries your name, go on. The area also needs an entry in `street/app/villeray/areas.json`. When it lacks one, `.venv/bin/python -m neighbourhood.quarters "<name>"` prints it. Never change the `origin` of an area that exists.

Work on a branch named after the area: `git switch -c outremont`.

## 3. Build it from open data

```sh
AREA=outremont .venv/bin/python -m neighbourhood.build_area --list    # the steps
AREA=outremont .venv/bin/python -m neighbourhood.build_area           # all of them
```

The first run downloads about 1 GB from donnees.montreal.ca, the STM, OpenStreetMap and others. It asks the city for one file every ten seconds, so give it an hour in the background and leave that pace alone (it took 35 minutes on a Mac mini, download included). A step runs again only when its code or its input changed. Every step writes a log in `runs/areas/outremont/work/log/`.

Steps that do not wait for each other run at the same time. On a computer that has other work to do, give the build less: `BUILD_JOBS=2` for two processes instead of all, `BUILD_MEMORY=8` for eight gigabytes instead of twelve. If you change what a step reads or writes, say so in `neighbourhood/build_area.py`. On Linux, `AREA=outremont .venv/bin/python -m neighbourhood.opened` lists what a step opens without saying so.

Look at it:

```sh
(cd street && AREA=outremont npm run build && python3 -m http.server 3170 --bind 127.0.0.1 --directory out)
```

(without `AREA` it prepares Villeray) and open `http://127.0.0.1:3170/?area=outremont`. For pictures without a window, `views.cjs` photographs any link of the built map. An address, a business or a park can be searched with `q`, and `at=<x>,<z>,<metres up>,<heading>` stands anywhere:

```sh
(cd street && AREA=outremont node views.cjs ../runs/views all "#overview" bernard "q=1200+bernard&view=street")
```

The site shows the released areas beside yours. One whose files are not on your machine is left out of a build with `AREA`, which says so.

Every home stands at its real place and height, with a borrowed front.

## 4. Hold it to the rules

```sh
cd street
node --test rules.test.mjs
node border.mjs
node --test border.test.mjs
```

`rules.test.mjs` goes through every built neighbourhood on your machine, except Villeray, and skips one that is not built: check that yours is not skipped. For one file of it, `AREA=outremont node --test clashes.test.mjs`. It holds the map to its rules: cars face along the traffic, nobody waits on the road, nothing stands inside anything. A new neighbourhood breaks some of them the first time. Sort the failures before you touch anything:

1. **The rule counts on the size or the features of Villeray.** Make the rule follow the size of the area, or ask for the feature only where the city has it. Do not lower a number until it passes.
2. **The city's data differs here.** Make the step that reads it cope, for every area.
3. **The map is wrong.** Repair the step or the viewer rule that placed the thing. Write a failing test first.

La Petite-Patrie has to pass as before, because the same code draws it.

**What is known about Outremont.** A build from a clean clone on 26 December 2026, without a Mapillary key and before any home was read, passed all rules but these. La Petite-Patrie passed them all.

| Rule | What it said |
| --- | --- |
| `clashes`: vehicles find their way free | Back lanes run through buildings 1247 (2.8 m deep), 2193, 2160 and 492 and through 195 chemin de la Côte-Sainte-Catherine. Lamps and bollards stand in lanes and turns |
| `clashes`: what is settled stays settled | 8 posts of galleries in poles, at most 3 allowed |
| `bustle`: a walking signal for everyone who crosses | 3 crossings have none facing them |
| `bustle`: nobody steps onto the road against the signal | 13 of 80 set out late |
| `bustle`: everyone sets out with the white figure | only 15 set out, the rule wants more |
| `bustle`: a child holds a hand | no child near the place that it looks at |
| `bustle`: a car waits at a door; sidewalks laid out one at a time | the example place does not fit Outremont |
| `stations`: a station stops a car only in its season | the example station does not fit Outremont |

The first three rows look like faults of the map. The others probably count on Villeray's size or streets, but find out before you change a rule.

`border.mjs` lists 3 buildings, 1 road piece, 2 racks and a few signs that both files hold, and the ground differs by up to 1.25 m. La Petite-Patrie was built before Outremont was a neighbour and gives up its share at its next build, which is Xavier's part. `border.test.mjs` therefore fails three times for this edge until then. Anything beyond that list is yours.

Also different here: the city lists 3 public trees, so nearly all trees come from the crowns of the 2015 laser survey. The slope of the mountain is steeper than anything in Villeray. 2,807 of the 3,063 homes have a photo that may show them, nearly all from panoramas of 2023 to 2025. Nobody has checked yet whether a tree or a car stands between.

`npm test` in `street` runs everything, several files at once (`TEST_JOBS=2 npm test` for fewer). `npm test clashes zone` runs two files. In a fresh clone `trial.test.mjs` and one test about "measured and filled bays" fail because they read private files of the pilot street.

The Python tests run one file at a time: `.venv/bin/python -m unittest neighbourhood.seam_test`. Those of the pilot street read private downloads and end with `No such file` in a fresh clone. For a file that you change, compare the result before and after.

## 5. Photos and reading

Homes are read in batches of about 400, whole streets together.

```sh
export AREA=outremont
.venv/bin/python -m neighbourhood.batch list           # all photos near homes, and the batches b01, b02...
.venv/bin/python -m neighbourhood.batch photos b01     # download them and straighten each front
.venv/bin/python -m neighbourhood.batch read b01       # Claude reads every home
.venv/bin/python -m neighbourhood.batch check b01      # which readings hold, and sheets to look at
.venv/bin/python -m neighbourhood.batch report b01     # REPORT.md
```

Do one batch to the end of section 6 before you start the second. `photos` and `read` run for a long time (the reading of 260 homes took about 50 minutes), so start them in the background with a log. Every command goes on where it stopped.

**What it uses.** The first batch of La Petite-Patrie, 260 homes with `claude-sonnet-5-6`, took 1,253 requests, 17.2 million tokens in (8 million of them from the cache) and 3 million out. For 1,000 homes that makes about 66 million in and 11.5 million out, $262 at list price. On the largest plan (Max 20x) it was about 9% of a week per 1,000 homes. Outremont has 3,063 homes in 8 batches, 2,807 of them with a photo, so count on 185 million in, 32 million out and about a quarter of such a week, plus a sixth for judging. A smaller plan has several times less room, so expect to spread the batches over weeks. The report of a batch shows the share of your week at its first and last request. When the plan is empty the command stops and says so. Run it again when the plan has room. Leave the model as it is, so that all neighbourhoods are read alike.

**What to look at.** `check` prints the reasons that hold homes back, for the whole batch. It also takes 40 homes by lot and draws their readings on their photos, eight to a sheet. Open all five sheets. A reason above 3% of the batch, or the same fault on two of the 40, is a fault of the method: find its class, write a test, repair the shared code. A home that is held back keeps its borrowed front, and that is fine.

## 6. Drawing and judging

```sh
.venv/bin/python -m neighbourhood.batch draw            # every checked batch goes on the map
.venv/bin/python -m neighbourhood.batch pictures b01    # each drawn home, photographed on the map
.venv/bin/python -m neighbourhood.batch judge b01       # Claude compares photo and drawing, twice
.venv/bin/python -m neighbourhood.batch draw            # again, without the refused homes
```

Judging adds about a sixth to the tokens. It writes sheets with photo and drawing side by side, the refused ones first. Look at them yourself too. After you repaired a class of faults, `batch retry b01` lets the refused homes of the batch try again: `draw`, `pictures`, `judge`, `draw`. Only drawings that changed are judged anew. Then run section 4 again.

## 7. Send it

What travels where:

| | Where | Size |
| --- | --- | --- |
| Code, tests, `areas.json`, `claims.json`, an entry in LEARNINGS.md | git | small |
| `street/public/areas/outremont/` without `district/`: ground pictures, surroundings, trees, signs, place, credits | git | 4 to 7 MB |
| `district/` of the area and all readings | a file on a GitHub release of this private repository | 15 to 30 MB |
| Photos, downloads, `runs/` | nowhere, they stay with you | |

Commit the small public files once, at the end. Every version stays in the history for good.

```sh
git push -u origin outremont
gh pr create
AREA=outremont .venv/bin/python -m neighbourhood.handover results outremont-results.zip
gh release create outremont-1 outremont-results.zip --prerelease --title "Outremont, first delivery" --notes "For pull request #<number>"
```

The pull request says: homes in the area, homes drawn from photos, what the rules still report and why, what you changed in shared code, tokens used. Then drag six pictures of the map into it on the GitHub page. Pictures belong there, never in git.

**The edges.** Everything belongs to the area that holds its middle, which `neighbourhood/seam.py` decides, so two neighbours never draw the same tree. Your build reads 150 m of the areas next door and leaves that part out at the end. Do not rebuild or send the neighbours. After the merge Xavier unpacks your results, builds the areas beside yours again and runs `border.mjs` on both sides.

## 8. On Linux, or in a Claude Code cloud session

`setup.sh` knows Ubuntu 24.04 on x86_64. It takes the torch without graphics card support, installs fonts for the street signs and uses Chrome where `CHROMIUM` or `CHROME_PATH` names it. Parc-Extension was the first area built there, on 26 December 2026. The packages, the fonts of the signs, the build, the site and the rules all work. What was in the way came from the network:

| Host | What it does to a cloud session | What happens now |
| --- | --- | --- |
| `overpass-api.de` | Resets every connection | The build asks OpenStreetMap France and overpass.private.coffee next, and leaves each of them alone for as long as it says, also in the next step (`neighbourhood/openmap.py`). One asked for twelve hours |
| `web.archive.org` | Resets every connection. It holds the three dated lists of BIXI stations | They have to come in an archive, to `runs/areas/<slug>/work/street/bixi/`. Put them there before the build |
| `montreal3d.com` | Refuses a file now and then (403), as it takes the session for a robot | `setup.sh` goes on and names what is missing. Run it again later. Only radio logos were missing |

Node 22, which comes with such a session, prints test results in another form when nobody looks. Write `--test-reporter=spec` to read what failed.

A cloud session has 30 GB of disk, no graphics chip and a list of hosts that it may reach. One neighbourhood takes about 9 GB there: 1.5 of packages, 3.5 of city files and the build, 0.6 of archives and 2.5 for one batch of photos. Add these hosts to the environment and keep the default list ticked:

```text
donnees.montreal.ca
spectrum.montreal.ca
overpass-api.de
overpass.openstreetmap.fr
overpass.private.coffee
www.stm.info
tiles.maps.eox.at
web.archive.org
regieessencequebec.ca
montreal3d.com
*.pytorch.org
graph.mapillary.com
tiles.mapillary.com
*.fbcdn.net
```

The last three are for Mapillary. `npm`, PyPI, Ubuntu, GitHub and `*.amazonaws.com` (terrain) are on the default list.

**The archives** come from a release of this private repository, once Xavier has put them there. `city.zip` (about 410 MB) is the open data of the whole city, so that no session asks the city for it again. `gh release` may be refused in a cloud session, where only the REST part of GitHub answers, so take them by number:

```sh
gh api repos/<owner>/<repo>/releases --jq '.[].assets[] | "\(.id) \(.name)"'
gh api repos/<owner>/<repo>/releases/assets/<id> -H "Accept: application/octet-stream" > city.zip
AREA=outremont ./setup.sh outremont-handover.zip city.zip
rm outremont-handover.zip city.zip
```

These lines can be the setup script of the environment, which is kept for later sessions when it ends within five minutes. The environment's variables are not set while it runs, so write `AREA` in it. The Mapillary key goes into the variables of the environment as `MAPILLARY_KEY`. Whoever uses the environment can read it, so do not share the environment.

Start a build in the background with a log, since a command may run for ten minutes at most. Building and the rules need no graphics chip. The processor draws the pictures of the map there: the same picture, at half the size, in about five minutes each (tried on a Mac with the graphics chip switched off). That is fine for a few views and far too slow for `batch pictures`, so draw, photograph and judge the homes on a Mac. Straightening photos also runs on the processor there, and nobody has timed it. Read the homes on your own computer, where `claude` is signed in with your subscription.

## Never

- **Repair one address.** No list of exceptions, no coordinates typed in by hand. If a building is wrong, its class is wrong.
- **Put photos in git**, in a pull request or in a public place: not the Mapillary photos, not the straightened fronts, and no photo that you or anyone took privately. Drawings made from them are fine, with the credit that the build writes.
- **Put a key or a password in git**, in a prompt or in a log.
- **Publish the site or push to `main`.** Xavier does both.
- **Ask donnees.montreal.ca faster** than one file every ten seconds.
- Skip or delete a test because it fails.

## When something is missing

| Message | What to do |
| --- | --- |
| `... is missing` or `needs ..., which no step makes` | Run the check of section 1. Most often the archive is not unpacked |
| `No Mapillary key` | `.env` in the root of the repository, one line, `MAPILLARY_KEY=...` |
| `The Claude plan has nothing left for now` | Wait, then repeat the same command |
| `The disk is nearly full` | Delete `photos/` of a batch that is drawn and judged |
| The computer crawls | One heavy step at a time. Close the browser that shows the map |
