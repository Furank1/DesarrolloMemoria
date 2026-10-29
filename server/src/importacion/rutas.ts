import express, { Router, type Request } from "express";
import rateLimit from "express-rate-limit";
import { ImportarImagenEntrada, TAMANO_MAX_IMAGEN } from "@der/shared";
import { asincrono } from "../asincrono.js";
import { requiereRol } from "../auth/middleware.js";
import { config } from "../config.js";
import { ErrorIA } from "../ia/errores.js";
import { idDeRuta } from "../parametros.js";
import { importarImagen } from "./servicio.js";

interface OpcionesRutas {
  /** Conversiones permitidas cada diez minutos. */
  limite?: number;
}

/** La imagen va en base64 dentro del JSON: ocupa un tercio más que el archivo. */
const LIMITE_CUERPO = Math.ceil((TAMANO_MAX_IMAGEN * 4) / 3) + 64 * 1024;

/**
 * HU-23 y HU-24. Solo el docente, desde el editor de ejercicios. Se monta
 * antes del lector de JSON general de la aplicación, que admite cuerpos mucho
 * más chicos. Es una fábrica para que cada aplicación tenga su propio límite
 * y su propio registro de conversiones en curso.
 */
export function crearRutasImportacion({ limite = config.esPrueba ? 1000 : 20 }: OpcionesRutas = {}) {
  const rutas = Router();
  rutas.use(requiereRol("docente"));
  rutas.use(express.json({ limit: LIMITE_CUERPO }));

  /** Una conversión a la vez por cuenta. */
  const enCurso = new Set<number>();

  const limiteSolicitudes = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: limite,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => `usuario:${req.usuario!.id}`,
    handler: (_req, _res, next) => next(new ErrorIA("limite-local")),
  });

  /** HU-23. Convertir una imagen en un borrador del diagrama de referencia. */
  rutas.post(
    "/:ejercicioId",
    limiteSolicitudes,
    asincrono(async (req, res) => {
      const usuarioId = req.usuario!.id;
      const ejercicioId = idDeRuta(req.params.ejercicioId, "No existe un ejercicio con ese identificador.");
      const entrada = ImportarImagenEntrada.parse(req.body);
      if (enCurso.has(usuarioId)) throw new ErrorIA("en-curso");
      enCurso.add(usuarioId);
      // Igual que en la retroalimentación: si el navegador cancela, se cancela la llamada al proveedor.
      const control = new AbortController();
      const alCerrar = () => {
        if (!res.writableFinished) control.abort();
      };
      res.on("close", alCerrar);
      try {
        res.json({ importacion: await importarImagen(usuarioId, ejercicioId, entrada, control.signal) });
      } finally {
        enCurso.delete(usuarioId);
        res.off("close", alCerrar);
      }
    }),
  );

  return rutas;
}
