# Montréal 3D experiment log

[Project map](ROADMAP.md) · [Operating rules](AGENTS.md) · [Backlog](BACKLOG.md)

Use this log to decide which results transfer to another street. Keep detailed methods beside the code. For each experiment record the date, question, input cohort, exclusions, code revision, results, counterexamples and next test. Distinguish measurements, estimates and visual judgments.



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
