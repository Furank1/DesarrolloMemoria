import crypto from "node:crypto";
import { Diagrama, huellaSemantica, tamanoDiagrama, validarDiagrama, type ObservacionIA, type Retroalimentacion } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { ErrorIA } from "../ia/errores.js";
import { adaptadores } from "../ia/proveedores.js";
import { conProveedor, credencial } from "../ia/servicio.js";
import { puedeResolver } from "../resolucion/servicio.js";
import { interpretarRespuesta, palabrasSoloDeReferencia } from "./interpretar.js";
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

function aRetroalimentacion(f: FilaRetro): Retroalimentacion {
  const contenido = f.contenido_json ? (JSON.parse(f.contenido_json) as { observaciones?: ObservacionIA[] }) : {};
  let huella = "";
  try {
    huella = huellaSemantica(Diagrama.parse(JSON.parse(f.instantanea_json)));
  } catch {
    /* una instantánea ilegible deja la huella vacía: se mostrará como "cambió" */
  }
  return {
    id: f.id,
    creadoEn: f.creado_en,
    proveedor: f.proveedor,
    modelo: f.modelo_respuesta ?? f.modelo,
    resumen: f.texto,
    observaciones: contenido.observaciones ?? [],
    huella,
  };
}

/** HU-21. Retroalimentaciones de una solución, en orden cronológico. Privadas de su dueño. */
export function historial(usuarioId: number, diagramaId: number): Retroalimentacion[] {
  solucionPropia(usuarioId, diagramaId);
  const filas = db()
    .prepare(
      `SELECT id, instantanea_json, texto, contenido_json, proveedor, modelo, modelo_respuesta, creado_en
       FROM retroalimentacion WHERE diagrama_id = ? ORDER BY creado_en, id`,
    )
    .all(diagramaId) as FilaRetro[];
  return filas.map(aRetroalimentacion);
}

/**
 * HU-19, HU-20 y HU-22. Pide al proveedor del estudiante, con su clave,
 * retroalimentación sobre la última versión guardada de su solución. Solo un
 * resultado válido se guarda; un fallo deja constancia del motivo y no toca
 * la solución.
 */
export async function generarRetroalimentacion(usuarioId: number, diagramaId: number, senal?: AbortSignal): Promise<Retroalimentacion> {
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

  const { proveedor, modelo, clave } = credencial(usuarioId);
  const { solicitud, solucion: descripcion } = armarPrompt(enunciado.minimundo, referencia, solucion);
  const inicio = performance.now();
  try {
    const respuesta = await conProveedor(proveedor, () => adaptadores[proveedor].generar(clave, modelo, solicitud, { senal }));
    const interpretada = interpretarRespuesta(respuesta.texto, {
      aReal: descripcion.aReal,
      solucion,
      prohibidas: palabrasSoloDeReferencia(referencia, enunciado.minimundo, solucion),
    });
    const huellaEjercicio = crypto.createHash("sha256").update(`${enunciado.minimundo}\n${referencia_json ?? ""}`).digest("hex");
    const id = Number(
      db()
        .prepare(
          `INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo, contenido_json, modelo_respuesta,
             version_prompt, huella_ejercicio, duracion_ms, tokens_entrada, tokens_salida)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          diagramaId,
          JSON.stringify(solucion),
          interpretada.resumen,
          proveedor,
          modelo,
          JSON.stringify({ observaciones: interpretada.observaciones, descartadas: interpretada.descartadas }),
          respuesta.modelo,
          VERSION_PROMPT,
          huellaEjercicio,
          Math.round(performance.now() - inicio),
          respuesta.tokensEntrada,
          respuesta.tokensSalida,
        ).lastInsertRowid,
    );
    const guardada = db()
      .prepare(
        "SELECT id, instantanea_json, texto, contenido_json, proveedor, modelo, modelo_respuesta, creado_en FROM retroalimentacion WHERE id = ?",
      )
      .get(id) as FilaRetro;
    return aRetroalimentacion(guardada);
  } catch (error) {
    const codigo = error instanceof ErrorIA ? error.codigoIA : "error";
    db()
      .prepare("INSERT INTO retroalimentacion_intento (diagrama_id, proveedor, modelo, codigo) VALUES (?, ?, ?, ?)")
      .run(diagramaId, proveedor, modelo, codigo);
    throw error;
  }
}
