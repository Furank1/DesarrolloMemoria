import crypto from "node:crypto";
import { Diagrama, huellaSemantica, tamanoDiagrama, validarDiagrama, type EnunciadoEjercicio, type ObservacionIA, type Retroalimentacion, type UltimaRetroalimentacion } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import type { RespuestaIA } from "../ia/adaptadores/tipos.js";
import { ErrorIA } from "../ia/errores.js";
import { adaptadores } from "../ia/proveedores.js";
import { conProveedor, credencial } from "../ia/servicio.js";
import { puedeResolver } from "../resolucion/acceso.js";
import { interpretarRespuesta, palabrasSoloDeReferencia, type Interpretacion } from "./interpretar.js";
import { armarPrompt, VERSION_PROMPT } from "./prompt.js";

/** Tope de elementos de la solución: más que eso no es un ejercicio, y gastaría la cuota del estudiante. */
export const TOPE_ELEMENTOS = 120;

interface FilaSolucion {
  id: number;
  ejercicio_id: number | null;
  contenido_json: string;
}

/** La solución del estudiante, solo si es suya; la de otro responde como inexistente. */
function solucionPropia(usuarioId: number, diagramaId: number): FilaSolucion {
  const fila = db()
    .prepare("SELECT id, ejercicio_id, contenido_json FROM diagrama WHERE id = ? AND usuario_id = ?")
    .get(diagramaId, usuarioId) as FilaSolucion | undefined;
  if (!fila) throw new ErrorHttp(404, "No existe un diagrama tuyo con ese identificador.");
  return fila;
}

interface FilaRetro {
  id: number;
  instantanea_json: string;
  texto: string;
  contenido_json: string | null;
  proveedor: string;
  modelo: string;
  modelo_respuesta: string | null;
  creado_en: string;
}

