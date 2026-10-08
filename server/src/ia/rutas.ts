import { Router, type Request } from "express";
import rateLimit from "express-rate-limit";
import { GuardarAccesoEntrada, ModelosEntrada } from "@der/shared";
import { asincrono } from "../asincrono.js";
import { requiereSesion } from "../auth/middleware.js";
import { config } from "../config.js";
import { ErrorIA } from "./errores.js";
import { eliminarAcceso, estadoAcceso, guardarAcceso, listarModelos, probarAcceso } from "./servicio.js";

interface OpcionesRutas {
  /** Solicitudes al proveedor permitidas por usuario cada diez minutos. */
  limite?: number;
}

/**
 * HU-18. Acceso a IA de la cuenta en sesión, para ambos roles. Las rutas solo
 * actúan sobre req.usuario: ninguna recibe el id de otra cuenta.
 *
 * Es una fábrica para que cada aplicación tenga su propio límite de solicitudes.
 */
export function crearRutasAccesoIA({ limite = config.esPrueba ? 1000 : 20 }: OpcionesRutas = {}) {
  const rutas = Router();
  rutas.use(requiereSesion);

  // Solo en las rutas que llaman al proveedor, contado por usuario y no por IP.
  const limiteProveedor = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: limite,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => `usuario:${req.usuario!.id}`,
    handler: (_req, _res, next) => next(new ErrorIA("limite-local")),
  });

  rutas.get("/", (req, res) => {
    res.json({ acceso: estadoAcceso(req.usuario!.id) });
  });

  rutas.post(
    "/modelos",
    limiteProveedor,
    asincrono(async (req, res) => {
      const entrada = ModelosEntrada.parse(req.body);
      res.json({ modelos: await listarModelos(req.usuario!.id, entrada) });
    }),
  );

  rutas.put(
    "/",
    limiteProveedor,
    asincrono(async (req, res) => {
      const entrada = GuardarAccesoEntrada.parse(req.body);
      res.json({ acceso: await guardarAcceso(req.usuario!.id, entrada) });
    }),
  );

  rutas.post(
    "/probar",
    limiteProveedor,
    asincrono(async (req, res) => {
      res.json(await probarAcceso(req.usuario!.id));
    }),
  );

  rutas.delete("/", (req, res) => {
    eliminarAcceso(req.usuario!.id);
    res.status(204).end();
  });

  return rutas;
}
