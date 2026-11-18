import {
  PROVEEDORES,
  PROVEEDOR_UNIVERSIDAD,
  SIN_ACCESO,
  ProveedorIA,
  proveedorDeClave,
  sufijoClave,
  type AccesoIA,
  type GuardarAccesoEntrada,
  type ModeloIA,
  type ModeloPorDefecto,
  type ModelosEntrada,
} from "@der/shared";
import { config } from "../config.js";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { ErrorDescifrado, cifrar, contextoClave, descifrar } from "./cifrado.js";
import { ErrorIA } from "./errores.js";
import { urlUniversidad } from "./adaptadores/urls.js";
import { adaptadores, type OrigenIA } from "./proveedores.js";

/**
 * Acceso a IA de cada usuario (HU-18). Todas las funciones reciben el id del
 * usuario de la sesión: ninguna permite leer ni usar el acceso de otra cuenta.
 */

interface FilaAcceso {
  ia_proveedor: string | null;
  ia_modelo: string | null;
  ia_clave_cifrada: string | null;
  ia_clave_sufijo: string | null;
  ia_modelo_imagenes: number | null;
  ia_verificado_en: string | null;
  ia_actualizado_en: string | null;
}

export interface Credencial {
  proveedor: OrigenIA;
  modelo: string;
  clave: string;
  /** Si el modelo admite imágenes según el catálogo del proveedor; null si no lo informa. */
  imagenes: boolean | null;
}

function filaDe(usuarioId: number): FilaAcceso | undefined {
  return db()
    .prepare(
      "SELECT ia_proveedor, ia_modelo, ia_clave_cifrada, ia_clave_sufijo, ia_modelo_imagenes, ia_verificado_en, ia_actualizado_en FROM usuario WHERE id = ?",
    )
    .get(usuarioId) as FilaAcceso | undefined;
}

/**
 * El modelo de la universidad, si el servidor lo ofrece. Sigue la regla del
 * resto de la IA: sin clave maestra queda deshabilitado, igual que las claves.
 */
export function modeloPorDefecto(): ModeloPorDefecto | null {
  const u = config.universidad;
  if (!u || !config.iaClaveMaestra) return null;
  return { modelo: u.modelo, imagenes: u.imagenes, disponible: urlUniversidad() !== null };
}

export function estadoAcceso(usuarioId: number): AccesoIA {
  const fila = filaDe(usuarioId);
  const proveedor = ProveedorIA.safeParse(fila?.ia_proveedor);
  const porDefecto = modeloPorDefecto();
  if (!fila?.ia_clave_cifrada || !proveedor.success || !fila.ia_modelo) return { ...SIN_ACCESO, porDefecto };
  // Sin clave maestra en el servidor no hay cómo leerla.
  if (!config.iaClaveMaestra) return { ...SIN_ACCESO, estado: "ilegible" };
  let legible = true;
  try {
    descifrar(fila.ia_clave_cifrada, contextoClave(usuarioId, proveedor.data));
  } catch (error) {
    if (!(error instanceof ErrorDescifrado)) throw error;
    legible = false;
  }
  return {
    estado: legible ? "listo" : "ilegible",
    proveedor: proveedor.data,
    modelo: fila.ia_modelo,
    sufijo: fila.ia_clave_sufijo,
    imagenes: fila.ia_modelo_imagenes === null ? null : fila.ia_modelo_imagenes === 1,
    verificadoEn: fila.ia_verificado_en,
    actualizadoEn: fila.ia_actualizado_en,
    porDefecto,
  };
}

/**
 * Con qué se atiende una solicitud de la cuenta: su clave, si la registró, y si
 * no, el modelo de la universidad. Una clave ilegible no cae al modelo por
 * defecto: el usuario debe enterarse de que su clave dejó de servir.
 */
export function credencial(usuarioId: number): Credencial {
  const fila = filaDe(usuarioId);
  const porDefecto = modeloPorDefecto();
  if (!fila?.ia_clave_cifrada && porDefecto) {
    return { proveedor: PROVEEDOR_UNIVERSIDAD, modelo: porDefecto.modelo, clave: "", imagenes: porDefecto.imagenes };
  }
  return credencialPropia(usuarioId);
}

/** La clave descifrada, para usarla en el momento. Nunca se devuelve al cliente. */
function credencialPropia(usuarioId: number): Credencial & { proveedor: ProveedorIA } {
  const fila = filaDe(usuarioId);
  const proveedor = ProveedorIA.safeParse(fila?.ia_proveedor);
  if (!fila?.ia_clave_cifrada || !proveedor.success || !fila.ia_modelo) throw new ErrorIA("sin-acceso");
  try {
    const clave = descifrar(fila.ia_clave_cifrada, contextoClave(usuarioId, proveedor.data));
    const imagenes = fila.ia_modelo_imagenes === null ? null : fila.ia_modelo_imagenes === 1;
    return { proveedor: proveedor.data, modelo: fila.ia_modelo, clave, imagenes };
  } catch (error) {
    if (error instanceof ErrorDescifrado) throw new ErrorIA("acceso-ilegible");
    throw error;
  }
}

/**
 * Rechaza una clave con el prefijo de otro proveedor antes de enviarla a ningún
 * sitio: pegada en el proveedor equivocado, terminaría en un servicio ajeno.
 */
function comprobarPrefijo(proveedor: ProveedorIA, clave: string): void {
  const otro = proveedorDeClave(clave);
  if (otro && otro !== proveedor) {
    const mensaje = `Esta clave parece ser de ${PROVEEDORES[otro].nombre}, no de ${PROVEEDORES[proveedor].nombre}.`;
    throw new ErrorHttp(400, mensaje, { clave: mensaje });
  }
}