/** Lee un JSON guardado; si está dañado, devuelve null en vez de tumbar todo el historial. */
function leerJson(texto: string | null): unknown {
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

const COLUMNAS_RETRO = "id, instantanea_json, texto, contenido_json, proveedor, modelo, modelo_respuesta, creado_en";

function aRetroalimentacion(f: FilaRetro): Retroalimentacion {
  const contenido = leerJson(f.contenido_json) as { observaciones?: ObservacionIA[] } | null;
  // Una instantánea ilegible deja la huella vacía: se mostrará como "cambió".
  const instantanea = Diagrama.safeParse(leerJson(f.instantanea_json));
  return {
    id: f.id,
    creadoEn: f.creado_en,
    proveedor: f.proveedor,
    modelo: f.modelo_respuesta ?? f.modelo,
    resumen: f.texto,
    observaciones: contenido?.observaciones ?? [],
    huella: instantanea.success ? huellaSemantica(instantanea.data) : "",
  };
}

/** HU-21. Retroalimentaciones de una solución, en orden cronológico. Privadas de su dueño. */
export function historial(usuarioId: number, diagramaId: number): Retroalimentacion[] {
  solucionPropia(usuarioId, diagramaId);
  const filas = db()
    .prepare(
      `SELECT ${COLUMNAS_RETRO} FROM retroalimentacion WHERE diagrama_id = ? ORDER BY creado_en, id`,
    )
    .all(diagramaId) as FilaRetro[];
  return filas.map(aRetroalimentacion);
}

/**
 * HU-21. La última retroalimentación de cada solución del estudiante a un
 * ejercicio. Las de práctica libre no cuentan: no tienen ejercicio que retomar.
 */
export function ultimasPorEjercicio(usuarioId: number): UltimaRetroalimentacion[] {
  const filas = db()
    .prepare(
      `SELECT ${COLUMNAS_RETRO.split(", ").map((c) => `r.${c}`).join(", ")}, d.ejercicio_id, d.contenido_json AS actual_json
       FROM retroalimentacion r JOIN diagrama d ON d.id = r.diagrama_id
       WHERE d.usuario_id = ? AND d.ejercicio_id IS NOT NULL
         AND r.id = (SELECT r2.id FROM retroalimentacion r2 WHERE r2.diagrama_id = d.id ORDER BY r2.creado_en DESC, r2.id DESC LIMIT 1)
       ORDER BY r.creado_en DESC, r.id DESC`,
    )
    .all(usuarioId) as (FilaRetro & { ejercicio_id: number; actual_json: string })[];
  return filas.map((f) => {
    const retroalimentacion = aRetroalimentacion(f);
    const actual = Diagrama.safeParse(leerJson(f.actual_json));
    // Sin huella legible no se puede afirmar que siga vigente.
    const vigente = retroalimentacion.huella !== "" && actual.success && huellaSemantica(actual.data) === retroalimentacion.huella;
    return { ejercicioId: f.ejercicio_id, retroalimentacion, vigente };
  });
}

interface Revision {
  enunciado: EnunciadoEjercicio;
  referencia: Diagrama;
  /** Texto de la referencia tal como está guardado, para la huella del ejercicio. */
  referenciaJson: string | null;
  solucion: Diagrama;
}

/** Proveedor y modelo con que se hizo una solicitud. */
interface Origen {
  proveedor: string;
  modelo: string;
}

/**
 * HU-19. Lo que se revisa y sus condiciones: la solución es del estudiante,
 * pertenece a un ejercicio disponible, no está vacía ni es demasiado grande,
 * y no tiene observaciones de notación. Si algo falla, no se consulta al proveedor.
 */
function prepararRevision(usuarioId: number, diagramaId: number): Revision {
  const fila = solucionPropia(usuarioId, diagramaId);
  if (fila.ejercicio_id === null) {
    throw new ErrorHttp(400, "La retroalimentación está disponible en los ejercicios, no en la práctica libre.");
  }
  const enunciado = puedeResolver(usuarioId, fila.ejercicio_id);
  const { referencia_json } = db().prepare("SELECT referencia_json FROM ejercicio WHERE id = ?").get(fila.ejercicio_id) as {
    referencia_json: string | null;
  };
  const referencia = Diagrama.parse(referencia_json ? JSON.parse(referencia_json) : {});
  // Se usa lo último guardado, no lo que mande el navegador.
  const solucion = Diagrama.parse(JSON.parse(fila.contenido_json));
  if (tamanoDiagrama(solucion) === 0) throw new ErrorHttp(422, "Tu diagrama está vacío. Agrega al menos una entidad antes de pedir retroalimentación.");
  if (tamanoDiagrama(solucion) > TOPE_ELEMENTOS) {
    throw new ErrorHttp(422, `Tu diagrama tiene más de ${TOPE_ELEMENTOS} elementos, demasiados para revisarlo de una vez.`);
  }
  // Las faltas de notación se corrigen con la barra del diagramador, sin gastar una consulta al modelo.
  const notacion = validarDiagrama(solucion).length;
  if (notacion > 0) {
    const cuantas = notacion === 1 ? "una observación" : `${notacion} observaciones`;
    throw new ErrorHttp(422, `Tu diagrama tiene ${cuantas} de notación. Corrígelas antes de pedir retroalimentación.`, undefined, "notacion-pendiente");
  }
  return { enunciado, referencia, referenciaJson: referencia_json, solucion };
}

/** Guarda una retroalimentación válida con todo lo que el experimento necesita para rastrearla. */
function guardarRetroalimentacion(
  diagramaId: number,
  revision: Revision,
  origen: Origen,
  respuesta: RespuestaIA,
  interpretada: Interpretacion,
  duracionMs: number,
): Retroalimentacion {
  const huellaEjercicio = crypto.createHash("sha256").update(`${revision.enunciado.minimundo}\n${revision.referenciaJson ?? ""}`).digest("hex");
  const id = Number(
    db()
      .prepare(
        `INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo, contenido_json, modelo_respuesta,
           version_prompt, huella_ejercicio, duracion_ms, tokens_entrada, tokens_salida, cortada, descartadas)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        diagramaId,
        JSON.stringify(revision.solucion),
        interpretada.resumen,
        origen.proveedor,
        origen.modelo,
        JSON.stringify({ observaciones: interpretada.observaciones, descartadas: interpretada.descartadas }),
        respuesta.modelo,
        VERSION_PROMPT,
        huellaEjercicio,
        duracionMs,
        respuesta.tokensEntrada,
        respuesta.tokensSalida,
        respuesta.cortada ? 1 : 0,
        interpretada.descartadas,
      ).lastInsertRowid,
  );
  return aRetroalimentacion(db().prepare(`SELECT ${COLUMNAS_RETRO} FROM retroalimentacion WHERE id = ?`).get(id) as FilaRetro);
}

/** HU-22. Deja constancia de un intento fallido, solo con el motivo: nunca con el contenido. */
function registrarIntento(diagramaId: number, origen: Origen, error: unknown, duracionMs: number): void {
  const codigo = error instanceof ErrorIA ? error.codigoIA : "error";
  db()
    .prepare("INSERT INTO retroalimentacion_intento (diagrama_id, proveedor, modelo, codigo, version_prompt, duracion_ms) VALUES (?, ?, ?, ?, ?, ?)")
    .run(diagramaId, origen.proveedor, origen.modelo, codigo, VERSION_PROMPT, duracionMs);
}

/**
 * Interpreta la respuesta. Si no se puede leer y además venía cortada por el
 * límite de tokens, el motivo real es el corte, no el formato.
 */
function interpretar(respuesta: RespuestaIA, revision: Revision, aReal: Record<string, string>): Interpretacion {
  try {
    return interpretarRespuesta(respuesta.texto, {
      aReal,
      solucion: revision.solucion,
      prohibidas: palabrasSoloDeReferencia(revision.referencia, revision.enunciado.minimundo, revision.solucion),
    });
  } catch (error) {
    if (respuesta.cortada && error instanceof ErrorIA && error.codigoIA === "respuesta-invalida") throw new ErrorIA("respuesta-cortada");
    throw error;
  }
}

/**
 * HU-19, HU-20 y HU-22. Pide al proveedor del estudiante, con su clave (o al
 * modelo de la universidad si no tiene una), retroalimentación sobre la última versión guardada de su solución. Solo un
 * resultado válido se guarda; un fallo deja constancia del motivo y no toca
 * la solución.
 */
export async function generarRetroalimentacion(usuarioId: number, diagramaId: number, senal?: AbortSignal): Promise<Retroalimentacion> {
  const revision = prepararRevision(usuarioId, diagramaId);
  const { proveedor, modelo, clave } = credencial(usuarioId);
  const { solicitud, solucion: descripcion } = armarPrompt(revision.enunciado.minimundo, revision.referencia, revision.solucion);
  const inicio = performance.now();
  try {
    const respuesta = await conProveedor(proveedor, () => adaptadores[proveedor].generar(clave, modelo, solicitud, { senal }));
    const interpretada = interpretar(respuesta, revision, descripcion.aReal);
    return guardarRetroalimentacion(diagramaId, revision, { proveedor, modelo }, respuesta, interpretada, Math.round(performance.now() - inicio));
  } catch (error) {
    registrarIntento(diagramaId, { proveedor, modelo }, error, Math.round(performance.now() - inicio));
    throw error;
  }
}
