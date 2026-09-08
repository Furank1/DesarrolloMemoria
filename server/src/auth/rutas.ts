import { Router } from "express";
import rateLimit from "express-rate-limit";
import { LoginEntrada, RegistroEntrada } from "@der/shared";
import { config } from "../config.js";
import { requiereSesion } from "./middleware.js";
import { iniciarSesion, registrar } from "./servicio.js";

export const rutasAuth = Router();

// Frena intentos repetidos de inicio de sesión y registro desde una misma IP.
const limiteAcceso = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.esPrueba ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
});

/** HU-01 */
rutasAuth.post("/registro", limiteAcceso, (req, res) => {
  const datos = RegistroEntrada.parse(req.body);
  const usuario = registrar(datos);
  res.status(201).json({ usuario });
});

/** HU-02 */
rutasAuth.post("/login", limiteAcceso, (req, res) => {
  const datos = LoginEntrada.parse(req.body);
  res.json(iniciarSesion(datos));
});

/** Devuelve el usuario de la sesión actual. El cliente lo usa al recargar la página. */
rutasAuth.get("/yo", requiereSesion, (req, res) => {
  res.json({ usuario: req.usuario });
});

/**
 * HU-02, cerrar sesión. Los JWT no se pueden invalidar del lado del servidor sin
 * una lista de revocación; el cierre efectivo lo hace el cliente al descartar el
 * token. Esta ruta existe para que el flujo quede explícito en la API.
 */
rutasAuth.post("/logout", requiereSesion, (_req, res) => {
  res.status(204).end();
});
