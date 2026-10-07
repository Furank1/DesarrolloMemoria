/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Los mismos puertos que server/.env (cliente 5173, API 3000). Las
    // instancias de scripts/dev-estetica.mjs y dev-verificacion.mjs los cambian.
    port: Number(process.env.PUERTO_CLIENTE ?? 5173),
    strictPort: true,
    proxy: {
      "/api": process.env.API_DESTINO ?? "http://localhost:3000",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
  },
});
