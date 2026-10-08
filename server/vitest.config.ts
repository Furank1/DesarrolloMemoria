import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    env: {
      NODE_ENV: "test",
      DB_RUTA: ":memory:",
      JWT_SECRETO: "secreto-de-prueba-no-usar-en-produccion",
      DOCENTE_NOMBRE: "Docente de prueba",
      DOCENTE_CORREO: "docente@prueba.cl",
      DOCENTE_CONTRASENA: "Docente123",
      // 32 bytes en base64, solo para pruebas.
      IA_CLAVE_MAESTRA: "cHJ1ZWJhcy1zb2xhbWVudGUtY2xhdmUtZGUtMzItYmI=",
    },
  },
});
