import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2022",
    sourcemap: true,
    lib: {
      entry: {
        canopyforge: "src/index.ts",
        core: "src/core/index.ts",
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: ["three", /^three\//],
    },
    outDir: "dist",
    emptyOutDir: true,
  },
});
