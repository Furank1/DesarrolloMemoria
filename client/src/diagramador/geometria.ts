import type { Ancla, TipoNodo } from "@der/shared";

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

/** Lados de una figura, en el orden de las agujas del reloj desde arriba. */
export type Lado = "arriba" | "derecha" | "abajo" | "izquierda";
export const LADOS: readonly Lado[] = ["arriba", "derecha", "abajo", "izquierda"];
export const OPUESTO: Record<Lado, Lado> = { arriba: "abajo", derecha: "izquierda", abajo: "arriba", izquierda: "derecha" };

/** Punto medio de cada lado: el ancla que usan las flechas de una figura. */
export const ANCLA_LADO: Record<Lado, Ancla> = {
  arriba: { x: 0.5, y: 0 },
  derecha: { x: 1, y: 0.5 },
  abajo: { x: 0.5, y: 1 },
  izquierda: { x: 0, y: 0.5 },
};

/** Vector unitario hacia afuera de cada lado. */
export const SENTIDO: Record<Lado, Punto> = { arriba: { x: 0, y: -1 }, derecha: { x: 1, y: 0 }, abajo: { x: 0, y: 1 }, izquierda: { x: -1, y: 0 } };

const enElipse = (grados: number): Ancla => {
  const r = (grados * Math.PI) / 180;
  return { x: Math.round((0.5 + 0.5 * Math.cos(r)) * 1e4) / 1e4, y: Math.round((0.5 + 0.5 * Math.sin(r)) * 1e4) / 1e4 };
};

/**
 * Puntos del borde donde se puede anclar una conexión, todos sobre el
 * contorno real de la forma: tres por lado en el rectángulo, los vértices y
 * los puntos medios de los lados en el rombo, y ocho alrededor de la elipse.
 */
export const ANCLAS: Record<TipoNodo, readonly Ancla[]> = {
  entidad: [
    { x: 0.25, y: 0 },
    { x: 0.5, y: 0 },
    { x: 0.75, y: 0 },
    { x: 1, y: 0.25 },
    { x: 1, y: 0.5 },
    { x: 1, y: 0.75 },
    { x: 0.75, y: 1 },
    { x: 0.5, y: 1 },
    { x: 0.25, y: 1 },
    { x: 0, y: 0.75 },
    { x: 0, y: 0.5 },
    { x: 0, y: 0.25 },
  ],
  relacion: [
    { x: 0.5, y: 0 },
    { x: 0.75, y: 0.25 },
    { x: 1, y: 0.5 },
    { x: 0.75, y: 0.75 },
    { x: 0.5, y: 1 },
    { x: 0.25, y: 0.75 },
    { x: 0, y: 0.5 },
    { x: 0.25, y: 0.25 },
  ],
  atributo: [-90, -45, 0, 45, 90, 135, 180, 225].map(enElipse),
};

/**
 * Ancla que corresponde a un punto de conexión de la figura: `a-<n>` es el
 * punto "x" número n; `f-<lado>`, la flecha de ese lado. Soltar sobre el
 * cuerpo (`destino`) no corresponde a ninguna cruz: quien conecta elige la más cercana al cursor.
 */
export function anclaDeHandle(forma: TipoNodo, handle: string | null | undefined): Ancla | undefined {
  if (!handle) return undefined;
  if (handle.startsWith("a-")) return ANCLAS[forma][Number(handle.slice(2))];
  if (handle.startsWith("f-")) return ANCLA_LADO[handle.slice(2) as Lado];
  return undefined;
}

/** Coordenadas en el lienzo de un ancla de la caja. */
export function puntoDeAncla(caja: Caja, ancla: Ancla): Punto {
  return { x: caja.x + (ancla.x - 0.5) * caja.ancho, y: caja.y + (ancla.y - 0.5) * caja.alto };
}

