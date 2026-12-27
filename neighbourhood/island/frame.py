"""The one frame of the whole island, its folders and the parts that the city's files come in.

x grows east and z grows south, in metres from the middle of Villeray's map. Heights are metres above
50 m, as in the files of the detailed areas. Tiles and height nodes lie on this frame, so the nodes
of every area whose middle is a whole number of 8 m away are nodes of the island too.
"""

import os
from pathlib import Path

from neighbourhood.area import AREAS, ROOT

E, N = AREAS["villeray"]["origin"]
ZERO = 50
NODE = 8
NEAR, FAR = 512, 2048
# West, north, east and south ends of what is drawn, in tiles of 2 km: the island and its shores.
WEST, NORTH, EAST, SOUTH = -15, -10, 7, 9

RUNS = ROOT / "runs/areas/island"
WORK = Path(os.environ.get("ISLAND_WORK", RUNS / "work"))
# Where the files for the page are made, until `publish` gives them out.
DRAFT = Path(os.environ.get("ISLAND_DRAFT", RUNS / "draft"))

# Boroughs and municipalities, by the words that name their files. Each has its own elevation files.
PARTS = {
    "ahuntsic-cartierville": "Ahuntsic-Cartierville",
    "anjou": "Anjou",
    "baie-durfe": "Baie-d'Urfé",
    "beaconsfield": "Beaconsfield",
    "cote-des-neiges": "Côte-des-Neiges–Notre-Dame-de-Grâce",
    "cote-saint-luc": "Côte-Saint-Luc",
    "dollard-des-ormeaux": "Dollard-des-Ormeaux",
    "dorval": "Dorval",
    "hampstead": "Hampstead",
    "ile-bizard": "Île-Bizard–Sainte-Geneviève",
    "kirkland": "Kirkland",
    "lachine": "Lachine",
    "lasalle": "LaSalle",
    "mercier": "Mercier–Hochelaga-Maisonneuve",
    "mont-royal": "Ville Mont-Royal",
    "montreal-est": "Montréal-Est",
    "montreal-nord": "Montréal-Nord",
    "montreal-ouest": "Montréal-Ouest",
    "outremont": "Outremont",
    "pierrefonds": "Pierrefonds-Roxboro",
    "plateau": "Plateau-Mont-Royal",
    "pointe-claire": "Pointe-Claire",
    "riviere-des-prairies": "Rivière-des-Prairies–Pointe-aux-Trembles",
    "rosemont": "Rosemont–Petite-Patrie",
    "sainte-anne": "Sainte-Anne-de-Bellevue",
    "saint-laurent": "Saint-Laurent",
    "saint-leonard": "Saint-Léonard",
    "senneville": "Senneville",
    "sud-ouest": "Sud-Ouest",
    "verdun": "Verdun",
    "ville-marie": "Ville-Marie",
    "villeray": "Villeray–Saint-Michel–Parc-Extension",
    "westmount": "Westmount",
}


def local(x, y):
    """East and south of the middle, from EPSG:2950."""
    return x - E, N - y
