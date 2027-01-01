# Le Plateau-Mont-Royal, 30 décembre 2026

On a examiné 4 636 façades sur les 7 413 qui avaient assez de photos pour une première lecture. Il en reste 2 777. Les [dessins de 1 916 façades](https://github.com/peich-technologies/montreal-3d/releases/tag/plateau-1916) sont disponibles pour les essais. La carte en ligne montre maintenant ces façades, corrigées après une deuxième lecture.

## Where the review stopped

| District | Accepted fronts | Windows and doors | On hold | Awaiting review |
| --- | ---: | ---: | ---: | ---: |
| 1, including Parc La Fontaine | 1,173 | 13,012 | 1,219 | 1,214 |
| 2, including Mile End | 743 | 8,311 | 1,501 | 1,563 |
| Total | 1,916 | 21,323 | 2,720 | 2,777 |

Both photo queues are ready. Of 8,176 candidates, 762 lacked usable views and one had an ownership conflict. Those 763 are outside the table. A hold means the views or the geometry need another look. For example, a staircase can line up in a front view while a railing blocks the landing from the side. Keep the holds separate when counting finished drawings.

## Second look, 1 January 2027

Each accepted drawing was put beside its photo again. Of 1,915 fronts, 380 did not look like their home. Colours, materials, roof edges and porch posts were corrected on 346 homes, and steep slate roofs and large masonry arches now have shapes of their own. That brought 131 of the 380 over the bar.

The other 249 still miss something, mostly a turret, a gable, a rounded bay or an opening in the wrong place. Against the simplified version of the same home, 222 of them stayed closer to the photo and keep their drawing. The remaining 27 show the simplified version, so 1,888 fronts are drawn from photos.

Of the 249, 97 lacked a roof or bay shape. Turret roofs, dormers, shaped parapets and round bays were measured on those homes, and 56 of them came out closer to their photo. Another 30 now pass, which leaves 219. Four of the simplified homes are drawn from photos again, so the map shows 1,892.

## Inspect the drawings

These are the drawings of 30 December, before the second look. The [checkpoint archive](https://github.com/peich-technologies/montreal-3d/releases/download/plateau-1916/plateau-1916.tar.gz) contains the six district inputs for each half and photographer credits. Its SHA-256 is `49ad2c3305c94e8d95bbc1c8497bf9fc3fc490a63efd2f4cbeed778d38ae5cb1`. The drawings are CC BY-SA 4.0. Keep the credits with them. See [data licences](../DATA-LICENSES.md) for the other layers.

From the repository root with the dependencies installed in `street`, download the archive to the current folder and run the tests against a temporary copy.

```sh
dir=$(mktemp -d)
cp -R street/public/areas "$dir/"
tar -xzf plateau-1916.tar.gz -C "$dir"
cd street
for part in 1 2; do
  area=le-plateau-mont-royal-$part
  AREA="$area" FILES="$dir/areas/$area" node --test areaLandmarks.test.mjs
done
```

Each `district/facades.bin` is compressed JSON. Count distinct names because a corner building can have several walls. The archive excludes source images and review records. Use [the photo guide](../neighbourhood/PHOTO-TO-MODEL.md) for further readings. Keep validation cameras separate across neighbouring fronts.

Before opening either half to visitors, check the shop model at Schwartz’s against the drawing on boulevard Saint-Laurent. Finish roofs, lanes and terrain, build the streaming tiles and check collisions along the border. Test the route from métro Mont-Royal to Parc La Fontaine on a phone and a desktop. The [Plateau checklist](../BACKLOG.md#plateau) covers the remaining work.
