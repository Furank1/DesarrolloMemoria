import { Diagrama, type ActualizarDiagramaEntrada, type CrearDiagramaEntrada, type DiagramaGuardado, type DiagramaResumen } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { puedeResolver } from "../resolucion/acceso.js";

interface FilaDiagrama {
  id: number;
  titulo: string;
  enunciado: string | null;
  ejercicio_id: number | null;
  contenido_json: string;
  actualizado_en: string;
}

/**
 * Busca un diagrama del usuario. El de otra persona responde igual que uno
 * inexistente, para no revelar que existe (RNF-03).
 */
function propio(usuarioId: number, id: number): FilaDiagrama {
  const fila = db()
    .prepare(
      `SELECT d.id, COALESCE(d.titulo, e.titulo, '') AS titulo, d.enunciado, d.ejercicio_id, d.contenido_json, d.actualizado_en
       FROM diagrama d LEFT JOIN ejercicio e ON e.id = d.ejercicio_id
       WHERE d.id = ? AND d.usuario_id = ?`,
    )
    .get(id, usuarioId) as FilaDiagrama | undefined;
  if (!fila) throw new ErrorHttp(404, "No existe un diagrama tuyo con ese identificador.");
  return fila;
}

function aGuardado(fila: FilaDiagrama): DiagramaGuardado {
  return {
    id: fila.id,
    titulo: fila.titulo,
    enunciado: fila.enunciado ?? "",
    ejercicioId: fila.ejercicio_id,
    // Se vuelve a pasar por el esquema para completar valores por omisión de versiones anteriores.
    contenido: Diagrama.parse(JSON.parse(fila.contenido_json)),
    actualizadoEn: fila.actualizado_en,
  };
}

/** HU-10. Diagramas de práctica libre del usuario, del más reciente al más antiguo. */
export function listarPractica(usuarioId: number): DiagramaResumen[] {
  return db()
    .prepare(
      `SELECT id, titulo, json_array_length(contenido_json, '$.nodos') AS elementos,
              creado_en AS creadoEn, actualizado_en AS actualizadoEn
       FROM diagrama WHERE usuario_id = ? AND ejercicio_id IS NULL
       ORDER BY actualizado_en DESC, id DESC`,
    )
    .all(usuarioId) as DiagramaResumen[];
}

/**
 * HU-09. El último diagrama en que trabajó el estudiante, para retomarlo desde
 * el inicio: una práctica libre o la solución de un ejercicio. Una solución
 * cuenta desde que tiene algo dibujado (abrir el ejercicio ya crea la fila
 * vacía) y solo si su ejercicio sigue disponible, porque si no, no se puede
 * abrir. Null si no ha trabajado en ninguno.
 */
export function ultimoTrabajado(usuarioId: number): DiagramaGuardado | null {
  const candidatos = db()
    .prepare(
      `SELECT d.id, COALESCE(d.titulo, e.titulo, '') AS titulo, d.enunciado, d.ejercicio_id, d.contenido_json, d.actualizado_en
       FROM diagrama d LEFT JOIN ejercicio e ON e.id = d.ejercicio_id
       WHERE d.usuario_id = ? AND (d.ejercicio_id IS NULL OR json_array_length(d.contenido_json, '$.nodos') > 0)
       ORDER BY d.actualizado_en DESC, d.id DESC`,
    )
    .all(usuarioId) as FilaDiagrama[];
  for (const fila of candidatos) {
    if (fila.ejercicio_id === null) return aGuardado(fila);
    try {
      puedeResolver(usuarioId, fila.ejercicio_id);
      return aGuardado(fila);
    } catch (error) {
      if (!(error instanceof ErrorHttp && error.estado === 404)) throw error;
    }
  }
  return null;
}

/** HU-10. Nuevo diagrama de práctica libre, vacío. */
export function crearPractica(usuarioId: number, datos: CrearDiagramaEntrada): DiagramaGuardado {
  const id = Number(
    db()
      .prepare("INSERT INTO diagrama (usuario_id, titulo, enunciado) VALUES (?, ?, ?)")
      .run(usuarioId, datos.titulo, datos.enunciado ?? "").lastInsertRowid,
  );
  return aGuardado(propio(usuarioId, id));
}

/** HU-09. */
export function obtener(usuarioId: number, id: number): DiagramaGuardado {
  return aGuardado(propio(usuarioId, id));
}

/**
 * HU-09. Guarda los campos recibidos. El título y el enunciado son de la
 * práctica libre; en una solución los define el ejercicio.
 */
export function actualizar(usuarioId: number, id: number, datos: ActualizarDiagramaEntrada): DiagramaGuardado {
  const fila = propio(usuarioId, id);
  if (fila.ejercicio_id !== null && (datos.titulo !== undefined || datos.enunciado !== undefined)) {
    throw new ErrorHttp(400, "El título y el enunciado de una solución los define el ejercicio.");
  }
  // Una solución solo se modifica mientras su ejercicio siga disponible (HU-13).
  if (fila.ejercicio_id !== null) {
    try {
      puedeResolver(usuarioId, fila.ejercicio_id);
    } catch (error) {
      // Solo "no disponible" se traduce; cualquier otro fallo sigue su curso como error inesperado.
      if (error instanceof ErrorHttp && error.estado === 404) {
        throw new ErrorHttp(409, "Este ejercicio ya no está disponible, así que tu solución no se puede modificar.");
      }
      throw error;
    }
  }
  const cambios: string[] = [];
  const valores: unknown[] = [];
  if (datos.titulo !== undefined) {
    cambios.push("titulo = ?");
    valores.push(datos.titulo);
  }
  if (datos.enunciado !== undefined) {
    cambios.push("enunciado = ?");
    valores.push(datos.enunciado);
  }
  if (datos.contenido !== undefined) {
    cambios.push("contenido_json = ?");
    valores.push(JSON.stringify(datos.contenido));
  }
  if (cambios.length > 0) {
    db()
      .prepare(`UPDATE diagrama SET ${cambios.join(", ")}, actualizado_en = datetime('now') WHERE id = ?`)
      .run(...valores, id);
  }
  return aGuardado(propio(usuarioId, id));
}

/** HU-10. Solo la práctica libre se elimina desde aquí; una solución pertenece a su ejercicio. */
export function eliminarPractica(usuarioId: number, id: number): void {
  const fila = propio(usuarioId, id);
  if (fila.ejercicio_id !== null) throw new ErrorHttp(400, "Una solución de ejercicio no se puede eliminar.");
  db().prepare("DELETE FROM diagrama WHERE id = ?").run(id);
}
