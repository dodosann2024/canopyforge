import { defineConfig } from "vite";

const pages = process.env.GITHUB_PAGES === "true";

export default defineConfig({
  // GitHub Pages serves this project at /canopyforge/. Local `vite` and
  // `vite preview` keep relative URLs so the demo still works at the site root.
  base: pages ? "/canopyforge/" : "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
});
