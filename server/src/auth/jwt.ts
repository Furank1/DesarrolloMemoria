import jwt from "jsonwebtoken";
import type { Rol } from "@der/shared";
import { config } from "../config.js";

export interface CargaSesion {
  sub: number;
  rol: Rol;
}

export function firmarSesion(carga: CargaSesion): string {
  return jwt.sign(carga, config.jwtSecreto, { expiresIn: `${config.jwtHoras}h` });
}

/** Devuelve la carga si el token es válido y no ha expirado; null en cualquier otro caso. */
export function leerSesion(token: string): CargaSesion | null {
  try {
    const decodificado = jwt.verify(token, config.jwtSecreto);
    if (typeof decodificado !== "object" || decodificado === null) return null;
    const { sub, rol } = decodificado as { sub?: unknown; rol?: unknown };
    if (typeof sub !== "number" || (rol !== "estudiante" && rol !== "docente")) return null;
    return { sub, rol };
  } catch {
    return null;
  }
}
