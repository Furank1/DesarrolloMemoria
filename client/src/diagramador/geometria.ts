import type { TipoNodo } from "@der/shared";

export interface Punto {
  x: number;
  y: number;
}

/** Caja de un elemento: su centro y su tamaño medido. */
export interface Caja extends Punto {
  ancho: number;
  alto: number;
}

/**
 * Punto donde la recta que sale del centro de `caja` hacia `hacia` cruza el
 * borde de la forma: rectángulo (entidad), rombo (relación) o elipse
 * (atributo). Las aristas no usan puntos de anclaje fijos: salen siempre del
 * borde real, en la dirección del otro elemento.
 */
export function puntoEnBorde(forma: TipoNodo, caja: Caja, hacia: Punto): Punto {
  const dx = hacia.x - caja.x;
  const dy = hacia.y - caja.y;
  if (dx === 0 && dy === 0) return { x: caja.x, y: caja.y };
  const a = caja.ancho / 2;
  const b = caja.alto / 2;
  let t: number;
  if (forma === "entidad") {
    t = Math.min(dx === 0 ? Infinity : a / Math.abs(dx), dy === 0 ? Infinity : b / Math.abs(dy));
  } else if (forma === "relacion") {
    t = 1 / (Math.abs(dx) / a + Math.abs(dy) / b);
  } else {
    t = 1 / Math.sqrt((dx * dx) / (a * a) + (dy * dy) / (b * b));
  }
  return { x: caja.x + dx * t, y: caja.y + dy * t };
}

/** Vector unitario perpendicular (a la izquierda) de la recta de `p` a `q`. */
export function normal(p: Punto, q: Punto): Punto {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const largo = Math.hypot(dx, dy) || 1;
  return { x: -dy / largo, y: dx / largo };
}

/** Vector unitario de `p` hacia `q`. */
export function direccion(p: Punto, q: Punto): Punto {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const largo = Math.hypot(dx, dy) || 1;
  return { x: dx / largo, y: dy / largo };
}

export function desplazar(p: Punto, v: Punto, cantidad: number): Punto {
  return { x: p.x + v.x * cantidad, y: p.y + v.y * cantidad };
}

/**
 * Tramo visible de una arista entre dos elementos, desplazado en paralelo
 * cuando hay dos conexiones entre la misma pareja (relación recursiva).
 * Se traza de centro a centro: los nodos tienen relleno opaco y tapan la
 * parte interior, así que la línea siempre nace en el borde de la forma.
 */
export function tramo(origen: Punto, destino: Punto, desplazamiento: number): { desde: Punto; hasta: Punto } {
  const n = normal(origen, destino);
  return { desde: desplazar(origen, n, desplazamiento), hasta: desplazar(destino, n, desplazamiento) };
}

/** Resultado de alinear una figura que se arrastra: dónde queda y qué guías mostrar. */
export interface Alineacion extends Punto {
  /** Coordenada x de la guía vertical, si la figura quedó alineada en horizontal. */
  guiaX: number | null;
  /** Coordenada y de la guía horizontal, si quedó alineada en vertical. */
  guiaY: number | null;
}

/**
 * Guías de alineación: si el centro o un borde de la figura que se arrastra
 * queda a `umbral` o menos del centro o de un borde de otra, se ajusta para
 * coincidir exactamente y se informa la guía. Se elige la coincidencia más
 * cercana en cada eje.
 */
export function alinear(movida: Caja, otras: readonly Caja[], umbral: number): Alineacion {
  // El centro va primero: ante un empate, la guía por centros gana a la de bordes.
  const referenciasDe = (c: number, medio: number) => [c, c - medio, c + medio];
  let mejorX: { delta: number; guia: number } | null = null;
  let mejorY: { delta: number; guia: number } | null = null;
  const propiasX = referenciasDe(movida.x, movida.ancho / 2);
  const propiasY = referenciasDe(movida.y, movida.alto / 2);
  for (const o of otras) {
    for (const objetivo of referenciasDe(o.x, o.ancho / 2)) {
      for (const propia of propiasX) {
        const delta = objetivo - propia;
        if (Math.abs(delta) <= umbral && (!mejorX || Math.abs(delta) < Math.abs(mejorX.delta))) mejorX = { delta, guia: objetivo };
      }
    }
    for (const objetivo of referenciasDe(o.y, o.alto / 2)) {
      for (const propia of propiasY) {
        const delta = objetivo - propia;
        if (Math.abs(delta) <= umbral && (!mejorY || Math.abs(delta) < Math.abs(mejorY.delta))) mejorY = { delta, guia: objetivo };
      }
    }
  }
  return {
    x: movida.x + (mejorX?.delta ?? 0),
    y: movida.y + (mejorY?.delta ?? 0),
    guiaX: mejorX?.guia ?? null,
    guiaY: mejorY?.guia ?? null,
  };
}

/** Separación entre las dos líneas de una relación recursiva. */
export const SEPARACION_PARALELAS = 11;
