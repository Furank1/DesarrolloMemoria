import { z } from "zod";

/*
 * Modelo del diagrama entidad-relación en notación de Chen (HU-06). Es el
 * documento que se guarda en diagrama.contenido_json (HU-09) y el que se
 * entrega a los modelos de lenguaje (HU-19), así que describe el significado
 * del diagrama y no su dibujo: las posiciones (x, y) son el centro de cada
 * elemento y las aristas se guardan normalizadas, sin importar hacia dónde se
 * arrastró la conexión.
 */

const Id = z.string().min(1);
const Nombre = z.string().max(80);
/** Tamaño elegido a mano; si falta, la figura se ajusta a su nombre. */
const Medida = z.number().positive().max(2000).optional();

/**
 * Punto del borde donde se ancla una conexión, relativo a la caja de la
 * figura (0 a 1 en cada eje): se mantiene al mover la figura o cambiar su
 * tamaño. Una conexión sin ancla en un extremo es flotante: sale del borde en
 * la dirección del otro extremo.
 */
export const Ancla = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
export type Ancla = z.infer<typeof Ancla>;

export const NodoEntidad = z.object({
  id: Id,
  tipo: z.literal("entidad"),
  nombre: Nombre,
  x: z.number(),
  y: z.number(),
  /** Entidad débil: rectángulo doble. */
  debil: z.boolean().default(false),
  ancho: Medida,
  alto: Medida,
});
export type NodoEntidad = z.infer<typeof NodoEntidad>;

export const NodoRelacion = z.object({
  id: Id,
  tipo: z.literal("relacion"),
  nombre: Nombre,
  x: z.number(),
  y: z.number(),
  /** Relación identificadora de una entidad débil: rombo doble. */
  identificadora: z.boolean().default(false),
  ancho: Medida,
  alto: Medida,
});
export type NodoRelacion = z.infer<typeof NodoRelacion>;

/** Ninguna, clave (subrayado) o clave parcial de una entidad débil (subrayado discontinuo). */
export const TipoClave = z.enum(["ninguna", "clave", "parcial"]);
export type TipoClave = z.infer<typeof TipoClave>;

export const NodoAtributo = z.object({
  id: Id,
  tipo: z.literal("atributo"),
  nombre: Nombre,
  x: z.number(),
  y: z.number(),
  clave: TipoClave.default("ninguna"),
  /** Óvalo doble. */
  multivaluado: z.boolean().default(false),
  /** Óvalo con borde discontinuo. */
  derivado: z.boolean().default(false),
  /** Solo un atributo compuesto puede tener subatributos. */
  compuesto: z.boolean().default(false),
  ancho: Medida,
  alto: Medida,
});
export type NodoAtributo = z.infer<typeof NodoAtributo>;

export const Nodo = z.discriminatedUnion("tipo", [NodoEntidad, NodoRelacion, NodoAtributo]);
export type Nodo = z.infer<typeof Nodo>;
export type TipoNodo = Nodo["tipo"];

/** Nombre de cada tipo de elemento, para mostrarlo. */
export const ETIQUETA_TIPO_NODO: Record<TipoNodo, string> = { entidad: "Entidad", relacion: "Relación", atributo: "Atributo" };

/** Participación total: línea doble. Parcial: línea simple. */
export const Participacion = z.enum(["parcial", "total"]);
export type Participacion = z.infer<typeof Participacion>;

/** Razón de cardinalidad del lado de la entidad: 1, o muchos (N, M…). */
export const Cardinalidad = z.enum(["1", "N"]);
export type Cardinalidad = z.infer<typeof Cardinalidad>;

/** Conexión entre una relación y una de las entidades que asocia. */
export const AristaParticipacion = z.object({
  id: Id,
  tipo: z.literal("participacion"),
  relacion: Id,
  entidad: Id,
  participacion: Participacion.default("parcial"),
  cardinalidad: Cardinalidad.default("N"),
  /** Rol de la entidad; distingue las dos participaciones de una relación recursiva. */
  rol: z.string().max(40).optional(),
  anclaRelacion: Ancla.optional(),
  anclaEntidad: Ancla.optional(),
});
export type AristaParticipacion = z.infer<typeof AristaParticipacion>;

