import type { Cardinalidad, Diagrama, AristaNueva, Participacion, TipoClave, TipoNodo } from "@der/shared";
import type { Edge, Node } from "@xyflow/react";
import { SEPARACION_PARALELAS, type Punto } from "./geometria";

/*
 * Tipos del diagrama tal como los maneja React Flow, y su conversión al
 * documento compartido (`Diagrama`), que es lo que se guarda y lo que lee la IA.
 */

export type DatosEntidad = { nombre: string; debil: boolean };
export type DatosRelacion = { nombre: string; identificadora: boolean };
export type DatosAtributo = { nombre: string; clave: TipoClave; multivaluado: boolean; derivado: boolean; compuesto: boolean };

export type NodoEntidadRF = Node<DatosEntidad, "entidad">;
export type NodoRelacionRF = Node<DatosRelacion, "relacion">;
export type NodoAtributoRF = Node<DatosAtributo, "atributo">;
export type NodoDER = NodoEntidadRF | NodoRelacionRF | NodoAtributoRF;

export type DatosParticipacion = { tipo: "participacion"; participacion: Participacion; cardinalidad: Cardinalidad; rol?: string };
export type DatosPertenencia = { tipo: "pertenencia" };
/** Datos que se calculan solo para dibujar y no se guardan. */
export type DatosPresentacion = { letra?: string; desplazamiento?: number };
export type DatosArista = (DatosParticipacion | DatosPertenencia) & DatosPresentacion;
export type AristaDER = Edge<DatosArista, "chen">;

/** Cada ítem de la paleta. */
export type Variante =
  | "entidad"
  | "entidad-debil"
  | "relacion"
  | "relacion-identificadora"
  | "atributo"
  | "atributo-clave"
  | "atributo-parcial"
  | "atributo-multivaluado"
  | "atributo-derivado"
  | "atributo-compuesto";

interface DefinicionVariante {
  tipo: TipoNodo;
  etiqueta: string;
  nombreBase: string;
  datos: Omit<DatosEntidad, "nombre"> | Omit<DatosRelacion, "nombre"> | Omit<DatosAtributo, "nombre">;
}

const atributo = (parcial: Partial<DatosAtributo>): Omit<DatosAtributo, "nombre"> => ({
  clave: "ninguna",
  multivaluado: false,
  derivado: false,
  compuesto: false,
  ...parcial,
});

export const VARIANTES: Record<Variante, DefinicionVariante> = {
  entidad: { tipo: "entidad", etiqueta: "Entidad fuerte", nombreBase: "Entidad", datos: { debil: false } },
  "entidad-debil": { tipo: "entidad", etiqueta: "Entidad débil", nombreBase: "Entidad", datos: { debil: true } },
  relacion: { tipo: "relacion", etiqueta: "Relación", nombreBase: "Relación", datos: { identificadora: false } },
  "relacion-identificadora": { tipo: "relacion", etiqueta: "Relación identificadora", nombreBase: "Relación", datos: { identificadora: true } },
  atributo: { tipo: "atributo", etiqueta: "Atributo simple", nombreBase: "atributo", datos: atributo({}) },
  "atributo-clave": { tipo: "atributo", etiqueta: "Atributo clave", nombreBase: "id", datos: atributo({ clave: "clave" }) },
  "atributo-parcial": { tipo: "atributo", etiqueta: "Clave parcial", nombreBase: "clave parcial", datos: atributo({ clave: "parcial" }) },
  "atributo-multivaluado": { tipo: "atributo", etiqueta: "Atributo multivaluado", nombreBase: "atributo", datos: atributo({ multivaluado: true }) },
  "atributo-derivado": { tipo: "atributo", etiqueta: "Atributo derivado", nombreBase: "atributo", datos: atributo({ derivado: true }) },
  "atributo-compuesto": { tipo: "atributo", etiqueta: "Atributo compuesto", nombreBase: "atributo", datos: atributo({ compuesto: true }) },
};

export const ORDEN_VARIANTES = Object.keys(VARIANTES) as Variante[];

/** Identificador corto y único dentro del diagrama. */
export function nuevoId(prefijo: string, ocupados: Iterable<string>): string {
  const usados = new Set(ocupados);
  let id: string;
  do {
    id = `${prefijo}-${Math.random().toString(36).slice(2, 8)}`;
  } while (usados.has(id));
  return id;
}

/** "Entidad", y si ya existe, "Entidad 2", "Entidad 3"… */
export function nombreLibre(base: string, nodos: readonly NodoDER[]): string {
  const usados = new Set(nodos.map((n) => n.data.nombre.toLowerCase()));
  if (!usados.has(base.toLowerCase())) return base;
  let i = 2;
  while (usados.has(`${base} ${i}`.toLowerCase())) i++;
  return `${base} ${i}`;
}

export function crearNodo(variante: Variante, id: string, nombre: string, posicion: Punto): NodoDER {
  const def = VARIANTES[variante];
  // Con un tamaño inicial React Flow lo muestra de inmediato, sin esperar a
  // medirlo; así el campo del nombre puede recibir el foco al crearlo.
  const { ancho, alto } = TAMANO_ESTIMADO[def.tipo];
  return { id, type: def.tipo, position: posicion, initialWidth: ancho, initialHeight: alto, data: { nombre, ...def.datos } } as NodoDER;
}

