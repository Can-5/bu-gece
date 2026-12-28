import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  plugins: [viteSingleFile()],
  // Without this, a PostCSS file in any folder above would be used.
  css: { postcss: {} },
  build: { target: "es2022" },
});
