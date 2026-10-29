import type { FormatoImagen, ModeloIA } from "@der/shared";

/** Lo que la plataforma le pide a un modelo. No sabe nada del proveedor que hay detrás. */
export interface SolicitudIA {
  sistema: string;
  mensaje: string;
  /** JSON Schema de la respuesta esperada. Sin él, se pide texto libre. */
  esquema?: { nombre: string; schema: Record<string, unknown> };
  /** Imagen que acompaña al mensaje, en base64 (HU-23). */
  imagen?: { tipo: FormatoImagen; datos: string };
  maxTokens: number;
}

export interface RespuestaIA {
  texto: string;
  /** El modelo que de verdad respondió, según el proveedor. */
  modelo: string;
  tokensEntrada: number | null;
  tokensSalida: number | null;
  /** La respuesta se cortó por el límite de tokens. */
  cortada: boolean;
}

export interface OpcionesLlamada {
  /** Cancela la llamada, por ejemplo cuando el navegador se desconecta. */
  senal?: AbortSignal;
}

/**
 * Interfaz común de todos los proveedores. Cada método traduce los errores del
 * proveedor a ErrorIA, sin conservar su mensaje original.
 */
export interface AdaptadorIA {
  /** Comprueba la clave y devuelve los modelos de texto que ofrece el proveedor. */
  listarModelos(clave: string, opciones?: OpcionesLlamada): Promise<Omit<ModeloIA, "sugerido">[]>;
  generar(clave: string, modelo: string, solicitud: SolicitudIA, opciones?: OpcionesLlamada): Promise<RespuestaIA>;
}

export interface OpcionesAdaptador {
  /** Permite simular el proveedor en las pruebas. */
  fetch?: typeof fetch;
  tiempoEsperaMs?: number;
}
