/**
 * The map's records written column by column: all the first numbers of a point together, all the
 * second ones, all the colours. Like things then stand side by side, and gzip makes half as much of
 * them as of the same records in JSON. A record is a tree, and every place in it has one column.
 */
type Value = null | boolean | number | string | Value[] | { [key: string]: Value };

/** How a value starts: a plain kind, a tuple with a place for each item, or the keys of an object. */
type Shape = "null" | "true" | "false" | "number" | "text" | "list" | "table" | number[] | Record<string, number>;
/** Where a run of whole numbers stands: its bytes, how many, how far back each one looks, and whether by planes. */
type Run = [at: number, bytes: number, count: number, back: number, planes: 0 | 1];
type Place = {
  shapes: Shape[];
  /** Which shape each value has, when they differ. */
  kinds?: Run;
  /** How many items the lists and tables hold. */
  sizes?: Run;
  /** What a list holds, and the names in a table. */
  item?: number;
  name?: number;
  numbers?: Run;
  decimals?: number;
  /** Numbers that no few decimals can write. */
  odd?: number[];
  words?: string[];
  text?: Run;
};
const MOST = 12;
const MANY = 40;
// An object by this name would set its own prototype, so its keys are given one by one.
const PROTO = "__proto__";

const plain = (v: Value) => v === null || typeof v !== "object";

/** Reads whole numbers back one by one, so that no file is unpacked twice in memory. */
function numbersOf(bytes: Uint8Array, [at, , count, back, planes]: Run): () => number {
  // The last few numbers, for those written as steps from them.
  const last = new Float64Array(back);
  let i = 0,
    k = at;
  return () => {
    let n = 0;
    if (planes) {
      const j = at + i;
      n = bytes[j] + bytes[j + count] * 256 + bytes[j + 2 * count] * 65536 + bytes[j + 3 * count] * 16777216;
    } else {
      let unit = 1,
        b;
      do {
        b = bytes[k++];
        n += (b & 127) * unit;
        unit *= 128;
      } while (b > 127);
    }
    n = n % 2 ? -(n + 1) / 2 : n / 2;
    if (back) {
      const slot = i % back;
      n += last[slot];
      last[slot] = n;
    }
    i++;
    return n;
  };
}

/**
 * Fills a list with fractions alone. Chrome settles how the lists made and filled by one piece of
 * code keep their items. Lists of fractions made here, away from those that also hold words, keep
 * the bare numbers. Elsewhere each fraction would be an object of its own.
 */
function fractions(length: number, read: (i: number) => unknown): unknown[] {
  const list = new Array(length);
  for (let i = 0; i < length; i++) list[i] = read(i);
  return list;
}

export function fromColumns(bytes: Uint8Array): unknown {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true);
  const places: Place[] = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + size)));
  const body = bytes.subarray(8 + size);
  const lone = ({ shapes }: Place) => shapes.length === 1 && shapes[0] === "number";
  // Whole numbers take half the room of fractions, so a few fractions among them stay objects.
  const mostly = (items: number[]) =>
    items.every((at) => lone(places[at])) &&
    items.filter((at) => places[at].decimals || places[at].odd).length * 3 >= Math.max(1, items.length);
  const readers = places.map((place) => {
    const { shapes, words, odd, item, name } = place;
    const run = (r?: Run) => r && numbersOf(body, r);
    const kinds = run(place.kinds),
      sizes = run(place.sizes)!,
      numbers = run(place.numbers)!,
      text = run(place.text)!;
    const unit = 10 ** (place.decimals ?? 0);
    let n = 0;
    const known = shapes.map((shape) =>
      typeof shape === "object" && !Array.isArray(shape) ? Object.entries(shape) : [],
    );
    const fractional = shapes.map((shape) =>
      Array.isArray(shape) ? mostly(shape) : shape === "list" && item !== undefined && mostly([item]),
    );
    return (): unknown => {
      const which = kinds ? kinds() : 0,
        shape = shapes[which];
      switch (shape) {
        case "number":
          return odd ? odd[n++] : numbers() / unit;
        case "text":
          return words![text()];
        case "null":
          return null;
        case "true":
          return true;
        case "false":
          return false;
        case "list": {
          if (fractional[which]) return fractions(sizes(), readers[item!]);
          const list = new Array(sizes()),
            read = readers[item!];
          for (let i = 0; i < list.length; i++) list[i] = read();
          return list;
        }
        case "table": {
          const table: Record<string, unknown> = {};
          for (let i = sizes(); i > 0; i--) put(table, readers[name!]() as string, readers[item!]());
          return table;
        }
      }
      if (Array.isArray(shape)) {
        if (fractional[which]) return fractions(shape.length, (i) => readers[shape[i]]());
        const tuple = new Array(shape.length);
        for (let i = 0; i < shape.length; i++) tuple[i] = readers[shape[i]]();
        return tuple;
      }
      const record: Record<string, unknown> = {};
      for (const [key, at] of known[which]) put(record, key, readers[at]());
      return record;
    };
  });
  return readers[0]();
}

function put(record: Record<string, unknown>, key: string, value: unknown) {
  if (key === PROTO)
    Object.defineProperty(record, key, { value, enumerable: true, configurable: true, writable: true });
  else record[key] = value;
}

