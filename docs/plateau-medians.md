# Saint-Denis centre medians

On the Plateau, the city's tree inventory lists 31 trees on medians along rue Saint-Denis. Eighteen stand beside the cycle tracks. The other 13 form five groups close to the road axis. In the [open-data trial](../LEARNINGS.md#plateau-parts), the map moved those 13 trees out of the way of traffic.

## How the lanes moved

The parking calculation reserved one row of cars beside a protected cycle track. On all five blocks this pushed a traffic lane over the centre of the street. A later step trimmed each planting bed to leave cars room. Four beds disappeared entirely. The 2018 aerial photograph already showed a kerb around the fifth.

At `b153608e` the generator checks for a mapped opening in the roadway containing a tree recorded as *terre-plein*. When that opening crosses the axis between junctions, a two-way street with a cycle lane on each side and one traffic lane each way reserves space for the bed. Parking stays where the lane still fits. The outer edges of boarding platforms respect the same traffic clearance.

## Check of 28 December 2026

The development sample used Montréal's street and sidewalk polygons, public trees and cycling network, the 2018 aerial image and OpenStreetMap ways and stops from 26 December. Replaying the same blocks with and without the rule put all 13 central trunks on the islands. The viewer's lane paths passed within 1.4 m of 13 trunks before and none after. This replay used an 8 m allowance at block ends.

The private district build then confirmed the five islands. The 13 central trunks stayed at the original city coordinates, rounded to 10 cm. After the district split, all 31 median trees stood on islands. Sampling the viewer's 1,034 lane paths every 15 cm put the closest approach to a central trunk at 1.76 m. All five checks in `street/clearWays.test.mjs` passed after the final placement step.

The Villeray and La Petite-Patrie releases had no two-way, two-lane axis with cycle information that crossed a planted centre opening in the same inventory. Those two checks measure which streets could change. They cannot establish that the method transfers to another boulevard.

### Boarding platforms

The first district build exposed the same problem elsewhere along the street. The standard boarding platform extended over a traffic lane at eight stops, including one on a one-way approach. At `ab03aceb` the outside edge of a platform stays at least half a nominal lane width from the nearest lane centre. Where that leaves less than a metre beside the cycle track, the generator marks the stop in paint.

The second street build kept the same 809 street axes before the district split. The eight platform overlaps, each 18.8–19.7 m long, all cleared. The lane centrelines now pass 1.34–1.36 m from their nearest islands. Elsewhere on Saint-Denis in part 2, one lane still overlaps a small island for 3.28 m. The measurements follow the modelled centrelines before the viewer trims junctions and exclude turns and vehicle widths.

A separate replay matched the shapes of platforms in the public files to cycle tracks and nearby bus stops. All 14 matches in Villeray already cleared the traffic lanes. In La Petite-Patrie, five of 11 matches intersected a lane centreline. Fitting the platforms to those lines cleared all five in the replay. A full rebuild of those two districts remains to be checked.

The map assigns lane offsets for a whole block. On Saint-Denis this removes some parking even away from the medians. The next check is a different street where a central planting bed and protected tracks share the roadway. Compare the ends of the parking rows and the widths of the boarding platforms with dated images there.
