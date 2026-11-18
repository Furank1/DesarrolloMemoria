import { z } from "zod";

/**
 * Acceso a IA (HU-18). Cada usuario conecta su propia cuenta de un proveedor de
 * modelos de lenguaje con una clave que él mismo obtiene. Aquí vive solo la
 * información pública de cada proveedor; las direcciones de sus API están en el
 * servidor, que es el único que habla con ellos.
 */
export const ProveedorIA = z.enum(["openrouter", "gemini", "openai", "anthropic"]);
export type ProveedorIA = z.infer<typeof ProveedorIA>;

export interface InfoProveedor {
  id: ProveedorIA;
  nombre: string;
  descripcion: string;
  /** Página del proveedor donde el usuario crea su clave. */
  consola: string;
  /** Cómo empiezan las claves de este proveedor. Sirve para detectar una clave pegada en el proveedor equivocado. */
  prefijos: string[];
  etiquetas: string[];
  /** Modelos que se marcan como sugeridos si aparecen en el catálogo, en orden de preferencia. */
  sugeridos: string[];
}

export const PROVEEDORES: Record<ProveedorIA, InfoProveedor> = {
  openrouter: {
    id: "openrouter",
    nombre: "OpenRouter",
    descripcion: "Una sola clave para cientos de modelos de distintos proveedores, varios de ellos gratuitos.",
    consola: "https://openrouter.ai/settings/keys",
    prefijos: ["sk-or-"],
    etiquetas: ["Modelos gratuitos", "Muchos modelos"],
    sugeridos: [],
  },
  gemini: {
    id: "gemini",
    nombre: "Google Gemini",
    descripcion: "Modelos de Google con cuota gratuita diaria, sin tarjeta.",
    consola: "https://aistudio.google.com/apikey",
    prefijos: ["AIza"],
    etiquetas: ["Cuota gratuita", "Admite imágenes"],
    sugeridos: ["gemini-2.5-flash", "gemini-flash-latest"],
  },
  openai: {
    id: "openai",
    nombre: "OpenAI",
    descripcion: "Modelos GPT. Se paga según el uso.",
    consola: "https://platform.openai.com/api-keys",
    prefijos: ["sk-"],
    etiquetas: ["De pago", "Admite imágenes"],
    sugeridos: ["gpt-5-mini", "gpt-4.1-mini", "gpt-4o-mini"],
  },
  anthropic: {
    id: "anthropic",
    nombre: "Anthropic",
    descripcion: "Modelos Claude. Se paga según el uso.",
    consola: "https://console.anthropic.com/settings/keys",
    prefijos: ["sk-ant-"],
    etiquetas: ["De pago", "Admite imágenes"],
    sugeridos: ["claude-opus-5-5"],
  },
};

export const ORDEN_PROVEEDORES: ProveedorIA[] = ["openrouter", "gemini", "openai", "anthropic"];

/** Prefijos de todos los proveedores, de más largo a más corto: "sk-ant-" y "sk-or-" también empiezan con el "sk-" de OpenAI. */
const PREFIJOS = Object.values(PROVEEDORES)
  .flatMap((p) => p.prefijos.map((prefijo) => ({ prefijo, proveedor: p.id })))
  .sort((a, b) => b.prefijo.length - a.prefijo.length);

/** Proveedor al que pertenece una clave según su prefijo, o null si no se reconoce. */
export function proveedorDeClave(clave: string): ProveedorIA | null {
  const limpia = clave.trim();
  return PREFIJOS.find((p) => limpia.startsWith(p.prefijo))?.proveedor ?? null;
}

/** Últimos caracteres de la clave, lo único que se vuelve a mostrar después de guardarla. */
export const sufijoClave = (clave: string) => clave.trim().slice(-4);

export const ClaveApi = z
  .string({ required_error: "Pega tu clave de acceso." })
  .trim()
  .min(20, "La clave es demasiado corta. Revisa que la copiaste completa.")
  .max(300, "La clave es demasiado larga.")
  .regex(/^[\x21-\x7E]+$/, "La clave no puede tener espacios ni caracteres especiales.");

export const IdModelo = z
  .string({ required_error: "Elige un modelo." })
  .trim()
  .min(1, "Elige un modelo.")
  .max(200)
  .regex(/^[\w.:/@-]+$/, "El identificador del modelo no es válido.");

/** Listar modelos: con una clave nueva (aún sin guardar) o con la clave guardada. */
export const ModelosEntrada = z.object({
  proveedor: ProveedorIA,
  clave: ClaveApi.optional(),
});
export type ModelosEntrada = z.infer<typeof ModelosEntrada>;

