import rough from "roughjs";
import type { Options } from "roughjs/bin/core";

/*
 * Trazo a mano (roughjs): las mismas figuras de Chen, dibujadas como en una
 * pizarra. Cada elemento usa una semilla derivada de su id, así el trazo no
 * "tiembla" al volver a dibujarse cuando se mueve o se renombra. Es solo
 * presentación: el diagrama guardado no cambia.
 */

export interface Ruta {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill?: string;
}

const generador = rough.generator();

/** Semilla estable para un id (roughjs acepta enteros positivos). */
export function semillaDe(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 2_000_000_000) + 1;
}

const BASE: Options = { roughness: 1.1, bowing: 1.2, strokeWidth: 1.5, fillStyle: "solid" };

function aRutas(dibujo: ReturnType<typeof generador.rectangle>): Ruta[] {
  return generador.toPaths(dibujo).map((p) => ({ d: p.d, stroke: p.stroke, strokeWidth: p.strokeWidth, fill: p.fill }));
}

export function rectanguloMano(x: number, y: number, ancho: number, alto: number, opciones: Options): Ruta[] {
  return aRutas(generador.rectangle(x, y, ancho, alto, { ...BASE, ...opciones }));
}

export function romboMano(cx: number, cy: number, a: number, b: number, opciones: Options): Ruta[] {
  return aRutas(
    generador.polygon(
      [
        [cx, cy - b],
        [cx + a, cy],
        [cx, cy + b],
        [cx - a, cy],
      ],
      { ...BASE, ...opciones },
    ),
  );
}

export function elipseMano(cx: number, cy: number, ancho: number, alto: number, opciones: Options): Ruta[] {
  return aRutas(generador.ellipse(cx, cy, ancho, alto, { ...BASE, ...opciones }));
}

export function lineaMano(x1: number, y1: number, x2: number, y2: number, opciones: Options): Ruta[] {
  return aRutas(generador.line(x1, y1, x2, y2, { ...BASE, roughness: 0.9, ...opciones }));
}