const varints = (values: number[]) => {
  const out: number[] = [];
  for (let n of values) {
    for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) + 128);
    out.push(n);
  }
  return Uint8Array.from(out);
};
const planes = (values: number[]) => {
  const count = values.length,
    out = new Uint8Array(count * 4);
  values.forEach((n, i) => {
    for (let b = 0; b < 4; b++) out[b * count + i] = Math.floor(n / 256 ** b) % 256;
  });
  return out;
};

/** Writes a value; `weigh` tells how small some bytes become, to choose between ways to write a column. */
export function toColumns(value: unknown, weigh = (bytes: Uint8Array) => bytes.length): Uint8Array {
  type Draft = {
    shapes: Map<string, [number, Shape]>;
    kinds: number[];
    sizes: number[];
    item?: number;
    name?: number;
    /** Objects with different keys still share the places of those they have in common. */
    fields: Map<string, number>;
    numbers: number[];
    words: Map<string, number>;
    text: number[];
  };
  const drafts: Draft[] = [];
  const open = () =>
    drafts.push({ shapes: new Map(), kinds: [], sizes: [], fields: new Map(), numbers: [], words: new Map(), text: [] }) - 1;
  const field = ({ fields }: Draft, key: string) => {
    if (!fields.has(key)) fields.set(key, open());
    return fields.get(key)!;
  };
  const shaped = (d: Draft, key: string, make: () => Shape) => {
    let known = d.shapes.get(key);
    if (!known) d.shapes.set(key, (known = [d.shapes.size, make()]));
    d.kinds.push(known[0]);
    return known[1];
  };
  function write(v: Value, at: number) {
    const d = drafts[at];
    if (v === null || typeof v === "boolean") shaped(d, String(v), () => String(v) as Shape);
    else if (typeof v === "number") {
      shaped(d, "number", () => "number");
      d.numbers.push(v);
    } else if (typeof v === "string") {
      shaped(d, "text", () => "text");
      if (!d.words.has(v)) d.words.set(v, d.words.size);
      d.text.push(d.words.get(v)!);
    } else if (Array.isArray(v)) {
      if (v.length && v.length <= MOST && v.every(plain)) {
        const tuple = shaped(d, "tuple " + v.length, () => v.map(open)) as number[];
        v.forEach((x, i) => write(x, tuple[i]));
      } else {
        shaped(d, "list", () => "list");
        d.sizes.push(v.length);
        d.item ??= open();
        for (const x of v) write(x, d.item);
      }
    } else {
      const keys = Object.keys(v);
      if (keys.length > MANY || keys.includes(PROTO)) {
        shaped(d, "table", () => "table");
        d.sizes.push(keys.length);
        d.name ??= open();
        d.item ??= open();
        for (const k of keys) {
          write(k, d.name);
          write(v[k], d.item);
        }
      } else {
        const record = shaped(d, "keys " + JSON.stringify(keys), () =>
          Object.fromEntries(keys.map((k) => [k, field(d, k)])),
        ) as Record<string, number>;
        for (const k of keys) write(v[k], record[k]);
      }
    }
  }
  open();
  write(value as Value, 0);

  const parts: Uint8Array[] = [];
  let length = 0;
  const run = (values: number[]): Run | undefined => {
    if (!values.length) return;
    let best: { bytes: Uint8Array; weight: number; back: number; planes: 0 | 1 } | undefined;
    for (let back = 0; back <= 6; back++) {
      const steps = values.map((n, i) => {
        const step = back && i >= back ? n - values[i - back] : n;
        return step < 0 ? -step * 2 - 1 : step * 2;
      });
      const ways: [0 | 1, Uint8Array][] = [[0, varints(steps)]];
      if (steps.every((n) => n < 2 ** 32)) ways.push([1, planes(steps)]);
      for (const [way, bytes] of ways) {
        const weight = weigh(bytes);
        if (!best || weight < best.weight) best = { bytes, weight, back, planes: way };
      }
    }
    parts.push(best!.bytes);
    length += best!.bytes.length;
    return [length - best!.bytes.length, best!.bytes.length, values.length, best!.back, best!.planes];
  };
  const places = drafts.map((d): Place => {
    const shapes = [...d.shapes.values()].map(([, shape]) => shape);
    let decimals = 0;
    const whole = (n: number) => Math.round(n * 10 ** decimals);
    for (const n of d.numbers)
      while (decimals < 9 && whole(n) / 10 ** decimals !== n) decimals++;
    const exact = d.numbers.every(
      (n) => whole(n) / 10 ** decimals === n && Math.abs(whole(n)) < 2 ** 50,
    );
    return {
      shapes,
      kinds: shapes.length > 1 ? run(d.kinds) : undefined,
      sizes: run(d.sizes),
      item: d.item,
      name: d.name,
      ...(exact ? { numbers: run(d.numbers.map(whole)), decimals } : { odd: d.numbers }),
      words: d.words.size ? [...d.words.keys()] : undefined,
      text: run(d.text),
    };
  });
  const head = new TextEncoder().encode(JSON.stringify(places));
  const out = new Uint8Array(8 + head.length + length);
  out.set(new TextEncoder().encode(MARK));
  new DataView(out.buffer).setUint32(4, head.length, true);
  out.set(head, 8);
  let at = 8 + head.length;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** What a file in columns starts with, which no JSON does. */
const MARK = "COLS";
export const inColumns = (bytes: Uint8Array) =>
  [...MARK].every((letter, i) => bytes[i] === letter.charCodeAt(0));