/** Guardar el acceso. Sin clave, solo cambia el modelo dentro del mismo proveedor. */
export const GuardarAccesoEntrada = z.object({
  proveedor: ProveedorIA,
  clave: ClaveApi.optional(),
  modelo: IdModelo,
});
export type GuardarAccesoEntrada = z.infer<typeof GuardarAccesoEntrada>;

export interface ModeloIA {
  id: string;
  nombre: string;
  /** null cuando el proveedor no informa precios. */
  gratuito: boolean | null;
  imagenes: boolean | null;
  sugerido: boolean;
}

export type EstadoAccesoIA = "sin-configurar" | "listo" | "ilegible";

/**
 * Nombre con que se guarda y se muestra el modelo por defecto de la plataforma,
 * el que corre en el equipo de la universidad. No es un proveedor elegible: lo
 * configura el servidor y lo usa quien no conectó una cuenta propia.
 */
export const PROVEEDOR_UNIVERSIDAD = "universidad";
export const NOMBRE_UNIVERSIDAD = "Modelo de la universidad";

/** El modelo por defecto, tal como lo ve el usuario. */
export interface ModeloPorDefecto {
  modelo: string;
  imagenes: boolean;
  /** Si el servidor tiene conexión con el equipo de la universidad en este momento. */
  disponible: boolean;
}

/** Lo que la API muestra del acceso. Nunca incluye la clave, solo sus últimos caracteres. */
export interface AccesoIA {
  estado: EstadoAccesoIA;
  proveedor: ProveedorIA | null;
  modelo: string | null;
  sufijo: string | null;
  /** Si el modelo elegido admite imágenes, según el catálogo del proveedor al guardarlo; null si no lo informa (HU-24). */
  imagenes: boolean | null;
  verificadoEn: string | null;
  actualizadoEn: string | null;
  /** El modelo de la universidad, si el servidor lo ofrece; se usa solo mientras la cuenta no tenga una clave propia. */
  porDefecto: ModeloPorDefecto | null;
}

/** El acceso de una cuenta que aún no lo configura. */
export const SIN_ACCESO: AccesoIA = {
  estado: "sin-configurar",
  proveedor: null,
  modelo: null,
  sufijo: null,
  imagenes: null,
  verificadoEn: null,
  actualizadoEn: null,
  porDefecto: null,
};

/** Con qué se atiende una solicitud de IA de la cuenta. */
export interface AccesoEnUso {
  origen: "propio" | "universidad";
  /** Nombre para mostrar: el del proveedor o el del modelo de la universidad. */
  nombre: string;
  modelo: string;
  imagenes: boolean | null;
  disponible: boolean;
}

/**
 * La clave propia manda. Sin ella se usa el modelo de la universidad; con una
 * clave ilegible no: el usuario la registró y debe saber que dejó de servir.
 */
export function accesoEnUso(acceso: AccesoIA): AccesoEnUso | null {
  if (acceso.estado === "listo" && acceso.proveedor && acceso.modelo) {
    return { origen: "propio", nombre: PROVEEDORES[acceso.proveedor].nombre, modelo: acceso.modelo, imagenes: acceso.imagenes, disponible: true };
  }
  if (acceso.estado === "sin-configurar" && acceso.porDefecto) {
    const { modelo, imagenes, disponible } = acceso.porDefecto;
    return { origen: "universidad", nombre: NOMBRE_UNIVERSIDAD, modelo, imagenes, disponible };
  }
  return null;
}

/** Nombre para mostrar de un proveedor guardado en una retroalimentación o un registro. */
export function nombreDeProveedor(proveedor: string): string {
  if (proveedor === PROVEEDOR_UNIVERSIDAD) return NOMBRE_UNIVERSIDAD;
  const r = ProveedorIA.safeParse(proveedor);
  return r.success ? PROVEEDORES[r.data].nombre : proveedor;
}

/** Motivos por los que una operación con IA puede fallar. El cliente arma su mensaje y su acción con ellos. */
export const CodigoErrorIA = z.enum([
  "sin-acceso",
  "acceso-ilegible",
  "clave-invalida",
  "sin-permiso",
  "sin-credito",
  "cuota-agotada",
  "limite-local",
  "modelo-no-disponible",
  "proveedor-no-disponible",
  "tiempo-agotado",
  "respuesta-invalida",
  "respuesta-cortada",
  "rechazo-del-modelo",
  "en-curso",
  "cancelada",
  "servidor-sin-ia",
  "modelo-sin-imagenes",
  "imagen-no-reconocible",
  "universidad-no-disponible",
  "universidad-ocupada",
]);
export type CodigoErrorIA = z.infer<typeof CodigoErrorIA>;
