/**
 * Draws every face of the street signs on one sheet: node sign-faces.mjs FOLDER.
 * FOLDER holds the drawings named in public/licenses.txt under "Street signs": logo.svg of the
 * city, stm.svg of the bus company and the CA-QC road signs by their number.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import { files } from "./here.mjs";
import { longestName, nameLines, plate, plateParts } from "./app/villeray/nameplates.ts";
import { busParts } from "./app/villeray/busSign.ts";

const folder = process.argv[2];
const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`${name}.bin`, files))));
const life = read("district/streetlife"),
  wayside = read("signs/wayside");
const sheet = 2048,
  pad = 3;
// Reflective sheets are not as white as paper, and lose some of their colour outdoors.
const outdoors = 0.87;
const faces = [];
// Faces that join others on one plate keep their corners.
const part = { shape: "part" };

const svg = (w, h, body, box = `0 0 ${w} ${h}`) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${body}</svg>`);

/** Puts a picture on the sheet, `tall` pixels high, as a plate of `size` metres. */
async function face(name, picture, size, tall, { shape = "plate", under = "#fff", fit = "fill" } = {}) {
  const wide = Math.max(1, Math.round((tall * size[0]) / size[1]));
  const data = await sharp(picture, { density: 300 })
    .resize(wide, tall, { fit, background: under, kernel: "lanczos3" })
    .flatten({ background: under })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: "copy" })
    .toColourspace("srgb")
    .png()
    .toBuffer();
  faces.push({ name, data, w: wide, h: tall, size, shape });
}

// ---- Lettering -------------------------------------------------------------------------------

/** Words set on a baseline, cut to their ink from left to right: a picture and its width per unit of height. */
async function words(text, { size, weight = 700, stretch = "normal", spacing = 0, family = "Helvetica Neue", up, height, fill = "#111" }) {
  const wide = Math.ceil(text.length * size * (0.9 + spacing) + size * 2);
  const drawn = svg(
    wide,
    height,
    `<text xml:space="preserve" x="${size}" y="${up}" font-family="${family}" font-weight="${weight}" font-stretch="${stretch}" font-size="${size}" letter-spacing="${spacing * size}" fill="${fill}">${text.replace("'", "’")}</text>`,
  );
  const { data, info } = await sharp(drawn).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width,
    right = 0;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 40) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  const width = right - left + 1;
  return { width, height, picture: await sharp(drawn).extract({ left, top: 0, width, height }).png().toBuffer() };
}

// ---- Street names ----------------------------------------------------------------------------

const fine = 4,
  perMetre = 420,
  k = perMetre * fine;
const tall = Math.round(plate.height * perMetre);
const white = "#fbfbf8";
const across = (w) =>
  `<rect width="${w}" height="${tall * fine}" fill="${white}"/>` +
  [0.0035, plate.height - 0.0065].map((y) => `<rect y="${y * k}" width="${w}" height="${0.003 * k}" fill="#111"/>`).join("");