/** Conexión entre un atributo y su dueño: una entidad, una relación o un atributo compuesto. */
export const AristaPertenencia = z.object({
  id: Id,
  tipo: z.literal("pertenencia"),
  duenio: Id,
  atributo: Id,
  anclaDuenio: Ancla.optional(),
  anclaAtributo: Ancla.optional(),
});
export type AristaPertenencia = z.infer<typeof AristaPertenencia>;

export const Arista = z.discriminatedUnion("tipo", [AristaParticipacion, AristaPertenencia]);
export type Arista = z.infer<typeof Arista>;

export const Diagrama = z.object({
  version: z.literal(1).default(1),
  nodos: z.array(Nodo).default([]),
  aristas: z.array(Arista).default([]),
});
export type Diagrama = z.infer<typeof Diagrama>;

/**
 * Problemas de integridad del documento: lo que el diagramador nunca produce,
 * pero que un documento manipulado o corrupto podría traer. No confundir con
 * la validación de notación (HU-08), que acepta estados intermedios.
 */
export function problemasDeCoherencia(d: ContenidoDiagrama): string[] {
  const problemas: string[] = [];
  const nodos = new Map<string, Nodo>();
  for (const n of d.nodos) {
    if (nodos.has(n.id)) problemas.push(`El identificador «${n.id}» está repetido.`);
    nodos.set(n.id, n);
  }
  const aristas = new Set<string>();
  const duenios = new Set<string>();
  const participaciones = new Map<string, number>();
  for (const a of d.aristas) {
    if (aristas.has(a.id) || nodos.has(a.id)) problemas.push(`El identificador «${a.id}» está repetido.`);
    aristas.add(a.id);
    if (a.tipo === "participacion") {
      if (nodos.get(a.relacion)?.tipo !== "relacion" || nodos.get(a.entidad)?.tipo !== "entidad") {
        problemas.push(`La conexión «${a.id}» no une una relación con una entidad.`);
      }
      const clave = `${a.relacion}|${a.entidad}`;
      participaciones.set(clave, (participaciones.get(clave) ?? 0) + 1);
      if (participaciones.get(clave) === 3) problemas.push(`Una entidad participa más de dos veces en la relación «${a.relacion}».`);
    } else {
      const duenio = nodos.get(a.duenio);
      const atributo = nodos.get(a.atributo);
      if (!duenio || atributo?.tipo !== "atributo" || (duenio.tipo === "atributo" && !duenio.compuesto)) {
        problemas.push(`La conexión «${a.id}» no une un atributo con un dueño válido.`);
      }
      if (duenios.has(a.atributo)) problemas.push(`El atributo «${a.atributo}» tiene más de un dueño.`);
      duenios.add(a.atributo);
    }
  }
  return problemas;
}

/** Documento que además es íntegro. Es lo que acepta el servidor al guardar. */
export const DiagramaCoherente = Diagrama.superRefine((d, ctx) => {
  for (const mensaje of problemasDeCoherencia(d)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: mensaje });
});

/** Lo mínimo que necesitan las reglas: los elementos y sus conexiones. */
export interface ContenidoDiagrama {
  nodos: readonly Nodo[];
  aristas: readonly Arista[];
}

/** Arista propuesta, todavía sin identificador. */
export type AristaNueva = Omit<AristaParticipacion, "id"> | Omit<AristaPertenencia, "id">;

export type ResultadoConexion = { ok: true; arista: AristaNueva } | { ok: false; motivo: string };

/** Dueño de un atributo (entidad, relación o atributo compuesto), si lo tiene. */
export function duenioDe(d: ContenidoDiagrama, atributoId: string): Nodo | undefined {
  const arista = d.aristas.find((a) => a.tipo === "pertenencia" && a.atributo === atributoId);
  return arista?.tipo === "pertenencia" ? d.nodos.find((n) => n.id === arista.duenio) : undefined;
}

/** Subatributos directos de un atributo compuesto. */
export function subatributosDe(d: ContenidoDiagrama, atributoId: string): Nodo[] {
  const ids = new Set(d.aristas.filter((a) => a.tipo === "pertenencia" && a.duenio === atributoId).map((a) => (a as AristaPertenencia).atributo));
  return d.nodos.filter((n) => ids.has(n.id));
}

