import { z } from "zod";

/** Los dos roles de la plataforma. El docente es una cuenta única. */
export const Rol = z.enum(["estudiante", "docente"]);
export type Rol = z.infer<typeof Rol>;

/** Estado de una cuenta. Solo el docente puede cambiarlo, y solo en cuentas de estudiante. */
export const EstadoCuenta = z.enum(["activa", "desactivada"]);
export type EstadoCuenta = z.infer<typeof EstadoCuenta>;

/** Datos de un usuario tal como los expone la API. Nunca incluye la contraseña ni la clave de IA. */
export const UsuarioPublico = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  correo: z.string().email(),
  rol: Rol,
  estado: EstadoCuenta,
});
export type UsuarioPublico = z.infer<typeof UsuarioPublico>;
