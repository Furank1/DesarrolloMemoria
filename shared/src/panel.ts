import type { Dificultad } from "./ejercicios.js";

/*
 * Panel del docente: la página de inicio resume lo que conviene atender y
 * cómo avanzan los grupos. Es una mejora sin historia de usuario propia; se
 * arma con los datos de las historias de grupos y progresión (HU-14 a HU-17).
 * Las retroalimentaciones solo aparecen como un total semanal: el historial
 * de cada estudiante es privado.
 */

/** Días sin tocar un ejercicio de la ruta tras los que un integrante aparece como sin actividad. */
export const DIAS_SIN_ACTIVIDAD = 7;

export interface EstudianteBreve {
  id: number;
  nombre: string;
}

/** Integrantes de un grupo que no terminaron la ruta y llevan días sin trabajar en ella. */
export interface GrupoSinActividad {
  grupo: { id: number; nombre: string };
  /** `ultimaActividad` es null si nunca trabajó en un ejercicio de la ruta. */
  estudiantes: (EstudianteBreve & { ultimaActividad: string | null })[];
}

/** Lo que el docente puede resolver ahora. Cada lista viene vacía si no hay nada que atender. */
export interface AtencionPanel {
  /** Estudiantes activos que no integran ningún grupo: no tienen ejercicios que resolver. */
  sinGrupo: EstudianteBreve[];
  /** Grupos con integrantes y sin ejercicios en la ruta. */
  rutasVacias: { id: number; nombre: string; integrantes: number }[];
  sinActividad: GrupoSinActividad[];
  borradores: { id: number; titulo: string }[];
}

export interface ResumenGrupoPanel {
  id: number;
  nombre: string;
  integrantes: number;
  ejercicios: number;
  /** Promedio de la fracción de la ruta que completó cada integrante (0 a 1); null sin integrantes o sin ruta. */
  avance: number | null;
  /** Integrantes según el nivel más alto que desbloquearon, solo los niveles que tiene la ruta, en orden creciente. */
  porNivel: { nivel: Dificultad; integrantes: number }[];
  /** Integrantes que trabajaron en un ejercicio de la ruta en los últimos siete días. */
  activos: number;
}

/** Un ejercicio de alguna ruta con soluciones empezadas que no se terminan. */
export interface EjercicioTrabado {
  id: number;
  titulo: string;
  dificultad: Dificultad;
  /** Estudiantes que lo empezaron (en curso o terminado). */
  empezados: number;
  terminados: number;
}

export interface CifraSemanal {
  /** Últimos siete días. */
  actual: number;
  /** Los siete días anteriores. */
  anterior: number;
}

export interface ActividadSemanal {
  completados: CifraSemanal;
  /** Niveles desbloqueados al completar el anterior; el primero de cada ruta no cuenta, porque está siempre abierto. */
  niveles: CifraSemanal;
  estudiantesActivos: CifraSemanal;
  retroalimentaciones: CifraSemanal;
}

export interface PanelDocente {
  atencion: AtencionPanel;
  grupos: ResumenGrupoPanel[];
  trabados: EjercicioTrabado[];
  semana: ActividadSemanal;
}
