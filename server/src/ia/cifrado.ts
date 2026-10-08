import crypto from "node:crypto";
import type { ProveedorIA } from "@der/shared";
import { config } from "../config.js";
import { ErrorIA } from "./errores.js";

/**
 * Cifrado de las claves de IA de los usuarios (HU-18) con AES-256-GCM.
 *
 * Cada clave se cifra con un IV aleatorio propio y se guarda como
 * `v1.<iv>.<etiqueta>.<cifrado>` en base64url. Los datos adicionales
 * autenticados (AAD) atan el texto cifrado a su dueño y a su proveedor: si
 * alguien lo copia a otra fila o cambia el proveedor, el descifrado falla.
 */

const VERSION = "v1";
const LARGO_IV = 12;
const LARGO_ETIQUETA = 16;

export class ErrorDescifrado extends Error {
  constructor() {
    super("No se pudo descifrar la clave guardada.");
  }
}

/** La clave maestra configurada. Sin ella, el acceso a IA está deshabilitado en este servidor. */
function maestra(): Buffer {
  if (!config.iaClaveMaestra) throw new ErrorIA("servidor-sin-ia");
  return config.iaClaveMaestra;
}

/** Contexto que autentica cada clave cifrada. */
export const contextoClave = (usuarioId: number, proveedor: ProveedorIA) => `der-ia:v1:usuario:${usuarioId}:${proveedor}`;

export function cifrar(texto: string, contexto: string, claveMaestra: Buffer = maestra()): string {
  const iv = crypto.randomBytes(LARGO_IV);
  const cifrador = crypto.createCipheriv("aes-256-gcm", claveMaestra, iv, { authTagLength: LARGO_ETIQUETA });
  cifrador.setAAD(Buffer.from(contexto, "utf8"));
  const datos = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  const etiqueta = cifrador.getAuthTag();
  return [VERSION, iv.toString("base64url"), etiqueta.toString("base64url"), datos.toString("base64url")].join(".");
}

export function descifrar(guardado: string, contexto: string, claveMaestra: Buffer = maestra()): string {
  const [version, ivTexto, etiquetaTexto, datosTexto, ...sobra] = guardado.split(".");
  if (version !== VERSION || ivTexto === undefined || etiquetaTexto === undefined || datosTexto === undefined || sobra.length) {
    throw new ErrorDescifrado();
  }
  const iv = Buffer.from(ivTexto, "base64url");
  const etiqueta = Buffer.from(etiquetaTexto, "base64url");
  const datos = Buffer.from(datosTexto, "base64url");
  // Sin esta comprobación, Node aceptaría una etiqueta truncada.
  if (iv.length !== LARGO_IV || etiqueta.length !== LARGO_ETIQUETA) throw new ErrorDescifrado();
  try {
    const descifrador = crypto.createDecipheriv("aes-256-gcm", claveMaestra, iv, { authTagLength: LARGO_ETIQUETA });
    descifrador.setAAD(Buffer.from(contexto, "utf8"));
    descifrador.setAuthTag(etiqueta);
    return Buffer.concat([descifrador.update(datos), descifrador.final()]).toString("utf8");
  } catch {
    throw new ErrorDescifrado();
  }
}
