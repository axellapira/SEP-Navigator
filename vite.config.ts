import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { cpSync } from "node:fs";
export default defineConfig({
  base: "./",
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.embedding-work/**",
      ],
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [
    react(),
    tailwind(),
    {
      name: "classic",
      apply: "build",
      closeBundle() {
        if (process.env.STORYBOOK) return;
        for (const file of [
          "classic.html",
          "js",
          "css",
          "data.json",
          "SEP-LOGO.jpg",
        ])
          cpSync(file, "dist/" + file, { recursive: true });
      },
    },
  ],
});
