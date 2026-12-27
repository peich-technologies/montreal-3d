"""python -m unittest neighbourhood.cycling_test, in a Python with geopandas"""

import math
import unittest
from types import SimpleNamespace

import geopandas as gp
import shapely as sh

from neighbourhood.cycling import segment


class Segment(unittest.TestCase):
    roads = gp.GeoDataFrame({"ODONYME": ["rue A"], "SENS_CIR": [0]}, index=[7], geometry=[sh.LineString([(0, 0), (100, 0)])], crs=2950)

    def row(self, **more):
        usual = dict(ID_CYCL=1, ID_TRC=7.0, TYPE_VOIE_CODE="5", TYPE_VOIE2_CODE="51", TYPE_VOIE2_DESC="Sentier", NBR_VOIE=2, SAISONS4="Oui", SEPARATEUR_DESC=None, ROUTE_VERTE="Non")
        return SimpleNamespace(**usual | more)

    def test_a_path_that_belongs_to_no_street_has_no_number_of_one(self):
        away = sh.LineString([(0, 400), (100, 400)])
        found = segment([self.row(ID_TRC=math.nan)], away, self.roads, sh.STRtree([]))
        self.assertEqual((found["roadId"], found["kind"], found["nameSource"], found["name"]), (0, "offroad", "unknown", "Réseau cyclable"))

    def test_one_with_a_number_keeps_its_street(self):
        found = segment([self.row()], sh.LineString([(0, 2), (100, 2)]), self.roads, sh.STRtree([]))
        self.assertEqual((found["roadId"], found["nameSource"], found["name"]), (7, "id", "rue A"))


if __name__ == "__main__":
    unittest.main()
