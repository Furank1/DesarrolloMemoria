import type { NextFunction, Request, Response } from "express";
import type { Rol, UsuarioPublico } from "@der/shared";
import { ErrorHttp } from "../errores.js";
import { leerSesion } from "./jwt.js";
import { buscarPorId } from "./servicio.js";

declare global {
  // Es la forma que define @types/express para extender Request.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioPublico;
    }
  }
}

/**
 * Exige un token válido y carga el usuario en req.usuario. Vuelve a leer la
 * cuenta en cada petición para que una desactivación surta efecto de inmediato,
 * aunque el token siga vigente (HU-05).
 */
export function requiereSesion(req: Request, _res: Response, next: NextFunction): void {
  const cabecera = req.header("authorization") ?? "";
  const token = cabecera.startsWith("Bearer ") ? cabecera.slice(7) : "";
  const carga = token ? leerSesion(token) : null;
  if (!carga) return next(new ErrorHttp(401, "Debes iniciar sesión."));
  const usuario = buscarPorId(carga.sub);
  if (!usuario) return next(new ErrorHttp(401, "La cuenta ya no existe."));
  if (usuario.estado === "desactivada") return next(new ErrorHttp(403, "Esta cuenta está desactivada."));
  req.usuario = usuario;
  next();
}

/** Exige además que el usuario tenga uno de los roles indicados. */
export function requiereRol(...roles: Rol[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    requiereSesion(req, res, (err?: unknown) => {
      if (err) return next(err);
      if (!req.usuario || !roles.includes(req.usuario.rol)) {
        return next(new ErrorHttp(403, "No tienes permiso para esta acción."));
      }
      next();
    });
  };
}
