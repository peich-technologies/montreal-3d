import { sidewalkRise } from "./app/villeray/slabs.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { Kit } from "./app/villeray/landmarks/kit.ts";
import { placed } from "./app/villeray/landmarks/index.ts";
import { business1, business2 } from "./app/villeray/landmarks/plateau/business/index.ts";

const fronts = [...business1, ...business2];
function model(site, level) {
  const kit = new Kit(level, (x, z) => 0.03 * x + 0.01 * z);
  site.build(kit);
  const geometry = kit.geometry();
  geometry.computeBoundingBox();
  return { box: geometry.boundingBox, triangles: kit.triangles, points: geometry.getAttribute("position") };
}

test("each shop replaces one or more unique store records without removing shared buildings", () => {
  const keys = fronts.flatMap((site) => site.shopKeys);
  assert.ok(fronts.every((site) => site.shopKeys?.length && site.roofs.length === 0));
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(fronts.map((s) => s.name)).size, fronts.length);
});

test("the entrances stay on Fairmount and both deli signs share the outer Saint-Laurent frontage", () => {
  for (const [name, x, z, width, height] of [
    ["Fairmount Bagel", -451.003, -504.756, 7.81, 5.5],
    ["Wilensky", -417.412, -555.738, 8.51, 5],
    ["Schwartz’s", 915.88, 232.86, 12.62, 6],
  ]) {
    const site = business2.find((s) => s.name === name);
    assert.ok(site, name);
    const [east, south] = placed(site)(-width / 2, 0);
    assert.ok(Math.hypot(east - x, south - z) < 0.01);
    const { box } = model(site, 0);
    assert.ok(box.max.y > height && box.max.z > 0.65, name);
  }
  assert.equal(business2.find((s) => s.name === "Schwartz’s").shopKeys.length, 2);
});

for (const site of fronts) {
  test(site.name + " stays inside its stream radius and sheds detail with distance", () => {
    let previous = Infinity;
    for (const level of [0, 1, 2]) {
      const { box, triangles, points } = model(site, level);
      assert.ok(box.max.y > 2.5 && box.min.y < 0.2 && box.max.z > 0.15, site.name);
      assert.ok(
        triangles < [6500, 2400, 420][level] && triangles < previous && triangles > 0,
        level + " " + triangles,
      );
      previous = triangles;
      for (let i = 0; i < points.count; i++) {
        assert.ok(
          Math.hypot(points.getX(i), points.getZ(i)) < site.radius && Number.isFinite(points.getY(i)),
        );
      }
    }
  });
}

function checkProfiles(description, rows) {
  test(description, () => {
    for (const [area, name, height, depth] of rows) {
      const site = area.find((s) => s.name === name);
      assert.ok(site, name);
      const { box } = model(site, 0);
      assert.ok(box.max.y >= height && box.max.z >= depth, name);
    }
  });
}

checkProfiles("cinemas and theatres keep their marquees, pylons and upper façades", [
  [business2, "Cinéma L’Amour", 7, 0.8],
  [business2, "Théâtre de Quat’Sous", 11, 0.3],
  [business2, "Cinéma Moderne", 3, 0.5],
  [business2, "Théâtre Fairmount", 4, 0.5],
  [business2, "Théâtre Rialto", 11, 2],
]);

checkProfiles("Rachel, Mont-Royal and Saint-Viateur fronts show their hanging signs or relief", [
  [business1, "Aux Verres Stérilisés", 5.1, 1],
  [business1, "La Banquise", 4.7, 1],
  [business1, "Ma Poule Mouillée", 3, 0.18],
  [business1, "Barraca", 3, 0.95],
  [business2, "St-Viateur Bagel", 3.5, 1.45],
]);

checkProfiles("shop displays and the Roulant mural match their street-facing bays", [
  [business2, "Librairie L’Échange", 3, 0.25],
  [business2, "Nantel Musique", 5, 0.35],
  [business2, "Santropol Roulant", 6, 0.6],
  [business2, "Bar Bifteck", 3.7, 0.24],
]);

test("La Banquise leaves the dépanneur its last 77 centimetres of wall", () => {
  const { box } = model(
    business1.find((s) => s.name === "La Banquise"),
    0,
  );
  assert.ok(box.min.x > -5.5 + 0.77);
});

checkProfiles("the corner diners, microbrewery and Belmont keep distinctive profile depths", [
  [business2, "Beautys", 4, 0.4],
  [business2, "Chez Claudette", 3, 0.5],
  [business2, "Bagel Etc.", 3, 0.22],
  [business2, "Le Belmont", 3, 0.3],
  [business2, "Dieu du Ciel!", 3.5, 0.5],
]);

checkProfiles("a yellow chocolate shop, cheese display and restaurant canopies keep street width", [
  [business1, "Fromagerie Hamel", 3.2, 0.37],
  [business2, "Les Chocolats de Chloé", 3.1, 0.26],
  [business2, "Aux Vivres", 3, 0.98],
  [business2, "Arahova", 4, 0.6],
]);

checkProfiles("the Main, Saint-Urbain and Mont-Royal retain individual doors and lettering", [
  [business1, "L’Avenue", 3, 0.5],
  [business2, "Jano", 3, 0.5],
  [business2, "Darling", 3, 0.2],
  [business2, "Café Santropol", 3, 0.3],
  [business2, "Casa del Popolo", 3, 0.24],
]);

checkProfiles("restaurant façades on Mont-Royal, Laurier and Saint-Viateur show deep trim at the entries", [
  [business1, "L’Entrepôt Mont-Royal", 3, 0.45],
  [business1, "Tri Express", 3, 0.4],
  [business2, "Pizza Toni", 3, 0.55],
  [business2, "Bishop & Bagg", 3, 0.41],
]);

test("the Rialto thresholds meet the sloping sidewalk at both ends of the theatre", () => {
  const site = business2.find((s) => s.name === "Théâtre Rialto");
  const slope = (x) => 0.01 * x;
  const kit = new Kit(0, slope);
  site.build(kit);
  const p = kit.geometry().getAttribute("position");
  for (const corner of [-8.4, 14.51]) {
    const left = corner + 1.05 - Math.hypot(9.258, 5.942) / 2;
    const sidewalk = slope(left + 1.15 / 2) + sidewalkRise;
    let threshold = false;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(left - p.getX(i)) < 0.001 && p.getY(i) > sidewalk && p.getY(i) < sidewalk + 0.08)
        threshold = true;
    }
    assert.ok(threshold, "step above local grade within 8 cm");
  }
});

test("the sloping La Banquise awning carries raised lettering at middle distance", () => {
  const site = business1.find((s) => s.name === "La Banquise");
  const kit = new Kit(1);
  site.build(kit);
  const p = kit.geometry().getAttribute("position");
  let raised = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      z = p.getZ(i);
    if (
      p.getX(i) < -1.5 &&
      y > 2.9 &&
      y < 3.6 &&
      z > 0.27 &&
      z < 0.87 &&
      z > 0.923 - ((y - 2.84) * 0.78) / 0.87
    )
      raised++;
  }
  assert.ok(raised > 50);
});

test("both Schwartz’s shop windows clear the projecting wall below the signs", () => {
  const site = business2.find((s) => s.name === "Schwartz’s");
  const { points } = model(site, 0);
  for (const side of [-1, 1]) {
    const visible = Array.from({ length: points.count }, (_, i) => i).some(
      (i) => points.getX(i) * side > 2 && points.getY(i) > 0.4 && points.getY(i) < 2.4 && points.getZ(i) > 0.32,
    );
    assert.ok(visible);
  }
});
