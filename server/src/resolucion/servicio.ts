import type { Resolucion } from "@der/shared";
import { db } from "../db/conexion.js";
import { obtener } from "../diagramas/servicio.js";
import { ErrorHttp } from "../errores.js";
import { gruposConEjercicioDe, rutaDelEstudiante } from "../progresion/ruta.js";
import { puedeResolver } from "./acceso.js";

/*
 * HU-13. El estudiante resuelve los ejercicios de la ruta de sus grupos
 * (HU-16). Su solución es una fila de `diagrama` con `ejercicio_id`, una por
 * estudiante y ejercicio. Nada de aquí devuelve el diagrama de referencia.
 */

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

/**
 * HU-13 y HU-16. La marca de terminado la pone (y la quita) el propio
 * estudiante. Al marcar, se registran los niveles que eso desbloquea en sus
 * grupos: si después la quita, esos niveles siguen desbloqueados.
 */
export function marcarTerminado(usuarioId: number, ejercicioId: number, terminado: boolean): { terminadoEn: string | null } {
  puedeResolver(usuarioId, ejercicioId);
  const id = idSolucion(usuarioId, ejercicioId);
  if (id === undefined) throw new ErrorHttp(404, "Aún no empiezas este ejercicio.");
  db()
    .prepare(`UPDATE diagrama SET terminado_en = ${terminado ? "datetime('now')" : "NULL"} WHERE id = ?`)
    .run(id);
  if (terminado) for (const grupoId of gruposConEjercicioDe(usuarioId, ejercicioId)) rutaDelEstudiante(grupoId, usuarioId);
  const { terminado_en } = db().prepare("SELECT terminado_en FROM diagrama WHERE id = ?").get(id) as { terminado_en: string | null };
  return { terminadoEn: terminado_en };
}
