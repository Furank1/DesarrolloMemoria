import { duenioDe, participacionesDe, type ContenidoDiagrama, type Nodo } from "./diagrama.js";

/*
 * Validación de notación (HU-08). A diferencia de validarConexion, que impide
 * lo que nunca es válido, esto señala lo que puede ser un paso intermedio
 * legítimo mientras se construye: el diagrama se puede guardar igual. Se usa
 * en el diagramador y como requisito para pedir retroalimentación (HU-19):
 * las faltas de notación se corrigen sin gastar una consulta al modelo.
 */

export type CodigoObservacion =
  | "sin-clave"
  | "relacion-incompleta"
  | "atributo-suelto"
  | "sin-nombre"
  | "nombre-repetido"
  | "atributo-repetido";

export interface Observacion {
  codigo: CodigoObservacion;
  /** Escrito para el estudiante: dice qué falta, no el error técnico. */
  mensaje: string;
  /** Elementos involucrados, para señalarlos en el diagrama. */
  elementos: string[];
}

/** Forma de comparar nombres: sin mayúsculas, tildes ni espacios sobrantes. */
export function normalizarNombre(nombre: string): string {
  return nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
}

const TIPO: Record<Nodo["tipo"], string> = { entidad: "entidad", relacion: "relación", atributo: "atributo" };

/** Agrupa por nombre normalizado y devuelve los grupos con más de un elemento. */
function repetidos(nodos: readonly Nodo[]): Nodo[][] {
  const grupos = new Map<string, Nodo[]>();
  for (const n of nodos) {
    const clave = normalizarNombre(n.nombre);
    if (clave) grupos.set(clave, [...(grupos.get(clave) ?? []), n]);
  }
  return [...grupos.values()].filter((g) => g.length > 1);
}

export function validarDiagrama(d: ContenidoDiagrama): Observacion[] {
  const obs: Observacion[] = [];
  const entidades = d.nodos.filter((n) => n.tipo === "entidad");
  const relaciones = d.nodos.filter((n) => n.tipo === "relacion");
  const atributos = d.nodos.filter((n) => n.tipo === "atributo");
  const atributosDe = (id: string) =>
    d.aristas.flatMap((a) => (a.tipo === "pertenencia" && a.duenio === id ? d.nodos.filter((n) => n.id === a.atributo) : []));

  for (const n of d.nodos) {
    if (!normalizarNombre(n.nombre)) obs.push({ codigo: "sin-nombre", mensaje: `Hay un${n.tipo === "relacion" ? "a" : ""} ${TIPO[n.tipo]} sin nombre.`, elementos: [n.id] });
  }

  for (const e of entidades) {
    if (e.tipo !== "entidad") continue;
    const claves = atributosDe(e.id).filter((a) => a.tipo === "atributo" && (a.clave === "clave" || (e.debil && a.clave === "parcial")));
    if (claves.length === 0) {
      obs.push({
        codigo: "sin-clave",
        mensaje: e.debil ? `«${e.nombre}» no tiene clave parcial ni atributo clave.` : `«${e.nombre}» no tiene un atributo clave.`,
        elementos: [e.id],
      });
    }
  }

  for (const r of relaciones) {
    const n = participacionesDe(d, r.id).length;
    if (n < 2) {
      obs.push({
        codigo: "relacion-incompleta",
        mensaje:
          n === 0
            ? `«${r.nombre}» no conecta ninguna entidad. Una relación asocia al menos dos entidades, o dos veces la misma.`
            : `«${r.nombre}» conecta una sola entidad. Conéctala con otra, o dos veces con la misma si es recursiva.`,
        elementos: [r.id],
      });
    }
  }

  for (const a of atributos) {
    if (!duenioDe(d, a.id)) obs.push({ codigo: "atributo-suelto", mensaje: `«${a.nombre}» no pertenece a ninguna entidad ni relación.`, elementos: [a.id] });
  }

  for (const [nodos, plural] of [
    [entidades, "entidades"],
    [relaciones, "relaciones"],
  ] as const) {
    for (const grupo of repetidos(nodos)) {
      obs.push({
        codigo: "nombre-repetido",
        mensaje: `Hay ${grupo.length} ${plural} llamadas «${grupo[0]!.nombre.trim()}». Cada una debe tener un nombre distinto.`,
        elementos: grupo.map((n) => n.id),
      });
    }
  }

  for (const duenio of d.nodos) {
    for (const grupo of repetidos(atributosDe(duenio.id))) {
      obs.push({
        codigo: "atributo-repetido",
        mensaje: `«${duenio.nombre}» tiene ${grupo.length} atributos llamados «${grupo[0]!.nombre.trim()}».`,
        elementos: grupo.map((n) => n.id),
      });
    }
  }

  return obs;
}