/** Las anclas de la forma, de la más cercana a la más lejana de un punto del lienzo. */
function porCercania(forma: TipoNodo, caja: Caja, punto: Punto): Ancla[] {
  const distancia = (a: Ancla) => {
    const p = puntoDeAncla(caja, a);
    return Math.hypot(p.x - punto.x, p.y - punto.y);
  };
  return [...ANCLAS[forma]].sort((a, b) => distancia(a) - distancia(b));
}

/** El ancla de la forma más cercana a un punto del lienzo. */
export function anclaMasCercana(forma: TipoNodo, caja: Caja, punto: Punto): Ancla {
  return porCercania(forma, caja, punto)[0]!;
}

const mismaAncla = (a: Ancla, b: Ancla) => a.x === b.x && a.y === b.y;

/**
 * Cruces enfrentadas de dos figuras: en cada una, la más cercana al punto
 * donde la recta entre ambos centros cruza su borde. Es donde se anclan las
 * conexiones que se crean sin elegir una cruz (desde la paleta o un atajo).
 * `ocupadas` son los pares que ya usa otra conexión entre las mismas figuras
 * (relación recursiva): se pasa al siguiente par más cercano, para que las
 * dos líneas no queden una encima de la otra.
 */
export function anclasEnfrentadas(
  formaA: TipoNodo,
  cajaA: Caja,
  formaB: TipoNodo,
  cajaB: Caja,
  ocupadas: readonly { a: Ancla; b: Ancla }[] = [],
): { a: Ancla; b: Ancla } {
  const candidatasA = porCercania(formaA, cajaA, puntoEnBorde(formaA, cajaA, cajaB));
  const candidatasB = porCercania(formaB, cajaB, puntoEnBorde(formaB, cajaB, cajaA));
  for (let i = 0; i < Math.min(candidatasA.length, candidatasB.length); i++) {
    const par = { a: candidatasA[i]!, b: candidatasB[i]! };
    if (!ocupadas.some((o) => mismaAncla(o.a, par.a) || mismaAncla(o.b, par.b))) return par;
  }
  return { a: candidatasA[0]!, b: candidatasB[0]! };
}

/** Un extremo de una conexión: la forma, su caja y el ancla, si es fijo. */
export interface Extremo {
  forma: TipoNodo;
  caja: Caja;
  ancla?: Ancla;
}

export interface Tramo {
  /** Desde y hasta dónde se traza la línea. */
  desde: Punto;
  hasta: Punto;
  /** Dónde toca la línea el borde de cada forma (para las etiquetas y los extremos editables). */
  bordeDesde: Punto;
  bordeHasta: Punto;
}

/**
 * Tramo visible de una conexión. Un extremo fijo sale de su ancla; uno
 * flotante, del centro de su forma en dirección al otro extremo. Los nodos
 * tienen relleno opaco y tapan la parte interior, así que la línea siempre
 * nace en el borde. Si ambos extremos son flotantes y hay dos conexiones
 * entre la misma pareja (relación recursiva), se desplazan en paralelo.
 */
export function extremos(a: Extremo, b: Extremo, desplazamiento: number): Tramo {
  const fijoA = a.ancla ? puntoDeAncla(a.caja, a.ancla) : null;
  const fijoB = b.ancla ? puntoDeAncla(b.caja, b.ancla) : null;
  if (!fijoA && !fijoB) {
    const n = normal(a.caja, b.caja);
    return {
      desde: desplazar(a.caja, n, desplazamiento),
      hasta: desplazar(b.caja, n, desplazamiento),
      bordeDesde: desplazar(puntoEnBorde(a.forma, a.caja, b.caja), n, desplazamiento),
      bordeHasta: desplazar(puntoEnBorde(b.forma, b.caja, a.caja), n, desplazamiento),
    };
  }
  const desde = fijoA ?? { x: a.caja.x, y: a.caja.y };
  const hasta = fijoB ?? { x: b.caja.x, y: b.caja.y };
  return { desde, hasta, bordeDesde: fijoA ?? puntoEnBorde(a.forma, a.caja, hasta), bordeHasta: fijoB ?? puntoEnBorde(b.forma, b.caja, desde) };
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
