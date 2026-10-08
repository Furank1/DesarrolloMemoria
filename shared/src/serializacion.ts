import { participacionesDe, subatributosDe, type AristaParticipacion, type ContenidoDiagrama, type Nodo, type NodoAtributo } from "./diagrama.js";
import { normalizarNombre } from "./validacion.js";

/*
 * Descripción textual de un diagrama (HU-19). Es lo que lee el modelo de
 * lenguaje: el documento JSON trae posiciones, tamaños y anclas que no aportan
 * al significado y gastan tokens. La misma descripción sin identificadores
 * sirve de "huella semántica" para saber si el diagrama cambió de verdad.
 */

export interface DescripcionDiagrama {
  texto: string;
  /** Id corto ("E1", "P2"...) → id real del elemento. Vacío si se describió sin identificadores. */
  aReal: Record<string, string>;
  /** Id real → id corto. */
  aCorto: Record<string, string>;
}

/**
 * Nombre tal como se escribe en la descripción. Se quitan los signos < y >
 * para que un nombre no pueda cerrar ni abrir las etiquetas que delimitan cada
 * parte de la solicitud al modelo.
 */
function nombre(n: Nodo): string {
  const limpio = n.nombre.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return limpio ? `«${limpio}»` : "(sin nombre)";
}

const porNombre = (a: Nodo, b: Nodo) => normalizarNombre(a.nombre).localeCompare(normalizarNombre(b.nombre)) || a.id.localeCompare(b.id);

function rasgosAtributo(a: NodoAtributo): string {
  const rasgos = [
    a.clave === "clave" ? "clave" : a.clave === "parcial" ? "clave parcial" : null,
    a.multivaluado ? "multivaluado" : null,
    a.derivado ? "derivado" : null,
  ].filter(Boolean);
  return rasgos.length ? ` (${rasgos.join(", ")})` : "";
}

export function describirDiagrama(d: ContenidoDiagrama, { conIds = false }: { conIds?: boolean } = {}): DescripcionDiagrama {
  const aReal: Record<string, string> = {};
  const aCorto: Record<string, string> = {};
  const contadores: Record<string, number> = { E: 0, R: 0, A: 0, P: 0 };

  const entidades = d.nodos.filter((n) => n.tipo === "entidad").sort(porNombre);
  const relaciones = d.nodos.filter((n) => n.tipo === "relacion").sort(porNombre);
  const atributos = d.nodos.filter((n): n is NodoAtributo => n.tipo === "atributo").sort(porNombre);

  // Los ids se asignan en un orden estable (por nombre), así la descripción no depende del orden del documento.
  function asignar(prefijo: string, idReal: string): void {
    if (!conIds || aCorto[idReal]) return;
    const corto = `${prefijo}${++contadores[prefijo]!}`;
    aReal[corto] = idReal;
    aCorto[idReal] = corto;
  }
  entidades.forEach((n) => asignar("E", n.id));
  relaciones.forEach((n) => asignar("R", n.id));
  atributos.forEach((n) => asignar("A", n.id));
  for (const r of relaciones) {
    for (const p of [...participacionesDe(d, r.id)].sort((a, b) => a.id.localeCompare(b.id))) asignar("P", p.id);
  }

  const id = (idReal: string) => (conIds && aCorto[idReal] ? `[${aCorto[idReal]}] ` : "");
  const nodo = new Map(d.nodos.map((n) => [n.id, n]));
  const conDuenio = new Set(d.aristas.filter((a) => a.tipo === "pertenencia").map((a) => (a.tipo === "pertenencia" ? a.atributo : "")));

  /** Atributos directos de un elemento; los compuestos llevan sus componentes entre paréntesis. */
  function listaAtributos(duenioId: string, visitados = new Set<string>()): string {
    const propios = d.aristas
      .filter((a) => a.tipo === "pertenencia" && a.duenio === duenioId)
      .map((a) => (a.tipo === "pertenencia" ? nodo.get(a.atributo) : undefined))
      .filter((n): n is NodoAtributo => n?.tipo === "atributo")
      .sort(porNombre);
    return propios
      .map((a) => {
        if (visitados.has(a.id)) return `${id(a.id)}${nombre(a)}`;
        const componentes = subatributosDe(d, a.id);
        const detalle = componentes.length ? ` [compuesto por: ${listaAtributos(a.id, new Set([...visitados, a.id]))}]` : a.compuesto ? " (compuesto, sin componentes)" : "";
        return `${id(a.id)}${nombre(a)}${rasgosAtributo(a)}${detalle}`;
      })
      .join("; ");
  }

  const lineas: string[] = [];
  lineas.push("Entidades:");
  if (!entidades.length) lineas.push("- (ninguna)");
  for (const e of entidades) {
    const tipo = e.tipo === "entidad" && e.debil ? "entidad débil" : "entidad fuerte";
    const atr = listaAtributos(e.id);
    lineas.push(`- ${id(e.id)}${nombre(e)}, ${tipo}. Atributos: ${atr || "ninguno"}.`);
  }

  lineas.push("Relaciones:");
  if (!relaciones.length) lineas.push("- (ninguna)");
  for (const r of relaciones) {
    const tipo = r.tipo === "relacion" && r.identificadora ? "relación identificadora" : "relación";
    const partes = [...participacionesDe(d, r.id)].sort((a, b) => a.id.localeCompare(b.id));
    const participantes = partes
      .map((p: AristaParticipacion) => {
        const entidad = nodo.get(p.entidad);
        const rol = p.rol?.trim() ? `, rol «${p.rol.replace(/[<>]/g, "").trim()}»` : "";
        const quien = entidad ? `${nombre(entidad)}${conIds && aCorto[entidad.id] ? ` [${aCorto[entidad.id]}]` : ""}` : "(entidad desconocida)";
        return `${id(p.id)}${quien} con cardinalidad ${p.cardinalidad} y participación ${p.participacion}${rol}`;
      })
      .join("; ");
    const atr = listaAtributos(r.id);
    lineas.push(`- ${id(r.id)}${nombre(r)}, ${tipo}. Une: ${participantes || "ninguna entidad"}. Atributos: ${atr || "ninguno"}.`);
  }

  const sueltos = atributos.filter((a) => !conDuenio.has(a.id));
  if (sueltos.length) {
    lineas.push("Atributos sin conectar:");
    for (const a of sueltos) lineas.push(`- ${id(a.id)}${nombre(a)}${rasgosAtributo(a)}`);
  }

  return { texto: lineas.join("\n"), aReal, aCorto };
}

/** Lo que el diagrama dice, sin posiciones ni identificadores: cambia solo si cambia el significado. */
export const huellaSemantica = (d: ContenidoDiagrama) => describirDiagrama(d).texto;

/** Cantidad de elementos que cuentan para el tope de la retroalimentación. */
export const tamanoDiagrama = (d: ContenidoDiagrama) => d.nodos.length;
