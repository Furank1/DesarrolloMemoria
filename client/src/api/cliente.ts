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

const SERVIDOR_CAIDO =
  "No se pudo conectar con el servidor. Comprueba que esté iniciado: ejecuta `npm run dev` en la raíz del proyecto, no dentro de client/.";

/** Llama a la API adjuntando el token si existe y normaliza los errores. */
export async function api<T>(ruta: string, opciones: Opciones = {}): Promise<T> {
  const token = leerToken();
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: opciones.metodo ?? "GET",
      headers: {
        ...(opciones.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
    });
  } catch {
    // La petición no llegó a salir: sin red, o el servidor no está escuchando.
    throw new ErrorDeApi(0, SERVIDOR_CAIDO);
  }
  if (respuesta.status === 204) return undefined as T;
  const datos = (await respuesta.json().catch(() => null)) as (T & Partial<ErrorApi>) | null;
  if (!respuesta.ok) {
    // Sin cuerpo JSON y con un código de servidor, lo más probable es que el
    // proxy de Vite no haya encontrado la API. Conviene decirlo, porque el
    // mensaje genérico manda a buscar el problema donde no está.
    if (!datos && respuesta.status >= 500) throw new ErrorDeApi(respuesta.status, SERVIDOR_CAIDO);
    const error = datos && typeof datos.error === "string" ? datos.error : "No se pudo completar la operación.";
    throw new ErrorDeApi(respuesta.status, error, datos?.campos ?? {});
  }
  return datos as T;
}

/** Mensaje para mostrar de un error: el de la API si lo trae, si no el indicado. */
export function mensajeDe(err: unknown, porDefecto: string): string {
  return err instanceof ErrorDeApi ? err.message : porDefecto;
}
