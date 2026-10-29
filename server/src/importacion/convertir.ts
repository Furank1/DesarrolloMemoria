import { normalizarNombre, type Diagrama } from "@der/shared";
import { z } from "zod";
import { construirDiagrama, slug, type AtributoCompacto, type DiagramaCompacto, type RelacionCompacta } from "../db/diagramaCompacto.js";
import { ErrorIA } from "../ia/errores.js";
import { extraerJson } from "../retroalimentacion/interpretar.js";

/*
 * De la respuesta del modelo a un diagrama de Chen (HU-23). El modelo puede
 * equivocarse de formato, repetir nombres o unir una relación con una entidad
 * que no transcribió: aquí se valida con tolerancia, cada elemento por
 * separado, y lo que no se puede incorporar se omite y se cuenta, en vez de
 * rechazar el diagrama completo. El resultado es un borrador que el docente
 * revisa, así que se prefiere conservar lo reconocido.
 */

/** Topes de lo que se incorpora: más que eso no es un ejercicio y el editor se volvería inmanejable. */
const TOPE = { entidades: 40, relaciones: 40, atributos: 30, subatributos: 12 };

const AtributoModelo = z.object({
  nombre: z.string(),
  clave: z.string().optional(),
  multivaluado: z.boolean().optional(),
  derivado: z.boolean().optional(),
  subatributos: z.array(z.string()).optional(),
});
type AtributoModelo = z.infer<typeof AtributoModelo>;

const EntidadModelo = z.object({
  nombre: z.string(),
  debil: z.boolean().optional(),
  atributos: z.array(z.unknown()).optional(),
});

const ParticipanteModelo = z.object({
  entidad: z.string(),
  cardinalidad: z.union([z.string(), z.number()]).optional(),
  total: z.boolean().optional(),
  rol: z.string().optional(),
});

const RelacionModelo = z.object({
  nombre: z.string(),
  identificadora: z.boolean().optional(),
  participantes: z.array(z.unknown()).optional(),
  atributos: z.array(z.unknown()).optional(),
});

/** La forma general se valida con tolerancia; cada elemento se valida aparte. */
const RespuestaModelo = z.object({
  es_der: z.boolean().optional(),
  entidades: z.array(z.unknown()).default([]),
  relaciones: z.array(z.unknown()).default([]),
});

/**
 * Nombre limpio y sin repetir dentro de `usados` (comparados por su forma
 * normalizada, como en la validación de notación). Se quitan los prefijos que
 * el formato compacto usa para marcar el tipo de atributo.
 */
function nombreUnico(nombre: string, usados: Set<string>, porDefecto: string, largo = 80): string {
  let base = nombre.replace(/\s+/g, " ").trim().replace(/^[*~+/]+\s*/, "").slice(0, largo).trim();
  if (!slug(base)) base = porDefecto;
  let candidato = base;
  for (let i = 2; usados.has(slug(candidato)); i++) candidato = `${base.slice(0, largo - 4)} ${i}`;
  usados.add(slug(candidato));
  return candidato;
}

/** Prefijo del formato compacto. Un atributo tiene una sola marca: la clave pesa más que las demás. */
function prefijo(a: AtributoModelo): string {
  if (a.clave === "clave") return "*";
  if (a.clave === "parcial") return "~";
  if (a.multivaluado) return "+";
  if (a.derivado) return "/";
  return "";
}

export interface Conversion {
  diagrama: Diagrama;
  entidades: number;
  relaciones: number;
  atributos: number;
  omitidos: number;
}

/** HU-23 y HU-24. Convierte la respuesta del modelo; si no describe un DER, lo informa sin generar nada. */
export function convertirRespuesta(texto: string): Conversion {
  const datos = RespuestaModelo.safeParse(extraerJson(texto));
  if (!datos.success) throw new ErrorIA("respuesta-invalida");
  let omitidos = 0;

  function atributos(lista: unknown[] | undefined): AtributoCompacto[] {
    const usados = new Set<string>();
    const resultado: AtributoCompacto[] = [];
    for (const crudo of lista ?? []) {
      const a = AtributoModelo.safeParse(crudo);
      if (!a.success || resultado.length >= TOPE.atributos) {
        omitidos++;
        continue;
      }
      const nombre = `${prefijo(a.data)}${nombreUnico(a.data.nombre, usados, "Atributo")}`;
      const subNombres = new Set<string>();
      const sub = (a.data.subatributos ?? []).slice(0, TOPE.subatributos).map((s) => nombreUnico(s, subNombres, "Subatributo"));
      omitidos += Math.max(0, (a.data.subatributos?.length ?? 0) - TOPE.subatributos);
      resultado.push(sub.length ? { nombre, sub } : nombre);
    }
    return resultado;
  }

  // Entidades y relaciones comparten los nombres: en un DER no pueden repetirse entre sí (HU-08).
  const usados = new Set<string>();
  const entidades: DiagramaCompacto["entidades"] = [];
  /** Nombre que escribió el modelo (normalizado) → nombre final, para unir las relaciones. */
  const porNombre = new Map<string, string>();
  for (const crudo of datos.data.entidades) {
    const e = EntidadModelo.safeParse(crudo);
    if (!e.success || entidades.length >= TOPE.entidades) {
      omitidos++;
      continue;
    }
    const nombre = nombreUnico(e.data.nombre, usados, "Entidad");
    const clave = normalizarNombre(e.data.nombre);
    if (!porNombre.has(clave)) porNombre.set(clave, nombre);
    entidades.push({ nombre, debil: !!e.data.debil, atributos: atributos(e.data.atributos) });
  }

  if (datos.data.es_der === false || !entidades.length) throw new ErrorIA("imagen-no-reconocible");

  const relaciones: RelacionCompacta[] = [];
  for (const crudo of datos.data.relaciones) {
    const r = RelacionModelo.safeParse(crudo);
    if (!r.success || relaciones.length >= TOPE.relaciones) {
      omitidos++;
      continue;
    }
    const entre: RelacionCompacta["entre"] = [];
    for (const crudoP of r.data.participantes ?? []) {
      const p = ParticipanteModelo.safeParse(crudoP);
      const entidad = p.success ? porNombre.get(normalizarNombre(p.data.entidad)) : undefined;
      // Una entidad participa a lo más dos veces en una relación (recursiva).
      if (!p.success || !entidad || entre.filter(([n]) => n === entidad).length >= 2) {
        omitidos++;
        continue;
      }
      const rol = p.data.rol?.trim().slice(0, 40);
      entre.push([entidad, String(p.data.cardinalidad ?? "N").trim() === "1" ? "1" : "N", !!p.data.total, rol || undefined]);
    }
    relaciones.push({
      nombre: nombreUnico(r.data.nombre, usados, "Relación"),
      entre,
      identificadora: !!r.data.identificadora,
      atributos: atributos(r.data.atributos),
    });
  }

  let diagrama: Diagrama;
  try {
    diagrama = construirDiagrama({ entidades, relaciones }) as Diagrama;
  } catch {
    // Solo pasa si dos nombres distintos producen el mismo identificador interno.
    throw new ErrorIA("respuesta-invalida");
  }
  return {
    diagrama,
    entidades: entidades.length,
    relaciones: relaciones.length,
    atributos: diagrama.nodos.filter((n) => n.tipo === "atributo").length,
    omitidos,
  };
}
