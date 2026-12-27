import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Os testes de integração sobem um segundo servidor com outra pasta de
  // build, para conviver com o `npm run dev` aberto.
  distDir: process.env.BORD_DIST_DIR ?? ".next",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
