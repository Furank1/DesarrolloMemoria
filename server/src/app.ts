import cors from "cors";
import express from "express";
import { rutasAuth } from "./auth/rutas.js";
import { config } from "./config.js";
import { rutasCuentas } from "./cuentas/rutas.js";
import { rutasDiagramas } from "./diagramas/rutas.js";
import { rutasEjercicios } from "./ejercicios/rutas.js";
import { manejadorErrores } from "./errores.js";
import { rutasGrupos } from "./grupos/rutas.js";
import { rutasPerfil } from "./perfil/rutas.js";

/** Construye la aplicación Express sin levantarla. Las pruebas la usan directamente. */
export function crearApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: config.origenCliente }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/salud", (_req, res) => {
    res.json({ ok: true });
  });
  app.use("/api/auth", rutasAuth);
  app.use("/api/perfil", rutasPerfil);
  app.use("/api/cuentas", rutasCuentas);
  app.use("/api/diagramas", rutasDiagramas);
  app.use("/api/ejercicios", rutasEjercicios);
  app.use("/api/grupos", rutasGrupos);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Ruta no encontrada." });
  });
  app.use(manejadorErrores);
  return app;
}
