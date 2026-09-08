import type { ErrorApi } from "@der/shared";

const CLAVE_TOKEN = "der.token";

export function leerToken(): string | null {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

export function guardarToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(CLAVE_TOKEN, token);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* almacenamiento no disponible: la sesión dura lo que dure la pestaña */
  }
}

/** Error de la API con el código HTTP y, si los hay, los errores por campo. */
export class ErrorDeApi extends Error {
  constructor(
    public readonly estado: number,
    mensaje: string,
    public readonly campos: Record<string, string> = {},
  ) {
    super(mensaje);
  }
}

interface Opciones {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  cuerpo?: unknown;
}

/** Llama a la API adjuntando el token si existe y normaliza los errores. */
export async function api<T>(ruta: string, opciones: Opciones = {}): Promise<T> {
  const token = leerToken();
  const respuesta = await fetch(`/api${ruta}`, {
    method: opciones.metodo ?? "GET",
    headers: {
      ...(opciones.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
  });
  if (respuesta.status === 204) return undefined as T;
  const datos = (await respuesta.json().catch(() => null)) as (T & Partial<ErrorApi>) | null;
  if (!respuesta.ok) {
    const error = datos && typeof datos.error === "string" ? datos.error : "No se pudo completar la operación.";
    throw new ErrorDeApi(respuesta.status, error, datos?.campos ?? {});
  }
  return datos as T;
}
