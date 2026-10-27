import type { Dificultad } from "./ejercicios.js";

/*
 * Panel del docente: la página de inicio resume cómo avanzan los grupos y la
 * actividad de la semana. Es una mejora sin historia de usuario propia; se
 * arma con los datos de las historias de grupos y progresión (HU-14 a HU-17).
 * Las retroalimentaciones solo aparecen como un total semanal: el historial
 * de cada estudiante es privado.
 */

/** Días sin tocar un ejercicio de la ruta tras los que el avance del grupo marca la última actividad de un integrante. */
export const DIAS_SIN_ACTIVIDAD = 7;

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

export interface CifraSemanal {
  /** Últimos siete días. */
  actual: number;
  /** Los siete días anteriores. */
  anterior: number;
}

export interface ActividadSemanal {
  estudiantesActivos: CifraSemanal;
  completados: CifraSemanal;
  retroalimentaciones: CifraSemanal;
}

export interface PanelDocente {
  grupos: ResumenGrupoPanel[];
  semana: ActividadSemanal;
}
