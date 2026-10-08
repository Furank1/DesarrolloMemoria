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

/** Error de la API con el código HTTP y, si los hay, los errores por campo y el motivo. */
export class ErrorDeApi extends Error {
  constructor(
    public readonly estado: number,
    mensaje: string,
    public readonly campos: Record<string, string> = {},
    /** Motivo del error, cuando la API lo distingue (por ejemplo, en las operaciones con IA). */
    public readonly codigo?: string,
  ) {
    super(mensaje);
  }
}

/** La petición la canceló la propia vista: no es un error que haya que mostrar. */
export const esCancelacion = (err: unknown) => err instanceof ErrorDeApi && err.codigo === "cancelada";

interface Opciones {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  cuerpo?: unknown;
  /** Permite cancelar la petición, por ejemplo una retroalimentación que tarda. */
  senal?: AbortSignal;
}

const SERVIDOR_CAIDO = "No se pudo conectar con el servidor. Inténtalo de nuevo en unos momentos.";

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
      signal: opciones.senal,
    });
  } catch {
    if (opciones.senal?.aborted) throw new ErrorDeApi(0, "La solicitud se canceló.", {}, "cancelada");
    // La petición no llegó a salir: sin red, o el servidor no está escuchando.
    throw new ErrorDeApi(0, SERVIDOR_CAIDO);
  }
  if (respuesta.status === 204) return undefined as T;
  const datos = (await respuesta.json().catch(() => null)) as (T & Partial<ErrorApi>) | null;
  if (!respuesta.ok) {
    // Sin cuerpo JSON y con un código de servidor, lo más probable es que la
    // API no esté respondiendo (en desarrollo, que el proxy de Vite no la encuentre).
    if (!datos && respuesta.status >= 500) throw new ErrorDeApi(respuesta.status, SERVIDOR_CAIDO);
    const error = datos && typeof datos.error === "string" ? datos.error : "No se pudo completar la operación.";
    throw new ErrorDeApi(respuesta.status, error, datos?.campos ?? {}, datos?.codigo);
  }
  return datos as T;
}

/** Mensaje para mostrar de un error: el de la API si lo trae, si no el indicado. */
export function mensajeDe(err: unknown, porDefecto: string): string {
  return err instanceof ErrorDeApi ? err.message : porDefecto;
}