/** La clave a usar: la nueva que viene en la petición o la guardada, siempre que sea del mismo proveedor. */
function claveParaProveedor(usuarioId: number, proveedor: ProveedorIA, claveNueva?: string): string {
  // Sin clave maestra no se podría guardar ni leer la clave: se detiene antes de enviarla al proveedor.
  if (!config.iaClaveMaestra) throw new ErrorIA("servidor-sin-ia");
  if (claveNueva) {
    comprobarPrefijo(proveedor, claveNueva);
    return claveNueva;
  }
  const guardada = credencialPropia(usuarioId);
  if (guardada.proveedor !== proveedor) {
    const mensaje = "Para cambiar de proveedor, pega una clave de ese proveedor.";
    throw new ErrorHttp(422, mensaje, { clave: mensaje });
  }
  return guardada.clave;
}

/**
 * Llama al adaptador con una red de seguridad: si algo falla sin pasar por la
 * traducción de errores, se responde un error genérico y no se registra el
 * error original, que podría contener la clave.
 */
export async function conProveedor<T>(proveedor: OrigenIA, llamada: () => Promise<T>): Promise<T> {
  try {
    return await llamada();
  } catch (error) {
    if (error instanceof ErrorHttp) throw error;
    console.warn(`[ia] ${proveedor}: error no previsto del adaptador -> proveedor-no-disponible`);
    throw new ErrorIA("proveedor-no-disponible");
  }
}

function marcarSugerido(proveedor: ProveedorIA, modelos: Omit<ModeloIA, "sugerido">[]): ModeloIA[] {
  const ids = new Set(modelos.map((m) => m.id));
  const sugerido = PROVEEDORES[proveedor].sugeridos.find((id) => ids.has(id));
  return modelos.map((m) => ({ ...m, sugerido: m.id === sugerido }));
}

/** Comprueba la clave contra el proveedor y devuelve su catálogo de modelos. */
export async function listarModelos(usuarioId: number, { proveedor, clave }: ModelosEntrada): Promise<ModeloIA[]> {
  const claveUso = claveParaProveedor(usuarioId, proveedor, clave);
  const modelos = await conProveedor(proveedor, () => adaptadores[proveedor].listarModelos(claveUso));
  return marcarSugerido(proveedor, modelos);
}

export async function guardarAcceso(usuarioId: number, { proveedor, clave, modelo }: GuardarAccesoEntrada): Promise<AccesoIA> {
  const claveUso = claveParaProveedor(usuarioId, proveedor, clave);
  // Listar los modelos comprueba a la vez que la clave sirve y que el modelo existe.
  const modelos = await conProveedor(proveedor, () => adaptadores[proveedor].listarModelos(claveUso));
  const elegido = modelos.find((m) => m.id === modelo);
  if (!elegido) {
    const mensaje = "Ese modelo no está en el catálogo del proveedor.";
    throw new ErrorHttp(400, mensaje, { modelo: mensaje });
  }
  // Se recuerda si admite imágenes para advertirlo antes de importar una (HU-24), sin volver a consultar el catálogo.
  const imagenes = elegido.imagenes === null ? null : elegido.imagenes ? 1 : 0;
  if (clave) {
    db()
      .prepare(
        `UPDATE usuario SET ia_proveedor = ?, ia_modelo = ?, ia_clave_cifrada = ?, ia_clave_sufijo = ?, ia_modelo_imagenes = ?,
           ia_verificado_en = datetime('now'), ia_actualizado_en = datetime('now') WHERE id = ?`,
      )
      .run(proveedor, modelo, cifrar(clave, contextoClave(usuarioId, proveedor)), sufijoClave(clave), imagenes, usuarioId);
  } else {
    db()
      .prepare("UPDATE usuario SET ia_modelo = ?, ia_modelo_imagenes = ?, ia_verificado_en = datetime('now'), ia_actualizado_en = datetime('now') WHERE id = ?")
      .run(modelo, imagenes, usuarioId);
  }
  return estadoAcceso(usuarioId);
}

/** Hace una consulta mínima con la clave y el modelo guardados. */
export async function probarAcceso(usuarioId: number): Promise<{ latenciaMs: number; acceso: AccesoIA }> {
  const { proveedor, modelo, clave } = credencial(usuarioId);
  const inicio = performance.now();
  // Un margen holgado de tokens: un modelo de razonamiento puede gastar varios antes de responder.
  // Si la respuesta se corta, la conexión igual funcionó.
  await conProveedor(proveedor, () =>
    adaptadores[proveedor].generar(clave, modelo, {
      sistema: "Responde únicamente con la palabra OK.",
      mensaje: "Prueba de conexión.",
      maxTokens: 1024,
    }),
  );
  const latenciaMs = Math.round(performance.now() - inicio);
  db().prepare("UPDATE usuario SET ia_verificado_en = datetime('now') WHERE id = ?").run(usuarioId);
  return { latenciaMs, acceso: estadoAcceso(usuarioId) };
}

export function eliminarAcceso(usuarioId: number): void {
  db()
    .prepare(
      `UPDATE usuario SET ia_proveedor = NULL, ia_modelo = NULL, ia_clave_cifrada = NULL, ia_clave_sufijo = NULL, ia_modelo_imagenes = NULL,
         ia_verificado_en = NULL, ia_actualizado_en = NULL WHERE id = ?`,
    )
    .run(usuarioId);
}
