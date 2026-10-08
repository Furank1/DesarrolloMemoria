import type { Dificultad, EjercicioDisponible, EnunciadoEjercicio, EstadoResolucion, Resolucion } from "@der/shared";
import { db } from "../db/conexion.js";
import { obtener } from "../diagramas/servicio.js";
import { ErrorHttp } from "../errores.js";

/*
 * HU-13, versión mínima. El estudiante resuelve los ejercicios publicados. Su
 * solución es una fila de `diagrama` con `ejercicio_id`, una por estudiante y
 * ejercicio. Nada de aquí devuelve el diagrama de referencia.
 */

interface FilaEnunciado {
  id: number;
  titulo: string;
  minimundo: string;
  dificultad: Dificultad;
}

/**
 * Regla única de acceso a un ejercicio. Hoy basta con que esté publicado;
 * con HU-15 y HU-16 se le sumarán la pertenencia a un grupo que lo tenga en
 * su ruta y el nivel desbloqueado. Un ejercicio no disponible responde como
 * inexistente.
 */
export function puedeResolver(_usuarioId: number, ejercicioId: number): EnunciadoEjercicio {
  const fila = db()
    .prepare("SELECT id, titulo, minimundo, dificultad FROM ejercicio WHERE id = ? AND estado = 'publicado'")
    .get(ejercicioId) as FilaEnunciado | undefined;
  if (!fila) throw new ErrorHttp(404, "Ese ejercicio no existe o ya no está disponible.");
  return { id: fila.id, titulo: fila.titulo, minimundo: fila.minimundo, dificultad: fila.dificultad };
}

interface FilaDisponible {
  id: number;
  titulo: string;
  dificultad: Dificultad;
  diagrama_id: number | null;
  elementos: number | null;
  terminado_en: string | null;
  actualizado_en: string | null;
  retroalimentaciones: number;
}

function estadoDe(f: FilaDisponible): EstadoResolucion {
  if (f.terminado_en) return "terminado";
  return f.diagrama_id !== null && (f.elementos ?? 0) > 0 ? "en-curso" : "sin-empezar";
}

/** Ejercicios publicados, por dificultad y título, con el avance del estudiante en cada uno. */
export function listarDisponibles(usuarioId: number): EjercicioDisponible[] {
  const filas = db()
    .prepare(
      `SELECT e.id, e.titulo, e.dificultad, d.id AS diagrama_id, d.terminado_en, d.actualizado_en,
              json_array_length(d.contenido_json, '$.nodos') AS elementos,
              (SELECT COUNT(*) FROM retroalimentacion r WHERE r.diagrama_id = d.id) AS retroalimentaciones
       FROM ejercicio e
       LEFT JOIN diagrama d ON d.ejercicio_id = e.id AND d.usuario_id = ?
       WHERE e.estado = 'publicado'
       ORDER BY CASE e.dificultad WHEN 'basico' THEN 0 WHEN 'intermedio' THEN 1 ELSE 2 END, e.titulo COLLATE NOCASE`,
    )
    .all(usuarioId) as FilaDisponible[];
  return filas.map((f) => ({
    id: f.id,
    titulo: f.titulo,
    dificultad: f.dificultad,
    estado: estadoDe(f),
    actualizadoEn: f.diagrama_id !== null ? f.actualizado_en : null,
    retroalimentaciones: f.retroalimentaciones,
  }));
}

function idSolucion(usuarioId: number, ejercicioId: number): number | undefined {
  return (
    db().prepare("SELECT id FROM diagrama WHERE usuario_id = ? AND ejercicio_id = ?").get(usuarioId, ejercicioId) as
      | { id: number }
      | undefined
  )?.id;
}

/** Abre la solución del estudiante, creándola vacía la primera vez. */
export function abrirResolucion(usuarioId: number, ejercicioId: number): Resolucion {
  const ejercicio = puedeResolver(usuarioId, ejercicioId);
  // La restricción UNIQUE(usuario_id, ejercicio_id) evita duplicados si se abre dos veces a la vez.
  db().prepare("INSERT OR IGNORE INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(usuarioId, ejercicioId);
  const id = idSolucion(usuarioId, ejercicioId)!;
  const { terminado_en } = db().prepare("SELECT terminado_en FROM diagrama WHERE id = ?").get(id) as { terminado_en: string | null };
  return { ejercicio, diagrama: obtener(usuarioId, id), terminadoEn: terminado_en };
}

/** HU-13. La marca de terminado la pone (y la quita) el propio estudiante. */
export function marcarTerminado(usuarioId: number, ejercicioId: number, terminado: boolean): { terminadoEn: string | null } {
  puedeResolver(usuarioId, ejercicioId);
  const id = idSolucion(usuarioId, ejercicioId);
  if (id === undefined) throw new ErrorHttp(404, "Aún no empiezas este ejercicio.");
  db()
    .prepare(`UPDATE diagrama SET terminado_en = ${terminado ? "datetime('now')" : "NULL"} WHERE id = ?`)
    .run(id);
  const { terminado_en } = db().prepare("SELECT terminado_en FROM diagrama WHERE id = ?").get(id) as { terminado_en: string | null };
  return { terminadoEn: terminado_en };
}
