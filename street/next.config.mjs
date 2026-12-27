export default {
  turbopack: { root: import.meta.dirname },
  output: "export",
  // The area that somebody works on, for `place.ts`.
  env: { AREA: process.env.AREA ?? "" },
  devIndicators: false,
  poweredByHeader: false,
  images: { unoptimized: true },
};
