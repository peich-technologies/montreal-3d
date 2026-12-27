import json
import tempfile
import unittest
from pathlib import Path

from neighbourhood.island.publish import PARTS, publish


class Publish(unittest.TestCase):
    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.root = Path(held.name)
        self.draft, self.public, self.version = self.root / "draft", self.root / "public", self.root / "version.json"
        for name in PARTS:
            path = self.draft / name if "." in name else self.draft / name / "0_0.bin"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name)

    def publish(self):
        return publish(self.draft, self.public, self.version)

    def test_the_name_follows_from_the_files_and_the_page_is_told(self):
        first = self.publish()
        self.assertEqual(json.loads(self.version.read_text()), {"folder": first})
        self.assertEqual((self.public / first / "near/0_0.bin").read_text(), "near")
        self.assertEqual(self.publish(), first)

    def test_a_changed_tile_gives_another_folder_and_only_that_one_stays(self):
        first = self.publish()
        (self.draft / "near/0_0.bin").write_text("other")
        second = self.publish()
        self.assertNotEqual(first, second)
        self.assertEqual([p.name for p in self.public.iterdir()], [second])

    def test_a_draft_with_a_part_missing_is_not_published(self):
        first = self.publish()
        (self.draft / "streets.bin").unlink()
        with self.assertRaises(SystemExit):
            self.publish()
        self.assertEqual([p.name for p in self.public.iterdir()], [first])


if __name__ == "__main__":
    unittest.main()
