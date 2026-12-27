import tempfile
import unittest
from pathlib import Path

from neighbourhood.opened import opened, strangers

TRACE = """\
11 openat(AT_FDCWD, "work/map.gpkg", O_RDONLY|O_CLOEXEC) = 3
11 openat(AT_FDCWD, "{root}/work/there.json", O_RDONLY <unfinished ...>
12 openat(AT_FDCWD, "work/gone.json", O_RDONLY) = -1 ENOENT (No such file or directory)
12 openat(AT_FDCWD, "work/gone too.json", O_RDONLY <unfinished ...>
11 <... openat resumed>) = 4
12 openat(AT_FDCWD, "work/folder", O_RDONLY|O_NONBLOCK|O_CLOEXEC|O_DIRECTORY) = 5
12 openat(AT_FDCWD, "work/out.bin", O_WRONLY|O_CREAT|O_TRUNC|O_CLOEXEC, 0666) = 6
12 openat(AT_FDCWD, "/usr/lib/python3/os.py", O_RDONLY) = 7
12 openat(AT_FDCWD, "code/step.py", O_RDONLY) = 7
"""


class Opened(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        (self.root / "work").mkdir()
        (self.root / "work/there.json").write_text("1")

    def test_reads_and_writes_come_from_a_trace_also_when_a_call_is_split(self):
        reads, writes = opened(TRACE.format(root=self.root), self.root)
        self.assertEqual({str(p.relative_to(self.root)) for p in reads}, {"work/map.gpkg", "work/there.json"})
        self.assertEqual({str(p.relative_to(self.root)) for p in writes}, {"work/out.bin"})

    def test_what_lies_in_a_declared_folder_is_declared(self):
        found = {self.root / "beside/a.tif", self.root / "work/b.json"}
        self.assertEqual(strangers(found, [self.root / "beside"]), [self.root / "work/b.json"])

    def test_a_link_and_its_file_are_the_same(self):
        (self.root / "link.json").symlink_to(self.root / "work/there.json")
        self.assertEqual(strangers({self.root / "link.json"}, [self.root / "work/there.json"]), [])
        self.assertEqual(strangers({self.root / "work/there.json"}, [self.root / "link.json"]), [])


if __name__ == "__main__":
    unittest.main()
