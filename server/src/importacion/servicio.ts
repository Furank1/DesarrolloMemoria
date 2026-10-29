import { problemaDeImagen, type FormatoImagen, type ImportarImagenEntrada, type ResultadoImportacion } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import type { RespuestaIA } from "../ia/adaptadores/tipos.js";
import { ErrorIA } from "../ia/errores.js";
import { adaptadores } from "../ia/proveedores.js";
import { conProveedor, credencial, type Credencial } from "../ia/servicio.js";
import { convertirRespuesta, type Conversion } from "./convertir.js";
import { armarPromptImportacion, VERSION_PROMPT_IMPORTACION } from "./prompt.js";

/** Primeros bytes de cada formato: el tipo que declara el navegador no basta. */
function formatoReal(bytes: Buffer): FormatoImagen | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** HU-24. Comprueba el formato y el tamaño reales de la imagen antes de enviarla a ningún sitio. */
function comprobarImagen({ tipo, datos }: ImportarImagenEntrada): number {
  const bytes = Buffer.from(datos, "base64");
  const problema = problemaDeImagen({ tipo, tamano: bytes.length }) ?? (formatoReal(bytes) === tipo ? null : "El archivo no es una imagen válida del formato indicado.");
  if (problema) throw new ErrorHttp(400, problema, { imagen: problema }, "imagen-no-admitida");
  return bytes.length;
}

interface Registro {
  ejercicioId: number;
  credencial: Credencial;
  tipo: FormatoImagen;
  bytes: number;
  duracionMs: number;
  respuesta?: RespuestaIA;
  conversion?: Conversion;
  error?: unknown;
}

/** Deja constancia de cada conversión, resulte o no. Nunca guarda la imagen ni el diagrama. */
function registrar(r: Registro): void {
  const codigo = r.error === undefined ? null : r.error instanceof ErrorIA ? r.error.codigoIA : "error";
  db()
    .prepare(
      `INSERT INTO importacion (ejercicio_id, proveedor, modelo, modelo_respuesta, version_prompt, codigo, formato, bytes,
         elementos, omitidos, duracion_ms, tokens_entrada, tokens_salida)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      r.ejercicioId,
      r.credencial.proveedor,
      r.credencial.modelo,
      r.respuesta?.modelo ?? null,
      VERSION_PROMPT_IMPORTACION,
      codigo,
      r.tipo,
      r.bytes,
      r.conversion?.diagrama.nodos.length ?? null,
      r.conversion?.omitidos ?? null,
      r.duracionMs,
      r.respuesta?.tokensEntrada ?? null,
      r.respuesta?.tokensSalida ?? null,
    );
}

/**
 * HU-23 y HU-24. Convierte la imagen de un DER en un borrador del diagrama de
 * referencia del ejercicio, con el acceso a IA del docente. No guarda nada en
 * el ejercicio: el borrador vuelve al editor, que lo guarda solo cuando el
 * docente lo confirma. Así un fallo nunca altera la referencia guardada.
 */
export async function importarImagen(usuarioId: number, ejercicioId: number, entrada: ImportarImagenEntrada, senal?: AbortSignal): Promise<ResultadoImportacion> {
  if (!db().prepare("SELECT 1 FROM ejercicio WHERE id = ?").get(ejercicioId)) throw new ErrorHttp(404, "No existe un ejercicio con ese identificador.");
  const bytes = comprobarImagen(entrada);
  const acceso = credencial(usuarioId);
  // Si el catálogo del proveedor dijo que el modelo no admite imágenes, ni se intenta.
  if (acceso.imagenes === false) throw new ErrorIA("modelo-sin-imagenes");

  const inicio = performance.now();
  const base = { ejercicioId, credencial: acceso, tipo: entrada.tipo, bytes };
  let respuesta: RespuestaIA | undefined;
  try {
    respuesta = await conProveedor(acceso.proveedor, () => adaptadores[acceso.proveedor].generar(acceso.clave, acceso.modelo, armarPromptImportacion(entrada), { senal }));
    const conversion = convertir(respuesta);
    registrar({ ...base, duracionMs: Math.round(performance.now() - inicio), respuesta, conversion });
    return {
      diagrama: conversion.diagrama,
      modelo: respuesta.modelo,
      entidades: conversion.entidades,
      relaciones: conversion.relaciones,
      atributos: conversion.atributos,
      omitidos: conversion.omitidos,
    };
  } catch (error) {
    const traducido = traducir(error, acceso);
    registrar({ ...base, duracionMs: Math.round(performance.now() - inicio), respuesta, error: traducido });
    throw traducido;
  }
}

/** Si la respuesta no se puede leer y además venía cortada, el motivo real es el corte. */
function convertir(respuesta: RespuestaIA): Conversion {
  try {
    return convertirRespuesta(respuesta.texto);
  } catch (error) {
    if (respuesta.cortada && error instanceof ErrorIA && error.codigoIA === "respuesta-invalida") throw new ErrorIA("respuesta-cortada");
    throw error;
  }
}

/**
 * Cuando el catálogo no informa si el modelo admite imágenes, un rechazo del
 * modelo a la solicitud se debe casi siempre a la imagen: se dice así.
 */
function traducir(error: unknown, acceso: Credencial): unknown {
  if (acceso.imagenes === null && error instanceof ErrorIA && error.codigoIA === "modelo-no-disponible") return new ErrorIA("modelo-sin-imagenes");
  return error;
}
