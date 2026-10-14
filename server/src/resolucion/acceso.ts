import type { Dificultad, EnunciadoEjercicio } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";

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
