import type { Dificultad, EnunciadoEjercicio } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { gruposConEjercicioDe, rutaDelEstudiante } from "../progresion/ruta.js";

/*
 * HU-13. Política de acceso a los ejercicios. Vive aparte del servicio de
 * resolución para que los módulos que la consultan (diagramas,
 * retroalimentación) no dependan de él, y él sí pueda depender de diagramas.
 */

interface FilaEnunciado {
  id: number;
  titulo: string;
  minimundo: string;
  dificultad: Dificultad;
}

/**
 * Regla única de acceso a un ejercicio (HU-13 y HU-16): está publicado y lo
 * tiene en su ruta, en un nivel desbloqueado, algún grupo que el estudiante
 * integra. Un ejercicio no disponible (incluido uno bloqueado) responde como
 * inexistente, así su minimundo no se filtra.
 */
export function puedeResolver(usuarioId: number, ejercicioId: number): EnunciadoEjercicio {
  const fila = db()
    .prepare("SELECT id, titulo, minimundo, dificultad FROM ejercicio WHERE id = ? AND estado = 'publicado'")
    .get(ejercicioId) as FilaEnunciado | undefined;
  const desbloqueado =
    fila !== undefined &&
    gruposConEjercicioDe(usuarioId, ejercicioId).some((grupoId) =>
      rutaDelEstudiante(grupoId, usuarioId).niveles.some((n) => n.desbloqueado && n.ejercicios.some((e) => e.id === ejercicioId)),
    );
  if (!fila || !desbloqueado) throw new ErrorHttp(404, "Ese ejercicio no existe o ya no está disponible.");
  return { id: fila.id, titulo: fila.titulo, minimundo: fila.minimundo, dificultad: fila.dificultad };
}
