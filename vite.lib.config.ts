import { defineConfig, type Plugin } from "vite";

/** The React entry uses the built library next to it, so a page never ends up with two copies of it. */
const shareLibrary: Plugin = {
  name: "share-library",
  enforce: "pre",
  resolveId: (id, importer) => (id === "../index" && importer?.includes("/src/r3f/") ? { id: "./canopyforge.js", external: true } : null),
};

export default defineConfig({
  plugins: [shareLibrary],
  build: {
    target: "es2022",
    sourcemap: true,
    lib: {
      entry: {
        canopyforge: "src/index.ts",
        core: "src/core/index.ts",
        glb: "src/glb/index.ts",
        r3f: "src/r3f/index.ts",
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: ["three", /^three\//, "react", "@react-three/fiber"],
    },
    outDir: "dist",
    emptyOutDir: true,
  },
});
