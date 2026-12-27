import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

from neighbourhood.city import named, words

TITLES = [
    ("Modèle numérique de terrain (MNT) 2015 - arrondissement Rosemont–La-Petite-Patrie", "XML"),
    ("Modèle numérique de terrain (MNT) 2015 - arrondissement Rosemont-La-Petite-Patrie - CityGML ", "GML"),
    ("Modèle numérique de terrain (MNT) 2015 - arrondissement Villeray-St-Michel-Parc-Extension - CityGML ", "GML"),
    ("Modèle numérique de terrain (MNT) 2009 - arrondissement Rosemont–La-Petite-Patrie", "DXF"),
]
FILES = [{"name": n, "format": f} for n, f in TITLES]


class Boroughs(unittest.TestCase):
    def test_spellings_of_a_borough_are_the_same_place(self):
        self.assertEqual(words("Rosemont–La Petite-Patrie"), words("Rosemont–Petite-Patrie"))
        self.assertEqual(words("Villeray–Saint-Michel–Parc-Extension"), words("Villeray-St-Michel-Parc-Extension"))
        self.assertEqual(words("Montréal-Nord"), {"montreal", "nord"})

    def test_year_and_format_pick_one_file(self):
        self.assertEqual(named(FILES, "Rosemont–La Petite-Patrie", "2015", "XML"), FILES[:1])
        self.assertEqual(named(FILES, "Villeray–Saint-Michel–Parc-Extension", "2015", "GML"), FILES[2:3])


class PaceTest(unittest.TestCase):
    """Programs that run at the same time share one pace for the portal."""

    def test_three_programs_at_once_ask_one_after_another(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        code = f"""
import time
from pathlib import Path
from neighbourhood import city
city.CITY, city.APART = Path({str(folder)!r}), 0.4
city.wait()
print(time.time())
"""
        asked = [subprocess.Popen([sys.executable, "-c", code], stdout=subprocess.PIPE, text=True) for _ in range(3)]
        times = sorted(float(p.communicate()[0]) for p in asked)
        for one, two in zip(times, times[1:]):
            self.assertGreater(two - one, 0.38)


if __name__ == "__main__":
    unittest.main()
