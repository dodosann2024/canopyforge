import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  // GitHub Pages serves this project at /canopyforge/. Local dev keeps relative URLs.
  base: mode === "pages" ? "/canopyforge/" : "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
}));
