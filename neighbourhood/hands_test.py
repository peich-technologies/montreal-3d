import os
import subprocess
import sys
import unittest
from unittest import mock

from neighbourhood import hands

BASE = [0]


def start(base):
    BASE[0] = base


def work(n):
    if n == 13:
        raise ValueError("thirteen")
    return n * n + BASE[0], os.getpid()


class Hands(unittest.TestCase):
    def shared(self, many, items):
        with mock.patch.dict(os.environ, {"HANDS": str(many)}):
            return hands.each(work, items, start, 5)

    def test_results_keep_the_order_of_the_items_however_many_work(self):
        for many in (1, 3):
            found = self.shared(many, range(12))
            self.assertEqual([v for v, _ in found], [n * n + 5 for n in range(12)])
            self.assertEqual(os.getpid() in {p for _, p in found}, many == 1)

    def test_one_hand_stays_in_its_own_process(self):
        self.assertEqual({p for _, p in self.shared(1, range(4))}, {os.getpid()})
        self.assertEqual(self.shared(3, []), [])

    def test_a_mistake_in_a_helper_stops_the_step(self):
        with self.assertRaisesRegex(ValueError, "thirteen"):
            self.shared(2, range(20))

    def test_threads_keep_the_order_and_share_the_memory(self):
        with mock.patch.dict(os.environ, {"HANDS": "3"}):
            found = hands.together(work, range(12))
        self.assertEqual(found, [(n * n + BASE[0], os.getpid()) for n in range(12)])
        with self.assertRaisesRegex(ValueError, "thirteen"):
            hands.together(work, range(20))

    def test_long_work_goes_aside_where_there_is_a_second_hand(self):
        for many in (1, 2):
            with mock.patch.dict(os.environ, {"HANDS": str(many)}), hands.aside() as pool:
                value, process = pool.submit(work, 4).result()
            self.assertEqual((value, process == os.getpid()), (16 + (BASE[0] if many == 1 else 0), many == 1))

    def test_outside_a_build_a_script_works_alone(self):
        alone = {k: v for k, v in os.environ.items() if k != "HANDS"}
        said = subprocess.run([sys.executable, "-c", "from neighbourhood import hands; print(hands.many())"], env=alone, capture_output=True, text=True)
        self.assertEqual(said.stdout.strip(), "1")


if __name__ == "__main__":
    unittest.main()
