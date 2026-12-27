import "./leave-out.mjs";

export default {
  turbopack: { root: import.meta.dirname },
  output: "export",
  // The area that somebody works on, and the released ones that are not on this machine, for `place.ts`.
  env: { AREA: process.env.AREA ?? "", MISSING: process.env.MISSING ?? "" },
  devIndicators: false,
  poweredByHeader: false,
  images: { unoptimized: true },
};