/** Participaciones de una relación, en el orden en que se crearon. */
export function participacionesDe(d: ContenidoDiagrama, relacionId: string): AristaParticipacion[] {
  return d.aristas.filter((a): a is AristaParticipacion => a.tipo === "participacion" && a.relacion === relacionId);
}

/** true si `posibleAncestro` está en la cadena de dueños de `atributoId`. */
function esAncestro(d: ContenidoDiagrama, posibleAncestro: string, atributoId: string): boolean {
  let actual = duenioDe(d, atributoId);
  const vistos = new Set<string>();
  while (actual && actual.tipo === "atributo" && !vistos.has(actual.id)) {
    if (actual.id === posibleAncestro) return true;
    vistos.add(actual.id);
    actual = duenioDe(d, actual.id);
  }
  return false;
}

const no = (motivo: string): ResultadoConexion => ({ ok: false, motivo });

/**
 * Decide si dos elementos se pueden conectar y, si se puede, devuelve la
 * arista normalizada. Los motivos de rechazo están escritos para el
 * estudiante: explican la regla de la notación, no el error técnico.
 */
export function validarConexion(d: ContenidoDiagrama, idA: string, idB: string): ResultadoConexion {
  const a = d.nodos.find((n) => n.id === idA);
  const b = d.nodos.find((n) => n.id === idB);
  if (!a || !b) return no("Uno de los elementos ya no existe.");
  if (a.id === b.id) return no("Un elemento no se puede conectar consigo mismo.");

  if (a.tipo === "entidad" && b.tipo === "entidad") {
    return no("Dos entidades no se conectan directamente: agrega una relación entre ellas.");
  }
  if (a.tipo === "relacion" && b.tipo === "relacion") {
    return no("Dos relaciones no se conectan entre sí: conecta cada relación con las entidades que asocia.");
  }

  if ((a.tipo === "entidad" && b.tipo === "relacion") || (a.tipo === "relacion" && b.tipo === "entidad")) {
    const relacion = a.tipo === "relacion" ? a : b;
    const entidad = a.tipo === "entidad" ? a : b;
    const veces = participacionesDe(d, relacion.id).filter((p) => p.entidad === entidad.id).length;
    if (veces >= 2) {
      return no(`«${entidad.nombre}» ya participa dos veces en «${relacion.nombre}». Una relación recursiva conecta la misma entidad a lo más dos veces.`);
    }
    return { ok: true, arista: { tipo: "participacion", relacion: relacion.id, entidad: entidad.id, participacion: "parcial", cardinalidad: "N" } };
  }

  // A partir de aquí al menos uno es atributo.
  if (a.tipo !== "atributo" || b.tipo !== "atributo") {
    const atributo = a.tipo === "atributo" ? a : b;
    const otro = a.tipo === "atributo" ? b : a;
    const duenio = duenioDe(d, atributo.id);
    if (duenio) {
      return no(`«${atributo.nombre}» ya pertenece a «${duenio.nombre}». Un atributo pertenece a un solo elemento.`);
    }
    return { ok: true, arista: { tipo: "pertenencia", duenio: otro.id, atributo: atributo.id } };
  }

  // Atributo con atributo: solo como subatributo de un compuesto. Se prefiere
  // el origen del arrastre como compuesto; si no calza, se prueba al revés.
  const candidatos = ([[a, b], [b, a]] as const).filter(([padre]) => padre.tipo === "atributo" && padre.compuesto);
  const primero = candidatos[0];
  if (!primero) {
    return no("Dos atributos solo se conectan cuando uno es compuesto: marca el atributo principal como compuesto en el panel de propiedades.");
  }
  for (const [padre, hijo] of candidatos) {
    if (!duenioDe(d, hijo.id) && !esAncestro(d, hijo.id, padre.id)) {
      return { ok: true, arista: { tipo: "pertenencia", duenio: padre.id, atributo: hijo.id } };
    }
  }
  const hijo = primero[1];
  const duenio = duenioDe(d, hijo.id);
  if (duenio) {
    return no(`«${hijo.nombre}» ya pertenece a «${duenio.nombre}». Un atributo pertenece a un solo elemento.`);
  }
  return no("Esa conexión dejaría a un atributo como subatributo de sí mismo.");
}
