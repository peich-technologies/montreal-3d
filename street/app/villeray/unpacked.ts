import { breath } from "./breath.ts";
import { fromColumns, inColumns } from "./columns.ts";

/** Reads a map file: records in columns from a finished build, in JSON from the sources. */
export async function unpacked(file: Response): Promise<any> {
  const bytes = new Uint8Array(
    await new Response(
      file.body!.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
  // Several files may arrive between two frames.
  await breath().take();
  return inColumns(bytes)
    ? fromColumns(bytes)
    : JSON.parse(new TextDecoder().decode(bytes));
}

/** Reads a map file that an area may do without, or gives nothing. */
export async function perhaps(address: string, signal?: AbortSignal): Promise<any | undefined> {
  const file = await fetch(address, { signal });
  return file.ok ? unpacked(file) : undefined;
}
