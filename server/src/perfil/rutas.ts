import { Router } from "express";
import { CambioContrasenaEntrada, PerfilEntrada } from "@der/shared";
import { requiereSesion } from "../auth/middleware.js";
import { actualizarPerfil, cambiarContrasena } from "./servicio.js";

export const rutasPerfil = Router();

rutasPerfil.use(requiereSesion);

/** HU-04. Nombre y correo. */
rutasPerfil.patch("/", (req, res) => {
  const datos = PerfilEntrada.parse(req.body);
  res.json({ usuario: actualizarPerfil(req.usuario!.id, datos) });
});

/** HU-04. Contraseña. */
rutasPerfil.put("/contrasena", (req, res) => {
  const datos = CambioContrasenaEntrada.parse(req.body);
  cambiarContrasena(req.usuario!.id, datos);
  res.status(204).end();
});
