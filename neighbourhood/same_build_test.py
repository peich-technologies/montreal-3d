import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from neighbourhood.same_build import differences


class SameBuild(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.one, self.two = self.root / "one", self.root / "two"
        for folder in (self.one, self.two):
            (folder / "district").mkdir(parents=True)
            (folder / "district/a.bin").write_bytes(b"same")
            (folder / "credits.txt").write_bytes(b"same")

    def test_two_equal_folders_have_no_differences(self):
        self.assertEqual(differences(self.one, self.two), (2, []))

    def test_names_what_changed_and_what_only_one_has(self):
        (self.two / "district/a.bin").write_bytes(b"sam!")
        (self.one / "old.bin").write_bytes(b"1")
        (self.two / "new.bin").write_bytes(b"1")
        self.assertEqual(
            differences(self.one, self.two),
            (4, ["district/a.bin differs", "new.bin is only in the second", "old.bin is only in the first"]),
        )

    def test_leaves_out_what_is_asked(self):
        (self.two / "log").mkdir()
        (self.two / "log/a.log").write_bytes(b"1")
        self.assertEqual(differences(self.one, self.two, ["log"]), (2, []))

    def test_follows_links_to_their_files(self):
        (self.two / "credits.txt").unlink()
        (self.two / "credits.txt").symlink_to(self.one / "credits.txt")
        self.assertEqual(differences(self.one, self.two), (2, []))

    def test_two_empty_folders_are_no_proof(self):
        for name in ("three", "four"):
            (self.root / name).mkdir()
        line = [sys.executable, "-m", "neighbourhood.same_build", str(self.root / "three"), str(self.root / "four")]
        self.assertNotEqual(subprocess.run(line, capture_output=True).returncode, 0)


if __name__ == "__main__":
    unittest.main()