export function aristaDesde(nueva: AristaNueva, id: string): AristaDER {
  if (nueva.tipo === "participacion") {
    const datos: DatosParticipacion = { tipo: "participacion", participacion: nueva.participacion, cardinalidad: nueva.cardinalidad };
    if (nueva.rol) datos.rol = nueva.rol;
    return { id, type: "chen", source: nueva.relacion, target: nueva.entidad, data: datos };
  }
  return { id, type: "chen", source: nueva.duenio, target: nueva.atributo, data: { tipo: "pertenencia" } };
}

const redondear = (v: number) => Math.round(v * 10) / 10;

/** Estado de React Flow → documento compartido. Descarta la selección y lo que es solo presentación. */
export function aDocumento(nodos: readonly NodoDER[], aristas: readonly AristaDER[]): Diagrama {
  return {
    version: 1,
    nodos: nodos.map((n) => {
      const base = { id: n.id, nombre: n.data.nombre, x: redondear(n.position.x), y: redondear(n.position.y) };
      switch (n.type) {
        case "entidad":
          return { ...base, tipo: "entidad" as const, debil: n.data.debil };
        case "relacion":
          return { ...base, tipo: "relacion" as const, identificadora: n.data.identificadora };
        default:
          return {
            ...base,
            tipo: "atributo" as const,
            clave: n.data.clave,
            multivaluado: n.data.multivaluado,
            derivado: n.data.derivado,
            compuesto: n.data.compuesto,
          };
      }
    }),
    aristas: aristas.map((a) => {
      const d = a.data!;
      if (d.tipo === "participacion") {
        return {
          id: a.id,
          tipo: "participacion" as const,
          relacion: a.source,
          entidad: a.target,
          participacion: d.participacion,
          cardinalidad: d.cardinalidad,
          ...(d.rol ? { rol: d.rol } : {}),
        };
      }
      return { id: a.id, tipo: "pertenencia" as const, duenio: a.source, atributo: a.target };
    }),
  };
}

/** Documento compartido → estado de React Flow. */
export function desdeDocumento(d: Diagrama): { nodos: NodoDER[]; aristas: AristaDER[] } {
  const nodos = d.nodos.map((n): NodoDER => {
    const position = { x: n.x, y: n.y };
    switch (n.tipo) {
      case "entidad":
        return { id: n.id, type: "entidad", position, data: { nombre: n.nombre, debil: n.debil } };
      case "relacion":
        return { id: n.id, type: "relacion", position, data: { nombre: n.nombre, identificadora: n.identificadora } };
      default:
        return {
          id: n.id,
          type: "atributo",
          position,
          data: { nombre: n.nombre, clave: n.clave, multivaluado: n.multivaluado, derivado: n.derivado, compuesto: n.compuesto },
        };
    }
  });
  const aristas = d.aristas.map((a) => aristaDesde(a, a.id));
  return { nodos, aristas };
}

const LETRAS_MUCHOS = ["M", "N", "P", "Q", "R", "S"];

/**
 * Agrega a cada arista lo que necesita para dibujarse:
 * - la letra de cardinalidad: 1, o N si la relación tiene un solo lado
 *   "muchos"; si tiene varios, M, N, P… en el orden en que se conectaron
 *   (así una M:N se lee como en la notación clásica);
 * - el desplazamiento en paralelo de las dos líneas de una relación recursiva.
 */
export function decorarAristas(aristas: readonly AristaDER[]): AristaDER[] {
  const muchosPorRelacion = new Map<string, string[]>();
  const porPareja = new Map<string, string[]>();
  for (const a of aristas) {
    if (a.data?.tipo !== "participacion") continue;
    if (a.data.cardinalidad === "N") muchosPorRelacion.set(a.source, [...(muchosPorRelacion.get(a.source) ?? []), a.id]);
    const clave = `${a.source}|${a.target}`;
    porPareja.set(clave, [...(porPareja.get(clave) ?? []), a.id]);
  }
  return aristas.map((a) => {
    if (a.data?.tipo !== "participacion") return a;
    let letra = "1";
    if (a.data.cardinalidad === "N") {
      const muchos = muchosPorRelacion.get(a.source) ?? [];
      letra = muchos.length === 1 ? "N" : LETRAS_MUCHOS[muchos.indexOf(a.id)] ?? "N";
    }
    const pareja = porPareja.get(`${a.source}|${a.target}`) ?? [];
    const desplazamiento = pareja.length > 1 ? (pareja.indexOf(a.id) === 0 ? -1 : 1) * SEPARACION_PARALELAS : 0;
    if (a.data.letra === letra && (a.data.desplazamiento ?? 0) === desplazamiento) return a;
    return { ...a, data: { ...a.data, letra, desplazamiento } };
  });
}

/** Tamaño aproximado de cada forma antes de que React Flow la mida. */
export const TAMANO_ESTIMADO: Record<TipoNodo, { ancho: number; alto: number }> = {
  entidad: { ancho: 130, alto: 48 },
  relacion: { ancho: 130, alto: 68 },
  atributo: { ancho: 100, alto: 40 },
};
