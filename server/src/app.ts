import cors from "cors";
import express from "express";
import path from "node:path";
import { rutasAuth } from "./auth/rutas.js";
import { config } from "./config.js";
import { rutasCuentas } from "./cuentas/rutas.js";
import { rutasDiagramas } from "./diagramas/rutas.js";
import { rutasEjercicios } from "./ejercicios/rutas.js";
import { manejadorErrores } from "./errores.js";
import { rutasGrupos } from "./grupos/rutas.js";
import { crearRutasAccesoIA } from "./ia/rutas.js";
import { rutasPerfil } from "./perfil/rutas.js";
import { rutasResolucion } from "./resolucion/rutas.js";
import { crearRutasRetroalimentacion } from "./retroalimentacion/rutas.js";

interface OpcionesApp {
  /** Carpeta del cliente compilado. Si se indica, la aplicación también lo entrega. */
  clienteDist?: string | null;
}

/** Construye la aplicación Express sin levantarla. Las pruebas la usan directamente. */
export function crearApp({ clienteDist = config.clienteDist }: OpcionesApp = {}) {
  const app = express();
  app.disable("x-powered-by");
  // Desplegada, la aplicación queda detrás del proxy del alojamiento: la IP
  // real del visitante (la que usa el límite de intentos) llega en X-Forwarded-For.
  if (config.esProduccion) app.set("trust proxy", 1);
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
  app.use("/api/resolucion", rutasResolucion);
  app.use("/api/acceso-ia", crearRutasAccesoIA());
  app.use("/api/retroalimentacion", crearRutasRetroalimentacion());

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Ruta no encontrada." });
  });

  if (clienteDist) {
    // Los archivos de assets/ llevan un hash en el nombre, así que se pueden guardar sin vencimiento.
    // Uno que ya no existe (una versión anterior) responde 404, no la página.
    app.use("/assets", express.static(path.join(clienteDist, "assets"), { immutable: true, maxAge: "1y" }), (_req, res) => {
      res.sendStatus(404);
    });
    app.use(express.static(clienteDist, { index: false }));
    // Cualquier otra ruta es del cliente (React Router), que resuelve la vista.
    app.get("*", (_req, res) => {
      res.set("Cache-Control", "no-cache").sendFile(path.join(clienteDist, "index.html"));
    });
  }
  app.use(manejadorErrores);
  return app;
}
