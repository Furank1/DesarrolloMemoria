import { z } from "zod";
import { UsuarioPublico } from "./roles.js";

/**
 * Requisitos mínimos de la contraseña (HU-01, HU-03, HU-04): al menos ocho
 * caracteres, una mayúscula y un número. Se valida igual en cliente y servidor.
 */
export const Contrasena = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .regex(/[A-ZÁÉÍÓÚÑ]/, "La contraseña debe incluir al menos una mayúscula.")
  .regex(/[0-9]/, "La contraseña debe incluir al menos un número.");

export const Correo = z
  .string()
  .trim()
  .toLowerCase()
  .email("El correo no tiene un formato válido.");

export const Nombre = z
  .string()
  .trim()
  .min(2, "El nombre debe tener al menos 2 caracteres.")
  .max(80, "El nombre no puede superar los 80 caracteres.");

/** HU-01. El registro no pide rol: la cuenta se crea siempre como estudiante. */
export const RegistroEntrada = z.object({
  nombre: Nombre,
  correo: Correo,
  contrasena: Contrasena,
});
export type RegistroEntrada = z.infer<typeof RegistroEntrada>;

/** HU-02. */
export const LoginEntrada = z.object({
  correo: Correo,
  contrasena: z.string().min(1, "Ingresa tu contraseña."),
});
export type LoginEntrada = z.infer<typeof LoginEntrada>;

/** HU-03. Solicitud del enlace de recuperación. */
export const RecuperarEntrada = z.object({
  correo: Correo,
});
export type RecuperarEntrada = z.infer<typeof RecuperarEntrada>;

/** HU-03. Nueva contraseña definida desde el enlace. */
export const RestablecerEntrada = z.object({
  token: z.string().min(1, "Falta el código del enlace."),
  contrasena: Contrasena,
});
export type RestablecerEntrada = z.infer<typeof RestablecerEntrada>;

/**
 * HU-04. No incluye el rol: no se puede cambiar. La contraseña actual solo se
 * exige cuando cambia el correo, que es la credencial de acceso.
 */
export const PerfilEntrada = z.object({
  nombre: Nombre,
  correo: Correo,
  contrasenaActual: z.string().optional(),
});
export type PerfilEntrada = z.infer<typeof PerfilEntrada>;

/** HU-04. */
export const CambioContrasenaEntrada = z.object({
  actual: z.string().min(1, "Ingresa tu contraseña actual."),
  nueva: Contrasena,
});
export type CambioContrasenaEntrada = z.infer<typeof CambioContrasenaEntrada>;

export const SesionRespuesta = z.object({
  token: z.string(),
  usuario: UsuarioPublico,
});
export type SesionRespuesta = z.infer<typeof SesionRespuesta>;

/** Forma uniforme de los errores que devuelve la API. */
export const ErrorApi = z.object({
  error: z.string(),
  /** Errores por campo, cuando la falla es de validación. */
  campos: z.record(z.string()).optional(),
  /** Motivo del error cuando el cliente necesita distinguirlo, como en las operaciones con IA. */
  codigo: z.string().optional(),
});
export type ErrorApi = z.infer<typeof ErrorApi>;
