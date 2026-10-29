import { z } from "zod";

/*
 * Retroalimentación con IA (HU-19 a HU-22). El modelo devuelve un resumen y
 * observaciones; el servidor las valida, recorta y traduce sus referencias a
 * los elementos reales del diagrama del estudiante, para resaltarlos en el
 * lienzo. Nunca hay calificación ni puntaje.
 */

export const TipoObservacionIA = z.enum(["acierto", "falta", "sobra", "revisar"]);
export type TipoObservacionIA = z.infer<typeof TipoObservacionIA>;

export const AspectoObservacionIA = z.enum(["entidad", "relacion", "atributo", "clave", "cardinalidad", "participacion", "general"]);
export type AspectoObservacionIA = z.infer<typeof AspectoObservacionIA>;

export const ETIQUETA_TIPO_OBSERVACION: Record<TipoObservacionIA, string> = {
  acierto: "Bien resuelto",
  falta: "Algo que falta",
  sobra: "Algo que sobra",
  revisar: "Para revisar",
};

/** Un elemento del diagrama del estudiante citado por una observación, con su nombre al momento de la retroalimentación. */
export interface ElementoCitado {
  id: string;
  nombre: string;
  tipo: "entidad" | "relacion" | "atributo" | "participacion";
}

export interface ObservacionIA {
  tipo: TipoObservacionIA;
  aspecto: AspectoObservacionIA;
  pista: string;
  elementos: ElementoCitado[];
}

/** HU-21. Una retroalimentación del historial. */
export interface Retroalimentacion {
  id: number;
  creadoEn: string;
  proveedor: string;
  /** El modelo que respondió según el proveedor; si no lo informó, el configurado. */
  modelo: string;
  resumen: string;
  observaciones: ObservacionIA[];
  /** Huella semántica de la solución que se revisó, para saber si el diagrama cambió después. */
  huella: string;
}

/** Lo que una observación pide atender; los aciertos no son trabajo pendiente. */
export const TIPOS_POR_ATENDER: readonly TipoObservacionIA[] = ["falta", "sobra", "revisar"];

/** Cuántas observaciones de una retroalimentación piden trabajo. Con cero, la solución puede estar lista. */
export function observacionesPorAtender(r: Pick<Retroalimentacion, "observaciones">): number {
  return r.observaciones.filter((o) => TIPOS_POR_ATENDER.includes(o.tipo)).length;
}

/**
 * HU-21. Lo último que dijo la retroalimentación sobre la solución de un
 * ejercicio, para retomarlo desde el inicio del estudiante. `vigente` dice si
 * el diagrama sigue significando lo mismo que cuando se revisó.
 */
export interface UltimaRetroalimentacion {
  ejercicioId: number;
  retroalimentacion: Retroalimentacion;
  vigente: boolean;
}

/** Límites de lo que se muestra; lo que el modelo escriba de más se recorta. */
export const LIMITES_RETROALIMENTACION = {
  resumen: 700,
  pista: 450,
  observaciones: 10,
} as const;
