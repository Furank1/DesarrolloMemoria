import { Router, type Request } from "express";
import rateLimit from "express-rate-limit";
import { asincrono } from "../asincrono.js";
import { requiereRol } from "../auth/middleware.js";
import { config } from "../config.js";
import { ErrorIA } from "../ia/errores.js";
import { idDeRuta } from "../parametros.js";
import { generarRetroalimentacion, historial, ultimasPorEjercicio } from "./servicio.js";

interface OpcionesRutas {
  /** Solicitudes de retroalimentación permitidas por estudiante cada diez minutos. */
  limite?: number;
}

const idDe = (valor: string | undefined) => idDeRuta(valor, "No existe un diagrama tuyo con ese identificador.");

/**
 * HU-19 a HU-22. Es una fábrica para que cada aplicación tenga su propio
 * límite de solicitudes y su propio registro de solicitudes en curso.
 */
export function crearRutasRetroalimentacion({ limite = config.esPrueba ? 1000 : 10 }: OpcionesRutas = {}) {
  const rutas = Router();
  rutas.use(requiereRol("estudiante"));

  /** Estudiantes con una solicitud en curso: una a la vez por cuenta. */
  const enCurso = new Set<number>();

  const limiteSolicitudes = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: limite,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => `usuario:${req.usuario!.id}`,
    handler: (_req, _res, next) => next(new ErrorIA("limite-local")),
  });

  /** HU-21. La última retroalimentación de cada ejercicio, para el inicio. Va antes de /:diagramaId. */
  rutas.get("/ultimas", (req, res) => {
    res.json({ ultimas: ultimasPorEjercicio(req.usuario!.id) });
  });

  /** HU-21. Historial de una solución. */
  rutas.get("/:diagramaId", (req, res) => {
    res.json({ retroalimentaciones: historial(req.usuario!.id, idDe(req.params.diagramaId)) });
  });

  /** HU-19. Pedir retroalimentación sobre la última versión guardada. */
  rutas.post(
    "/:diagramaId",
    limiteSolicitudes,
    asincrono(async (req, res) => {
      const usuarioId = req.usuario!.id;
      const diagramaId = idDe(req.params.diagramaId);
      if (enCurso.has(usuarioId)) throw new ErrorIA("en-curso");
      enCurso.add(usuarioId);
      // Si el navegador cancela o se desconecta, se cancela también la llamada al
      // proveedor. Es en la medida de lo posible: un proxy puede no avisar el cierre,
      // y el proveedor puede cobrar lo que ya procesó.
      const control = new AbortController();
      const alCerrar = () => {
        if (!res.writableFinished) control.abort();
      };
      res.on("close", alCerrar);
      try {
        const retroalimentacion = await generarRetroalimentacion(usuarioId, diagramaId, control.signal);
        res.status(201).json({ retroalimentacion });
      } finally {
        enCurso.delete(usuarioId);
        res.off("close", alCerrar);
      }
    }),
  );

  return rutas;
}
