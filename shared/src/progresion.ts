import type { Dificultad } from "./ejercicios.js";
import type { EjercicioDisponible } from "./resolucion.js";

/*
 * Progresión del estudiante por la ruta de sus grupos (HU-16). Un ejercicio
 * está completado cuando el estudiante lo marca como terminado. El nivel de
 * menor dificultad está siempre desbloqueado; cada uno de los siguientes, al
 * completar el anterior, y desde entonces no vuelve a bloquearse.
 */

/** Un nivel de la ruta, tal como lo ve el estudiante. Los niveles sin ejercicios no aparecen. */
export interface NivelEstudiante {
  nivel: Dificultad;
  desbloqueado: boolean;
  /** Ejercicios del nivel que aún no completa. Con cero, el nivel siguiente queda desbloqueado. */
  faltan: number;
  /** En el orden que fijó el docente. Los de un nivel bloqueado se ven, pero no se pueden abrir. */
  ejercicios: EjercicioDisponible[];
}

/** HU-16. Un grupo del estudiante con su ruta y su avance individual. */
export interface RutaEstudiante {
  grupo: { id: number; nombre: string; descripcion: string };
  niveles: NivelEstudiante[];
  completados: number;
  total: number;
}

/** El nivel más alto que el estudiante ya desbloqueó en la ruta; null si la ruta está vacía. */
export function nivelAlcanzado(niveles: NivelEstudiante[]): Dificultad | null {
  return niveles.filter((n) => n.desbloqueado).at(-1)?.nivel ?? null;
}

/**
 * El nivel que el estudiante está desbloqueando ahora y cuántos ejercicios
 * del anterior le faltan para lograrlo; null si ya los desbloqueó todos.
 */
export function siguienteDesbloqueo(niveles: NivelEstudiante[]): { nivel: Dificultad; faltan: number } | null {
  const i = niveles.findIndex((n) => !n.desbloqueado);
  if (i <= 0) return null;
  return { nivel: niveles[i]!.nivel, faltan: niveles[i - 1]!.faltan };
}