const upright = `<rect x="${0.0035 * k}" y="${0.0035 * k}" width="${0.003 * k}" height="${(plate.height - 0.007) * k}" fill="#111"/><rect width="${0.0035 * k}" height="${tall * fine}" fill="${white}"/>`;
const logo = readFileSync(join(folder, "logo.svg"), "utf8");
const rosette = logo.match(/<path[^>]*id="path3853"[^>]*>/s)[0].match(/\sd="([^"]+)"/s)[1];
// The mark of the city on its own, cut to its ink.
const emblem = await sharp(svg(4096, 912, `<path fill="#e00000" transform="${logo.match(/translate\([^)]+\)/)[0]}" d="${rosette}"/>`, logo.match(/viewBox="([^"]+)"/)[1]))
  .trim()
  .png()
  .toBuffer();
{
  const high = Math.round(0.148 * k),
    end = Math.round(plateParts.emblem * k);
  const mark = await sharp(emblem).resize(high, high, { fit: "contain", background: "#0000" }).png().toBuffer();
  const cell = await sharp(svg(end, tall * fine, across(end) + upright))
    .composite([{ input: mark, left: Math.round(0.132 * k - high / 2), top: Math.round((tall * fine - high) / 2) }])
    .png()
    .toBuffer();
  await face("emblem", cell, [plateParts.emblem, plate.height], tall, part);
}
{
  // The free end carries the line that closes the frame.
  const w = Math.round(plateParts.end * k);
  await face("end", svg(w, tall * fine, across(w) + `<g transform="translate(${w} 0) scale(-1 1)">${upright}</g>`), [plateParts.end, plate.height], tall, part);
  await face("blank", svg(k * 0.02, tall * fine, across(k * 0.02)), [0.02, plate.height], tall, part);
}
const cap = 0.714;
for (const name of life.names) {
  const [small, large] = nameLines(name);
  const height = tall * fine,
    // Clear of the edge of its cell, so that no letter smears when seen from afar.
    margin = Math.round(0.008 * k),
    most = Math.floor(longestName * k) - margin * 2;
  let main = await words(large, { size: (0.088 / cap) * k, up: 0.163 * k, height });
  // Long names are set in narrow letters, and squeezed only for the rest.
  if (main.width > most * 1.12) main = await words(large, { size: (0.088 / cap) * k, up: 0.163 * k, height, stretch: "condensed" });
  const wide = Math.min(most, main.width);
  const line = small.length
    ? await words(small.join("     "), { size: (0.03 / cap) * k, up: 0.052 * k, height, weight: 500, spacing: 0.09 })
    : undefined;
  const total = Math.max(wide, line?.width ?? 0) + margin * 2;
  const cell = await sharp(svg(total, height, across(total)))
    .composite([
      { input: await sharp(main.picture).resize(wide, height, { fit: "fill" }).png().toBuffer(), left: margin, top: 0 },
      ...(line ? [{ input: line.picture, left: margin, top: 0 }] : []),
    ])
    .png()
    .toBuffer();
  await face(name, cell, [total / k, plate.height], tall, part);
}

// ---- Road signs of Québec --------------------------------------------------------------------

const quebec = (number) => {
  for (const file of [`${number}.svg`, `${number}.png`]) if (existsSync(join(folder, file))) return join(folder, file);
  throw new Error(`${number} is missing in ${folder}`);
};
/** A drawing of the ministry, with the deep red and the yellow of the real sheets. */
async function official(number) {
  const file = quebec(number);
  if (file.endsWith(".png")) return file;
  const picture = Buffer.from(
    readFileSync(file, "utf8")
      .replace(/#(ee2a2a|c0111e)/gi, "#b5102a")
      .replace(/#ffd520/gi, "#fdc80b")
      .replace(/#cdff00/gi, "#c9f000"),
  );
  return sharp(picture, { density: 300 }).trim().png().toBuffer();
}
const px = 235;
const signs = {
  stop: ["P-010-fr", [0.66, 0.66], { shape: "octagon" }],
  yield: ["P-020-1", [0.75, 0.66], { shape: "yield" }],
  max30: ["P-070-2-30", [0.45, 0.6]],
  max40: ["P-070-2-40", [0.45, 0.6]],
  max50: ["P-070-2-50", [0.45, 0.6]],
  noEntry: ["P-040-1", [0.6, 0.6]],
  bumpHere: ["D-240-P-10-D", [0.6, 0.3], { under: "#fdc80b" }],
  walkers: ["D-270-2-D", [0.82, 0.82], { shape: "diamond", under: "#fdc80b" }],
  players: ["D-270-3-D", [0.82, 0.82], { shape: "diamond", under: "#fdc80b" }],
  pupils: ["D-270-1-D", [0.82, 0.82], { shape: "diamond", under: "#c9f000" }],
  stopAhead: ["D-010-1-fr", [0.82, 0.82], { shape: "diamond", under: "#fdc80b" }],
  oneWay: ["P-080-1-D", [0.75, 0.25], { under: "#fff" }],
};
for (const [name, [number, size, how]] of Object.entries(signs))
  await face(name, await official(number), size, Math.round(size[1] * px * (name === "stop" ? 1.25 : 1)), how);

const frame = (w, h, body, ground = "#fff", ink = "#111") =>
  svg(w * 1000, h * 1000, `<rect width="100%" height="100%" fill="${ground}"/><rect x="14" y="14" width="${w * 1000 - 28}" height="${h * 1000 - 28}" rx="30" fill="none" stroke="${ink}" stroke-width="12"/>${body}`);
/** A bent arrow: its path, and the point and heading of its head. */
const arrow = (path, [x, y, turn], wide = 44) =>
  `<path d="${path}" fill="none" stroke="#111" stroke-width="${wide}"/><path transform="translate(${x} ${y}) rotate(${turn})" d="M-${wide * 1.45} 0 L0 -${wide * 1.9} L${wide * 1.45} 0Z" fill="#111"/>`;
const allowed = `<circle cx="300" cy="300" r="222" fill="none" stroke="#007a46" stroke-width="46"/>`;
const barred = `<circle cx="300" cy="300" r="222" fill="none" stroke="#b5102a" stroke-width="46"/><path d="M143 143L457 457" stroke="#b5102a" stroke-width="46"/>`;
const mirror = (body) => `<g transform="translate(600 0) scale(-1 1)">${body}</g>`;
const ahead = arrow("M300 440V240", [300, 246, 0]);
const right = arrow("M250 430V330Q250 270 310 270H340", [336, 270, 90]);
const either = arrow("M300 440V350Q300 270 380 262", [372, 262, 80], 40);
const straightOrRight = arrow("M265 440V230", [265, 236, 0], 38) + arrow("M265 400V380Q265 320 330 320H350", [346, 320, 90], 38);
const drawn = {
  straightOnly: allowed + ahead,
  rightOnly: allowed + right,
  leftOnly: allowed + mirror(right),
  leftOrRight: allowed + either + mirror(either),
  straightOrRight: allowed + straightOrRight,
  straightOrLeft: allowed + mirror(straightOrRight),
  noLeft: mirror(right) + barred,
  noTurnBack: arrow("M355 430V270Q355 200 300 200Q245 200 245 270V330", [245, 324, 180], 40) + barred,
};
for (const [name, body] of Object.entries(drawn)) await face(name, frame(0.6, 0.6, body), [0.6, 0.6], 138);

// The shapes of a walker and of two pupils come from the warning signs.
const inkOf = async (number) => {
  const { data, info } = await sharp(await official(number)).resize(700, 700).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const middle = [];
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % info.width,
      y = Math.floor(i / 4 / info.width);
    // Inside the black line along the edge.
    const inside = Math.abs(x - 350) + Math.abs(y - 350) < 300;
    middle.push(17, 17, 17, inside && data[i + 3] > 128 ? Math.max(0, Math.min(255, 300 - 2 * Math.max(data[i], data[i + 1]))) : 0);
  }
  return sharp(Buffer.from(middle), { raw: { width: 700, height: 700, channels: 4 } }).trim().png().toBuffer();
};
const over = (ground, picture, box) =>
  sharp(picture)
    .resize(box[2], box[3], { fit: "contain", background: "#0000" })
    .png()
    .toBuffer()
    .then((input) => sharp(ground).composite([{ input, left: box[0], top: box[1] }]).png().toBuffer());
await face(
  "noWalkers",
  await sharp(await over(frame(0.6, 0.6, ""), await inkOf("D-270-2-D"), [170, 130, 260, 340])).composite([{ input: svg(600, 600, barred) }]).png().toBuffer(),
  [0.6, 0.6],
  138,
);
const house = "M0 300L300 0L600 300V600H0Z";
await face(
  "school",
  await over(
    svg(600, 600, `<rect width="600" height="600" fill="#c9f000"/><path d="${house}" transform="translate(18 24) scale(.94 .94)" fill="none" stroke="#111" stroke-width="12" stroke-linejoin="round"/>`),
    await inkOf("D-270-1-D"),
    [95, 150, 410, 390],
  ),
  [0.6, 0.6],
  150,
  { shape: "house" },
);
await face(
  "keepRight",
  frame(
    0.6,
    0.75,
    // The nose of the island, and an arrow that widens on its way past it.
    `<path d="M85 165Q152 135 220 165V330Q212 440 152 505Q92 440 85 330Z" fill="#111"/><path d="M256 660V530C256 470 300 430 345 375C385 325 408 290 412 225H468C464 320 436 370 392 425C340 490 282 510 274 560V660Z" fill="#111"/><path d="M340 240L446 85L540 240Z" fill="#111"/>`,
  ),
  [0.6, 0.75],
  168,
);
await face(
  "hazard",
  svg(300, 600, `<rect width="300" height="600" fill="#fdc80b"/>` + [-1, 0, 1, 2, 3, 4].map((i) => `<path d="M0 ${i * 200 - 90}L300 ${i * 200 + 110}V${i * 200 + 210}L0 ${i * 200 + 10}Z" fill="#111"/>`).join("")),
  [0.3, 0.6],
  132,
);

/** A bicycle seen from its side, in a box of 100 by 70. */
const bicycle = (x, y, scale, ink, line = 6) =>
  `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${ink}" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round"><circle cx="22" cy="48" r="19"/><circle cx="78" cy="48" r="19"/><path d="M22 48L37 18H68L48 47L37 18L33 8M48 47H22M78 48L65 7L76 4M26 7H41"/></g>`;
await face(
  "bikeRoute",
  svg(450, 600, `<rect width="450" height="600" fill="#00703c"/><rect x="14" y="14" width="422" height="572" rx="26" fill="none" stroke="#fff" stroke-width="12"/><rect y="372" width="450" height="12" fill="#fff"/><path d="M225 550V440" stroke="#fff" stroke-width="34"/><path d="M175 470L225 402L275 470Z" fill="#fff"/>` + bicycle(75, 80, 3, "#fff", 7)),
  [0.45, 0.6],
  140,
);
await face(
  "bikeLane",
  frame(0.6, 0.75, `<rect x="14" y="14" width="572" height="330" rx="30" fill="#111"/><path d="M300 60L395 180L300 300L205 180Z" fill="none" stroke="#fff" stroke-width="30"/>` + bicycle(110, 420, 3.8, "#111")),
  [0.45, 0.5625],
  168,
);
const diamond = (body) =>
  svg(850, 850, `<rect width="850" height="850" fill="#fdc80b"/><rect x="141" y="141" width="568" height="568" rx="36" transform="rotate(45 425 425)" fill="none" stroke="#111" stroke-width="13"/>${body}`);
const car = `<path d="M232 392V350Q234 330 262 326L332 316Q372 270 398 262H494Q520 264 556 312L604 322Q622 328 622 350V392H584A34 34 0 0 0 516 392H338A34 34 0 0 0 270 392ZM358 314H432V278H402Q384 284 358 314ZM446 314H530Q508 284 490 278H446Z" fill="#111" fill-rule="evenodd"/><circle cx="304" cy="394" r="25" fill="#111"/><circle cx="550" cy="394" r="25" fill="#111"/>`;
await face("bump", diamond(`<path d="M185 500V470C290 462 330 372 425 372C520 372 560 462 665 470V500Z" fill="#111"/>`), [0.82, 0.82], 192, { shape: "diamond", under: "#fdc80b" });
await face("shareRoad", diamond(car + bicycle(287, 470, 2.75, "#111")), [0.82, 0.82], 192, { shape: "diamond", under: "#fdc80b" });
await face(
  "lightsAhead",
  diamond(`<rect x="345" y="215" width="160" height="420" rx="40" fill="#111"/>` + ["#b5102a", "#fdc80b", "#00854a"].map((c, i) => `<circle cx="425" cy="${290 + i * 135}" r="50" fill="${c}"/>`).join("")),
  [0.82, 0.82],
  192,
  { shape: "diamond", under: "#fdc80b" },
);
await face(
  "noTrucks",
  frame(
    0.6,
    0.9,
    `<path d="M242 215H450V365H242ZM150 345V292L182 250H232V365H150Z" fill="#111"/>${[195, 395].map((x) => `<circle cx="${x}" cy="374" r="27" fill="#111" stroke="#fff" stroke-width="8"/>`).join("")}${barred}` +
      ["EXCEPTÉ", "LIVRAISON", "LOCALE"].map((t, i) => `<text x="300" y="${632 + i * 92}" font-family="Avenir Next Condensed" font-stretch="condensed" font-weight="600" font-size="88" letter-spacing="6" text-anchor="middle" fill="#111">${t}</text>`).join(""),
  ),
  [0.6, 0.9],
  207,
);

// The tab that shows which roads of a crossing stop, as the driver sees them.
const octagon = await sharp(await official("P-010-fr")).resize(104, 104).png().toBuffer();
// All that a crossing of three or four roads can need, since one on the edge has streets of the next area.
const tabs = ["s", "o", "-"].flatMap((a, _, ways) => ways.flatMap((b) => ways.map((c) => a + b + c))).filter((tab) => tab.includes("s") && !/-.*-/.test(tab));
for (const tab of tabs.sort()) {
  const arms = [...tab, "s"];
  // Left, ahead, right and the driver's own road below.
  const spots = [[20, 148, 90], [148, 20, 180], [276, 148, 270], [148, 276, 0]];
  const roads = arms
    .map((a, i) => (a === "-" ? "" : `<rect x="140" y="140" width="${i % 2 ? 120 : 248}" height="120" fill="#fff" transform="${["rotate(180 200 200)", "rotate(270 200 200)", "", "rotate(90 200 200)"][i]}"/>`))
    .join("")
    .replaceAll('width="120"', 'width="248"');
  const layers = [];
  for (const [i, a] of arms.entries())
    if (a === "s") layers.push({ input: await sharp(octagon).rotate(spots[i][2]).png().toBuffer(), left: spots[i][0], top: spots[i][1] });
  const ground = svg(400, 400, `<rect width="400" height="400" fill="#fff"/><rect x="9" y="9" width="382" height="382" rx="26" fill="#b5102a"/><rect x="140" y="140" width="120" height="120" fill="#fff"/>${roads}`);
  await face("stops " + tab, await sharp(ground).composite(layers).png().toBuffer(), [0.36, 0.36], 108);
}

// ---- Bus stops -------------------------------------------------------------------------------

const blue = "#1d86b8",
  busDraft = 1100;
const wideBus = busParts.width * busDraft;
const letters = `font-family="PT Sans Narrow" font-stretch="condensed" font-weight="700"`;
await face(
  "busHead",
  svg(wideBus, busParts.head * busDraft, `<rect width="100%" height="100%" fill="${blue}"/><g transform="translate(24 10) scale(1.02)" fill="none" stroke="#fff" stroke-width="4"><rect x="2" y="2" width="42" height="50" rx="9"/><path d="M7 10H39V32H7Z" fill="none"/><path d="M8 53V60H15V53M31 53V60H38V53" fill="#fff"/><circle cx="11" cy="42" r="2.4" fill="#fff"/><circle cx="35" cy="42" r="2.4" fill="#fff"/></g><g transform="translate(${wideBus - 78} 12)" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><circle cx="22" cy="5" r="4.5" fill="#fff" stroke="none"/><path d="M22 14V33H40L48 50L54 47M22 22H36"/><path d="M14 27A17 17 0 1 0 38 46"/></g>`),
  [busParts.width, busParts.head],
  Math.round(busParts.head * 530),
  part,
);
await face(
  "busFoot",
  await (async () => {
    const mark = await sharp(readFileSync(join(folder, "stm.svg")), { density: 200 }).trim().toBuffer({ resolveWithObject: true });
    // Only the emblem and its three letters, which stand at the right of the whole mark.
    const from = Math.round(mark.info.width * 0.672);
    const logo = await sharp(mark.data).extract({ left: from, top: 0, width: mark.info.width - from, height: mark.info.height }).resize({ height: 48 }).png().toBuffer({ resolveWithObject: true });
    return sharp(svg(wideBus, busParts.foot * busDraft, `<rect width="100%" height="100%" fill="#f7f7f4"/><text x="16" y="44" ${letters} font-size="21" fill="#1b1b1b">stm.info  |  514 288-6287</text>`))
      .composite([{ input: logo.data, left: Math.round(wideBus - logo.info.width - 14), top: 8 }])
      .png()
      .toBuffer();
  })(),
  [busParts.width, busParts.foot],
  Math.round(busParts.foot * 530),
  part,
);
const rows = new Set(wayside.lines.flatMap(([, , ...calls]) => calls));
for (const call of ["", ...[...rows].sort()]) {
  const [line, way = ""] = call.split(" ");
  const night = /^3\d\d$/.test(line);
  const h = busParts.row * busDraft;
  const box = call
    ? `<rect x="14" y="8" width="${wideBus * 0.47}" height="${h - 18}" rx="7" fill="${night ? "#1c1c1e" : blue}"/><text x="26" y="${h - 25}" ${letters} font-size="66" fill="#fff">${line}</text><text x="${14 + wideBus * 0.47 - 9}" y="31" ${letters} font-size="21" text-anchor="end" fill="#fff">${way.toUpperCase()}</text>${night ? `<text x="${wideBus * 0.55}" y="30" ${letters} font-size="22" fill="#1c1c1e">Nuit</text>` : ""}`
    : "";
  await face(
    "bus " + call,
    svg(wideBus, h, `<rect width="100%" height="100%" fill="#f7f7f4"/>${box}<rect x="14" y="${h - 2}" width="${wideBus - 90}" height="1.6" fill="#8b8b8b"/>`),
    [busParts.width, busParts.row],
    Math.round(busParts.row * 530),
    part,
  );
}

// ---- The board of Parc Villeray, and the back of every sign ------------------------------------

{
  const ink = "#f3f1ea";
  const line = (x, y, size, text, weight = 400, anchor = "start") =>
    `<text x="${x}" y="${y}" font-family="Avenir Next" font-weight="${weight}" font-size="${size}" text-anchor="${anchor}" fill="${ink}">${text}</text>`;
  const story = [
    "Soldat, greffier, notaire et membre",
    "important du Conseil souverain de la",
    "Nouvelle-France pendant 30 ans.",
    "Son nom a été attribué au village de",
    "Villeray (1896-1905), devenu un quartier",
    "de Montréal après son annexion.",
  ];
  const board = svg(
    1000,
    1000,
    `<rect width="1000" height="1000" fill="#5b554a"/><rect width="62" height="1000" fill="#e8483f"/>` +
      line(105, 115, 82, "Parc", 700) + line(105, 200, 82, "Villeray", 700) +
      line(105, 320, 42, "Louis Rouer de Villeray", 600) + line(105, 366, 42, "(1629-1700)", 600) +
      story.map((t, i) => line(105, 450 + i * 47, 40, t, 500)).join("") +
      ["Villeray", "Saint-Michel", "Parc-Extension"].map((t, i) => line(600, 775 + i * 27, 24, t, 500, "end")).join("") +
      line(590, 895, 62, "Montréal", 700, "end") +
      line(105, 968, 26, "Entretien : 311", 500) + line(965, 968, 26, "Accès interdit de 0 h à 6 h", 500, "end"),
  );
  const mark = await sharp(emblem).resize(78, 78, { fit: "contain", background: "#0000" }).png().toBuffer();
  await face("parcVilleray", await sharp(board).composite([{ input: mark, left: 604, top: 832 }]).png().toBuffer(), [1, 1], 330);
}
await face("back", svg(8, 8, `<rect width="8" height="8" fill="#8f9496"/>`), [1, 1], 8);
await face(
  "poster",
  svg(184, 276, `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2b23c"/><stop offset=".6" stop-color="#c4572e"/><stop offset="1" stop-color="#5a2a4a"/></linearGradient><rect width="184" height="276" fill="url(#g)"/><g font-family="Helvetica Neue" font-weight="800" font-size="40" text-anchor="middle" fill="#fff4e0"><text x="92" y="84">L’ÉTÉ</text><text x="92" y="132" textLength="160">AU PARC</text></g><circle cx="92" cy="196" r="40" fill="#fff4e0"/>`),
  [1.12, 1.72],
  240,
);

// ---- The sheet -------------------------------------------------------------------------------

let x = 0,
  y = 0,
  shelf = 0;
const areas = {},
  layers = [];
for (const f of [...faces].sort((a, b) => b.h - a.h || a.name.localeCompare(b.name))) {
  const [w, h] = [f.w + pad * 2, f.h + pad * 2];
  if (x + w > sheet) [x, y, shelf] = [0, y + shelf, 0];
  shelf = Math.max(shelf, h);
  if (y + h > sheet) throw new Error(`${f.name} finds no room on the sheet`);
  layers.push({ input: f.data, left: x, top: y });
  areas[f.name] = {
    area: [x + pad, y + pad, f.w, f.h].map((v) => +(v / sheet).toFixed(6)),
    size: f.size.map((v) => +v.toFixed(4)),
    ...(f.shape === "plate" ? {} : { shape: f.shape }),
  };
  x += w;
}
const whole = await sharp({ create: { width: sheet, height: sheet, channels: 3, background: "#777" } }).composite(layers).png().toBuffer();
const painted = await sharp(whole).linear(outdoors, 0).png().toBuffer();
for (const [name, size] of [["faces", sheet], ["faces-phone", 1448]])
  await sharp(painted).resize(size, size).webp({ quality: 90, effort: 6 }).toFile(fileURLToPath(new URL(`signs/${name}.webp`, files)));
writeFileSync(new URL("signs/faces.json", files), JSON.stringify(areas));
console.log(`${faces.length} faces, ${Math.round(((y + shelf) / sheet) * 100)} percent of the sheet`);
