# Montréal 3D project map

## Next neighbourhood · Le Plateau-Mont-Royal

Treat [both parts of the Plateau](BACKLOG.md#plateau) as one place for visitors. Resume from the [1,916 reviewed façade drawings](docs/plateau-facades.md) and finish a walk from métro Mont-Royal across avenue du Mont-Royal to a residential block and Parc La Fontaine. Use the walk to check the join between the parts, shopfronts, stairs, park paths and phone performance before repeating the work across the neighbourhood, including Mile End.

## Fix the algorithm, then measure transfer

Each surprising building is a test case. Identify the cause, change a reusable rule, regenerate from municipal inputs and compare across the full cohort. Freeze the method before testing another street. Record failures and coverage in the [experiment log](LEARNINGS.md). The [repository instructions](AGENTS.md) apply this rule to future sessions.

| Current project | Deliverable |
| --- | --- |
| Independent inputs | Separate source surveys, camera selection and projection from reviewed drawings. |
| Architectural inference | Infer competing layouts from geometry and multiple photographs without per-address overrides. |
| Visual evaluation | Render from the working cameras, compare alternatives and score a reserved camera after selection. |
| Transfer benchmark | Run the same frozen code on an unfamiliar street, including difficult or missing views. |

**AI architect, 21 December 2026.** [The 91-frontage comparison](LEARNINGS.md#architect-transfer) covers De Chateaubriand, Casgrain and an independent Papineau test. All three are now development streets. AI captured balcony and door counts more often. Geometric agreement still trails the previous automatic method. Next, distinguish a balcony door beside a window from a sliding door and separate private platforms from street entrances. Keep another block unseen.

[The initial transfer study](LEARNINGS.md#automatic-reconstruction) documents why preserving each mapped wall matters. The longest-wall rule omitted 38.2% of mapped segment length on Casgrain.

**Public baseline.** [Walk the 53 De Chateaubriand fronts](https://montreal3d.org/?facades=47) and see the [results and limits](neighbourhood/avenue.md). The inventory below records the starting point. The even side still needs a sidewalk conflict check.

This is a proposed order of work. The [backlog](BACKLOG.md) tracks specific experiments. The [viewer guide](street/README.md) covers builds and releases.

## Baseline before the first round

At source revision `761edc7`, the [scene](street/app/villeray/scene.ts) can draw the same street in several ways. The route a façade takes determines which improvements reach it.

| Route | What we have | Where it stops |
| --- | --- | --- |
| [District model](street/app/villeray/model.ts) | 4,128 municipal roof outlines in Villeray. Most façades rely on rules. For example, the wall width sets the number of bays and an address seed picks the door side. | A plausible row of windows can bear little resemblance to the photo. |
| [Rue Drolet](LEARNINGS.md#drolet-rebuild) | One block drawn from city photos and compared with the filmed models. | The film models are private reference data and no longer ship. |
| [Fitted public drawings](neighbourhood/kit_public.py) | All 46 drawings bind to the local public map, 40 on Saint-Denis and six on Henri-Julien. | These are drafts. The exporter squeezes deep recesses to fit in front of solid walls. |
| [Four-street study](neighbourhood/block_trial.md) | 193 fronts with photo-based wall colours, including 146 with photo-based opening layouts. | The study loads a separate set of observations. The default map does not automatically inherit them. |
| [AI architectural review](neighbourhood/architect.md) | 11 development cases and 42 more drawings on De Chateaubriand, each of the latter checked against a reserved view. | These drawings live in the research files. The same reviewer drew and judged them. |

The studies overlap. A roof may span several homes, and a single address may have several wall faces. Adding these counts would overstate coverage.

## Two checks that change the priorities

**One street is close to a useful release.** I matched the keys in [the first 11 drawings](neighbourhood/block_architect.json) and [the other 42](neighbourhood/block_avenue.json) to the street and first civic number in the local district file. There are 52 single matches. At 7359–7363 the map has two faces, 3.30 m and 4.27 m wide, with recorded setbacks of 3.53 m and 5.30 m. Four other addresses use projected wall positions. A name match only locates a candidate. Check the wall edges before scaling a drawing to fit.

**One kind of entrance path still misses the sidewalk.** The [exporter](neighbourhood/kit_public.py) identifies paths ending 4.80 m out. The [renderer](street/app/villeray/facades.ts) adds 21 cm for the façade and adjusts the path height. All 18 explicit paths therefore end 5.01 m from the mapped wall line. The [test](street/facades.test.mjs) checks height at that point. It never asks whether the sidewalk starts there.

I measured each rendered slab along its centreline to the first mapped sidewalk edge, using the Three.js instance transforms and the district walk polygons. With a proposed 25 cm review threshold, **12 extend onto the sidewalk, two stop short and four fall within tolerance**. The median absolute difference is 43 cm. These are geometry checks on Saint-Denis and Henri-Julien, separate from the filmed Drolet block. They say nothing about the accuracy of the city's sidewalk survey or whether an overlap is visible from above.

Local inputs for both checks were `street/public/district/district.bin` and `facades.bin`, with SHA-256 prefixes `e01c13522746` and `584bfa6a8942`. The build products live outside Git.

## First parallel round

Start by saving the current map views and agreeing on the list of wall segments. Keep the research drawings frozen. Each worker has a separate deliverable.

| Owner | Project and boundary | What would count as done |
| --- | --- | --- |
| Agent 1 | **Bring the research into the map.** Read the two drawing formats under `neighbourhood/`. Export a candidate file alongside the public data. | A report accounts for 53/53 fronts as ready, partial or held back, with reasons. Record roof, address, span, source version and what was observed or inferred per feature. Preserve both wall planes where necessary. Keep photos private. |
| Agent 2 | **Connect entrances to the street.** Work in the viewer's façade geometry and tests. Start with the 18 paths. | Test the actual mesh at the door, landing, last step and both path corners against the sidewalk and terrain. Explain every exception. Check narrow yards and sloping corners. Replay filmed and procedural entrances to catch regressions. |
| Agent 3 | **Judge the result independently.** Own private comparisons and scoring, with no edits to the generator. | Save matched-camera views of the current viewer. Score the candidate in random A/B order after it freezes. Report missing and extra doors separately from windows, stair direction, landing access, balcony corners and unjudgeable details. Reserve a fresh block and disjoint panorama IDs before tuning. |
| Lead | **Build the walk and decide what ships.** Own scene integration, staging and the release manifest. | Compare at the same locations in a desktop browser and at phone width. Check that no wall is drawn twice, stronger surveyed detail survives and all 46 existing drawings still bind. Keep the last working bundle available. |

The exporter and path work can start together. The reviewer can prepare the baseline immediately. Only the final comparison needs the combined build. The first deliverable is a private walk with a list of rejected changes. Public releases contain approved geometry, materials and credits only.

**Release rule.** Check each component against the evidence. A verified brick colour can ship while a doubtful stair stays simple. Block any change that creates a known access error, hides a previously correct door or places a wall on the wrong lot. Record wins, losses, ties and obscured views across the entire stretch. A view used to choose a revision becomes development evidence. Test transfer on the fresh block.

## Projects after the first walk

I’d run camera alignment, automatic drawings and daylight in parallel next. The first two determine how much of the city we can reconstruct. The lighting experiment can use the existing geometry immediately.

| Project | First experiment | Decision it unlocks |
| --- | --- | --- |
| **Camera alignment and visibility** | Revisit [Berri](neighbourhood/block_projection.md). Separate camera drift, wrong wall assignment and occlusion. Try another municipal angle before requesting a clip. Count usable pairs and independent checks gained per panorama. | Which streets can we build from city images alone? |
| **Automatic architectural drawings** | Extend the [first drawing experiment](neighbourhood/kit_drawing_batch.py). Compare a rules-only draft, an AI reading of the original photos and an AI review of the draft. Check bay counts and door types before fitting metric dimensions. Route ambiguous cases to an independent reviewer. | How often does direct photo interpretation correct a draft, how often does it introduce an error and what does each accepted correction cost? |
| **Architectural parts** | Compare the [catalogue](row/CATALOGUE.md) with recurring errors. Fit a shared landing with paired doors, then a recessed stair bay. Let supports and side returns constrain depth. Measure success on other buildings. | Which missing shapes deserve a reusable parametric part? Which existing parts simply need better placement? |
| **Materials and daylight** | Keep geometry fixed. Compare brick scale and mortar, dark ironwork and glass with a separate layer for blinds. Move the camera and change the Montréal sun angle. Check reflections, contact shadows and phone frame time. | Which visual gains survive a walk, changing seasons and low light? |
| **Gardens and the public street** | Use the [existing ground finishes](street/app/villeray/ground-materials.json) and [yard estimates](neighbourhood/forecourts.py). Check paving versus planting, fence openings and hedge heights. Then audit one commercial corner for storefront signs, curb cuts, crossings and bike markings. | Which details can be placed from records, and which need photos? |
| **Targeted Frontage capture** | Rank unresolved stretches by how many errors a short walk could settle. Extend [guided routes](ios/README.md) beyond the bundled street. Keep the [7352–7366 baseline](neighbourhood/capture_budget.md) frozen for a single walk from across the street. | How many verified corrections do we gain per minute outside? When is a return pass worth it? |
| **Phone performance and navigation** | Record a route from overhead to the sidewalk and across two detailed blocks. Measure first usable view, transferred bytes, slow frames and memory after revisiting. Test on a physical phone before setting limits. | Which assets should load by proximity? Does a detailed street stay visible while its neighbour loads? |
| **Repeatable district builds** | Rebuild one block in a clean folder using the [private archive](storage/RUNBOOK.md). Pin inputs and export versions, verify credits, compare geometry and exercise rollback. Split the district into independently replaceable areas as measurements warrant. | Can we rebuild a neighbourhood without relying on a particular folder on the mini? |

For the drawings experiment, test a cheap option first. In the [four-street study](neighbourhood/block_trial.md), the median colour difference on the checked façades fell from 36.33 to 4.33 levels per RGB channel after exposure correction. The study lost to the base model on opening overlap on 24 of 133 scored fronts. Try applying verified wall colours even where we have to keep the generic windows. Check the result on a new block under the same lighting.

## When to expand

1. **De Chateaubriand tests delivery.** We know these buildings. Use them to find where information disappears between a drawing and the walk.
2. **A previously unseen block tests accuracy.** Choose it before inspecting results. Include obstructed fronts. Publish the fraction improved out of all fronts alongside the fraction we could score. Log compute, storage and review time per accepted frontage.
3. **Villeray tests scale.** The [coverage audit](neighbourhood/coverage_district.md) found plausible municipal camera positions for 6,063 of 9,428 frontages. That leaves 3,365 without a candidate under the current rules. Measure how many yield useful photos, stable alignment and accepted geometry at each stage. Run in batches with a resumable queue.
4. **A different neighbourhood tests reuse.** Choose a contrasting building stock. Reuse the same build and independent review. Record every Villeray-specific assumption that needs changing before committing to a citywide run.

Two results argue for caution. At [7460–7468 Henri-Julien](neighbourhood/transfer.md), 78% of sampled jamb points matched a contrast edge while the drawing missed all six doors. And in the [Drolet replay](neighbourhood/capture_budget.md), one across pass scored 31.5% opening overlap versus 31.8% for both passes, using existing alignment. Count doors and check access directly. Try the municipal images first and save filming for gaps we can name.

Keep utilities, traffic simulation and VR in the later queue. A continuous street that stands up to a close walk is the next useful demonstration.
