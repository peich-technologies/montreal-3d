import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import mock

import cv2 as cv
import numpy as np

from neighbourhood import camera_mounts
from neighbourhood import house_views as hv
from neighbourhood.block_projection import camera_rotation


def wall(key, x0, x1, depth, parent=None):
    # Seen from the street, image left is point b.
    row = {"id": key, "a": [x1, depth], "b": [x0, depth], "height": 8, "width": x1 - x0}
    return {**row, "parent": parent} if parent else row


def frame(second, heading, tilt, computed=None):
    """A drive's camera record: the car faces `heading`, the camera is leant by `tilt` degrees."""
    computed = heading + 12 if computed is None else computed
    c, s = np.cos(np.radians(computed)), np.sin(np.radians(computed))
    level = np.array([[c, -s, 0], [0, 0, -1], [s, c, 0]])
    leant = cv.Rodrigues(np.radians([tilt, 0.0, 0.0]))[0]
    return {
        "model": "Pilot Era",
        "sequence": "drive",
        "captured_at": second * 1000,
        "compass_angle": heading,
        "computed_compass_angle": computed,
        "computed_rotation": json.dumps(cv.Rodrigues(leant @ level)[0].ravel().tolist()),
    }


class HouseViewsTest(unittest.TestCase):
    def test_a_camera_recorded_upright_takes_the_lean_of_its_drive(self):
        records = {f"g{i}": frame(i, 30, 50 + i % 3) for i in range(24)}
        records |= {"lost": frame(200, 120, 0, 125), "half": frame(210, 210, 38, 218)}
        put = hv.oriented_records(records)
        for key, heading in (("lost", 132), ("half", 222)):
            self.assertAlmostEqual(put[key]["computed_compass_angle"] % 360, heading, 0)
            lean = np.degrees(np.arccos(camera_rotation(put[key])[2, 2]))
            self.assertAlmostEqual(lean, 51, delta=1.1)
        self.assertEqual(put["g3"], records["g3"])

    def test_one_photo_takes_the_saved_lean_of_its_drive(self):
        drive = {f"g{i}": frame(i, 30, 50) for i in range(24)}
        seat = camera_mounts.mount(drive, {k: camera_rotation(m) for k, m in drive.items()})
        lost = {"lost": frame(200, 120, 0, 125)}
        put = camera_mounts.remounted(lost, {"drive": seat})["lost"]
        self.assertAlmostEqual(put["computed_compass_angle"], 132, 0)
        self.assertAlmostEqual(np.degrees(np.arccos(camera_rotation(put)[2, 2])), 50, 1)

    def test_a_short_piece_of_a_drive_takes_the_lean_of_the_pieces_around_it(self):
        def piece(name, start, tilts):
            return {f"{name}{i}": {**frame(start + i, 30, t), "sequence": name} for i, t in enumerate(tilts)}

        whole = piece("a", 0, [50] * 9)
        put = hv.oriented_records(whole | piece("b", 200, [51, 0, 0]))
        for key in ("b1", "b2"):
            self.assertAlmostEqual(np.degrees(np.arccos(camera_rotation(put[key])[2, 2])), 50, 0)
        # A piece with no leant photo of its own may belong to an upright camera.
        for other in (piece("b", 200, [0, 0, 0]), piece("b", 9000, [51, 0, 0])):
            self.assertEqual(hv.oriented_records(whole | other), whole | other)

    def test_a_photo_solved_far_from_its_own_gps_only_serves_a_home_without_better_ones(self):
        def shot(north):
            place = {"geometry": json.dumps({"type": "Point", "coordinates": [-73.6, 45.54]})}
            return {**frame(1, 30, 0), "model": "none", "camera_type": "spherical", **place, "lon": -73.6, "lat": 45.54 + north / 111_200}

        records = {"good": shot(6), "lost": shot(14)}
        good, lost = {"id": "good"}, {"id": "lost"}
        self.assertEqual(hv.trusted([lost, good], records), [good])
        self.assertEqual(hv.trusted([lost], records), [lost])

    def test_only_the_photos_listed_for_a_home_serve_it(self):
        near = [{"id": f"p{i}"} for i in range(9)]
        self.assertEqual(hv.preferred(near, {"p1", "p3", "p4"}), [near[1], near[3], near[4]])
        self.assertEqual(hv.preferred(near, set()), near)

    def test_every_photo_serves_a_home_whose_listed_ones_miss_it(self):
        near = [{"id": f"p{i}"} for i in range(9)]
        self.assertEqual(hv.preferred(near, {"p1", "gone", "lost"}), near)

    def test_the_place_of_a_camera_is_measured_once_for_the_whole_list(self):
        level, asked = {k: {"camera_type": "spherical"} for k in "abc"}, []

        class Seen:
            def __init__(self, metas):
                pass

            def near(self, wall):
                return [{"id": k} for k in wall["near"]]

        def measured(rows, records, reach, near, paths):
            asked.append(set(near))
            return {k: {**m, "shift": [1, 0]} for k, m in records.items()}

        with (
            tempfile.TemporaryDirectory() as folder, mock.patch.object(hv, "Reach", Seen),
            mock.patch.object(hv, "oriented", lambda paths: level), mock.patch.object(hv, "measured", measured),
        ):
            saved = Path(folder) / hv.CAMERAS
            first = hv.placed([], {"x": [{"near": "ab"}]}, {}, saved)
            second = hv.placed([], {"y": [{"near": "bc"}]}, {}, saved)
        self.assertEqual(asked, [{"a", "b"}, {"c"}])
        self.assertNotIn("shift", first["c"])
        self.assertTrue(all("shift" in second[k] for k in "abc"))

    def test_later_steps_read_the_camera_places_the_pictures_were_cut_with(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / hv.CAMERAS).write_text(json.dumps({"a": {"shift": [3, 0]}}))
            self.assertEqual(hv.cameras(Path(folder), {}, {"a"}), {"a": {"shift": [3, 0]}})

    def test_a_flat_frame_without_a_panorama_match_stays_out_on_resume(self):
        from neighbourhood import photo_reach

        flat = dict(frame(1, 30, 0), model="phone", camera_type="perspective", camera_parameters="[0.4,0,0]",
                    width=4032, height=3024, creator="person", lon=-73.57, lat=45.51)
        (x, y, _), _ = hv.projection.camera(flat)
        rows = [wall("a", x - 4, x + 4, y - 12)]
        with tempfile.TemporaryDirectory() as folder:
            district = Path(folder) / "district.json"
            district.write_text(json.dumps({"buildings": []}))
            path = Path(folder) / "phone.json"
            path.write_text(json.dumps(flat))
            saved = Path(folder) / hv.CAMERAS
            with mock.patch.object(photo_reach, "DISTRICT", district):
                self.assertEqual(hv.placed(rows, hv.houses(rows), {"phone": path}, saved), {})
                self.assertEqual(json.loads(saved.read_bytes()), {})
                self.assertEqual(hv.placed(rows, hv.houses(rows), {"phone": path}, saved), {})

    def test_a_drive_without_a_steady_lean_keeps_its_records(self):
        records = {f"u{i}": frame(i, 30, 0) for i in range(24)}
        records |= {f"t{i}": frame(100 + i, 30, 30) for i in range(3)}
        self.assertEqual(hv.oriented_records(records), records)

    def test_curb_ends_the_first_sidewalk(self):
        wall = dict(id="f", a=[4.0, 0.0], b=[0.0, 0.0], width=4.0)
        walk = [hv.sh.box(-5, 1.5, 9, 3), hv.sh.box(-5, 3, 9, 4.2), hv.sh.box(-5, 9, 9, 11)]
        self.assertAlmostEqual(hv.curb([wall], walk), 4.2, 1)
        self.assertIsNone(hv.curb([wall], []))

    def test_overexposed_photo_stays_white(self):
        white = np.full((4, 4, 3), 255, "uint8")
        np.testing.assert_array_equal(hv.brighten(white), white)

    def test_brick_beside_a_balcony_roof_is_the_front(self):
        walls = [["q1", 0.0, 1.7, -2.1], ["f", 1.7, 5.0, 0.0], ["q0", 5.0, 7.1, -2.1], ["q2", 7.1, 7.6, -0.7]]
        self.assertAlmostEqual(hv.backdrop({"walls": walls, "width": 7.6}), -2.1)

    def test_a_sliver_beside_the_wall_changes_nothing(self):
        for walls in ([["f", 0, 7.1, 0.0], ["q", 7.1, 7.6, 2.2]], [["q", 0, 0.6, -0.9], ["f", 0.6, 7.7, 0.0]]):
            self.assertIsNone(hv.backdrop({"walls": walls, "width": 7.7}))

    def test_walls_of_one_address_form_one_house(self):
        rows = [wall("f1", 0, 4, 0), wall("f1p1", 4, 7, 2, "f1"), wall("f2", 7, 9, 0)]
        self.assertEqual({k: len(v) for k, v in hv.houses(rows).items()}, {"f1": 2, "f2": 1})

    def test_layout_orders_walls_left_to_right_with_street_depth(self):
        plan = hv.layout([wall("f1", 4, 9, 0), wall("f1p1", 0, 4, 2, "f1")])
        self.assertAlmostEqual(plan["width"], 9)
        self.assertEqual([w[0] for w in plan["walls"]], ["f1p1", "f1"])
        self.assertAlmostEqual(abs(plan["walls"][0][3]), 2)

    def test_consensus_moves_reference_to_median_camera(self):
        moves = [np.array([[1, 0, dx], [0, 1, 0]], float) for dx in (0, 10, 12)]
        # The other views sit ten pixels right on the reference, so the reference moves back.
        np.testing.assert_allclose(hv.consensus(moves, np.array([50, 50])), [-10, 0])

    def test_the_middle_picture_ignores_what_a_photo_does_not_show(self):
        stack = np.full((3, 4, 4, 3), 90, "uint8")
        stack[0] = 0
        stack[1, :, :2] = 0
        stack[2, :, 0] = 0
        merged = hv.middle(stack)
        self.assertEqual(merged[0, :, 0].tolist(), [0, 90, 90, 90])

    def test_side_views_come_from_both_directions(self):
        views = [{"angle": a, "clear": 0.5, "id": str(a)} for a in (-0.8, 0, 0.7)]
        self.assertEqual(
            {n: v["angle"] for n, v in hv.pick(views)}, {"front": 0, "left": -0.8, "right": 0.7}
        )

    def homes_without_a_graphics_chip(self, whole):
        """Run three homes with one photo each, `whole` in the place of the real work. Gives the failures and the pool."""
        rows = [{**wall(k, 0, 6, 0), "reserved": None, "views": [{"id": f"p{k}"}]} for k in "abc"]
        started = []

        def pool(count, context):
            started.append((count, context.get_start_method(), os.environ["OMP_WAIT_POLICY"]))
            return ThreadPoolExecutor(count)

        class Seen:
            def __init__(self, records):
                pass

            def views(self, wall):
                return [{"id": f"p{wall['id']}"}]

        records = {f"p{k}": {} for k in "abc"}
        with (
            mock.patch.object(hv.photo_match, "device", lambda: "cpu"), mock.patch.object(hv, "Reach", Seen),
            mock.patch.object(hv, "inventory", lambda folders: (None, {k: Path(k) for k in records})),
            mock.patch.object(hv, "placed", lambda *_: records), mock.patch.object(hv, "record_room"),
            mock.patch.object(hv, "ProcessPoolExecutor", pool), mock.patch.object(hv, "whole", whole),
            mock.patch.object(hv.os, "cpu_count", lambda: 4), mock.patch.dict(os.environ),
        ):
            os.environ.pop("OMP_WAIT_POLICY", None)
            os.environ.pop("WORKERS", None)
            return hv.run(rows, [], Path("out")), started

    def test_without_a_graphics_chip_a_home_goes_to_every_core(self):
        done = []

        def whole(key, walls, cameras, sources, records, out):
            done.append((key, [c["id"] for c in cameras], sources, records))
            return key, 1, 1, ["front"]

        failures, started = self.homes_without_a_graphics_chip(whole)
        self.assertEqual(failures, {})
        self.assertEqual(started, [(4, "spawn", "passive")])
        self.assertEqual(sorted(done), [(k, [f"p{k}"], {f"p{k}": Path(f"p{k}")}, {f"p{k}": {}}) for k in "abc"])

    def test_a_home_that_fails_leaves_the_others_alone(self):
        def whole(key, *_):
            if key == "b":
                raise ValueError("no wall")
            return key, 1, 1, ["front"]

        self.assertEqual(self.homes_without_a_graphics_chip(whole)[0], {"b": "no wall"})


if __name__ == "__main__":
    unittest.main()
