import type { TipoNodo } from "@der/shared";
import { SENTIDO, type Caja, type Lado, type Punto } from "./geometria";
import { TAMANO_ESTIMADO, type AristaDER, type NodoDER } from "./modelo";

/*
 * Dónde aparece un elemento nuevo. Cuando se agrega conectado a otro, se busca
 * un lugar a su alrededor que no pise a nadie y que se aleje de las líneas que
 * ya salen de él, para que el diagrama crezca ordenado sin que haya que
 * reacomodarlo a mano.
 */

const GRILLA = 10;
/** Ajusta un punto a la grilla del lienzo. */
export const aGrilla = (p: Punto): Punto => ({ x: Math.round(p.x / GRILLA) * GRILLA, y: Math.round(p.y / GRILLA) * GRILLA });

function tamano(n: NodoDER) {
  const estimado = TAMANO_ESTIMADO[n.type];
  return { ancho: n.measured?.width ?? estimado.ancho, alto: n.measured?.height ?? estimado.alto };
}

/** Caja de un nodo (su centro y su tamaño medido, o el estimado si aún no se mide). */
export function cajaDeNodo(n: NodoDER): Caja {
  return { x: n.position.x, y: n.position.y, ...tamano(n) };
}

/** true si una forma de tipo `tipo` centrada en `p` se superpone con algún nodo. */
function choca(p: Punto, tipo: TipoNodo, nodos: readonly NodoDER[]): boolean {
  const propio = TAMANO_ESTIMADO[tipo];
  return nodos.some((n) => {
    const t = tamano(n);
    return Math.abs(n.position.x - p.x) < (t.ancho + propio.ancho) / 2 + 14 && Math.abs(n.position.y - p.y) < (t.alto + propio.alto) / 2 + 10;
  });
}

/** Diferencia angular mínima, en grados, entre `a` y cada ángulo de `otros`. */
function holgura(a: number, otros: number[]): number {
  if (!otros.length) return 360;
  return Math.min(...otros.map((o) => {
    const d = Math.abs(((a - o) % 360) + 360) % 360;
    return Math.min(d, 360 - d);
  }));
}

/** Ángulos preferidos (0° = derecha, −90° = arriba) y radios según qué se agrega junto a qué. */
function preferencias(ancla: NodoDER, tipo: TipoNodo, nodos: readonly NodoDER[], aristas: readonly AristaDER[]): { angulos: number[]; rx: number; ry: number } {
  if (tipo === "atributo" && ancla.type === "atributo") {
    // Subatributos: hacia afuera, lejos del dueño del compuesto.
    const aDuenio = aristas.find((a) => a.target === ancla.id && a.data?.tipo === "pertenencia");
    const duenio = aDuenio && nodos.find((n) => n.id === aDuenio.source);
    const base = duenio ? (Math.atan2(ancla.position.y - duenio.position.y, ancla.position.x - duenio.position.x) * 180) / Math.PI : -90;
    return { angulos: [base, base - 40, base + 40, base - 75, base + 75], rx: 125, ry: 80 };
  }
  if (tipo === "atributo") {
    return { angulos: [-90, -55, -125, -25, -155, 90, 55, 125, 0, 180], rx: 150, ry: 95 };
  }
  // Relación junto a una entidad, o entidad junto a una relación.
  return { angulos: [0, 180, 90, -90, 45, -45, 135, -135], rx: 230, ry: 150 };
}

export function posicionJunto(ancla: NodoDER, tipo: TipoNodo, nodos: readonly NodoDER[], aristas: readonly AristaDER[]): Punto {
  const vecinos = aristas
    .filter((a) => a.source === ancla.id || a.target === ancla.id)
    .map((a) => nodos.find((n) => n.id === (a.source === ancla.id ? a.target : a.source)))
    .filter((n): n is NodoDER => !!n)
    .map((n) => (Math.atan2(n.position.y - ancla.position.y, n.position.x - ancla.position.x) * 180) / Math.PI);

  const { angulos, rx, ry } = preferencias(ancla, tipo, nodos, aristas);
  // Primero los ángulos más alejados de las líneas existentes; a igual holgura, el orden de preferencia.
  const ordenados = angulos
    .map((a, i) => ({ a, i, h: Math.min(holgura(a, vecinos), 60) }))
    .sort((p, q) => q.h - p.h || p.i - q.i);

  for (const escala of [1, 1.35, 1.7, 2.1]) {
    for (const { a } of ordenados) {
      const rad = (a * Math.PI) / 180;
      const p = aGrilla({ x: ancla.position.x + Math.cos(rad) * rx * escala, y: ancla.position.y + Math.sin(rad) * ry * escala });
      if (!choca(p, tipo, nodos)) return p;
    }
  }
  const rad = ((ordenados[0]?.a ?? -90) * Math.PI) / 180;
  return aGrilla({ x: ancla.position.x + Math.cos(rad) * rx, y: ancla.position.y + Math.sin(rad) * ry });
}

/**
 * Dónde queda lo que se crea desde una flecha (como en draw.io): en esa
 * dirección, a una distancia que deja ver la línea y su cardinalidad. Si el
 * lugar está ocupado, se aleja en la misma dirección y, si tampoco hay
 * espacio, se corre hacia los costados.
 */
export function posicionEnDireccion(ancla: NodoDER, lado: Lado, tipo: TipoNodo, nodos: readonly NodoDER[]): Punto {
  const propio = tamano(ancla);
  const nuevo = TAMANO_ESTIMADO[tipo];
  const s = SENTIDO[lado];
  const horizontal = s.x !== 0;
  const separacion = tipo === "atributo" ? 50 : horizontal ? 90 : 64;
  const distancia = horizontal ? (propio.ancho + nuevo.ancho) / 2 + separacion : (propio.alto + nuevo.alto) / 2 + separacion;
  const lateral = horizontal ? nuevo.alto + 24 : nuevo.ancho + 24;
  const otros = nodos.filter((n) => n.id !== ancla.id);
  // Primero en línea recta, cada vez más lejos; solo después hacia los costados.
  for (const corrimiento of [0, 1, -1, 2, -2]) {
    for (const lejos of [0, 1, 2]) {
      const d = distancia + lejos * (horizontal ? nuevo.ancho : nuevo.alto + 30);
      const p = aGrilla({ x: ancla.position.x + s.x * d + (horizontal ? 0 : corrimiento * lateral), y: ancla.position.y + s.y * d + (horizontal ? corrimiento * lateral : 0) });
      if (!choca(p, tipo, otros)) return p;
    }
  }
  return aGrilla({ x: ancla.position.x + s.x * distancia, y: ancla.position.y + s.y * distancia });
}

/** El punto pedido, o el primero libre en diagonal si ya hay algo ahí (para no apilar elementos). */
export function lugarLibre(p: Punto, tipo: TipoNodo, nodos: readonly NodoDER[]): Punto {
  let actual = aGrilla(p);
  for (let i = 0; i < 40 && choca(actual, tipo, nodos); i++) {
    actual = { x: actual.x + 30, y: actual.y + 30 };
  }
  return actual;
}
