import { DiagramaCoherente, type Arista, type ContenidoDiagrama, type Nodo } from "@der/shared";

/*
 * Descripción compacta de un diagrama de Chen, para escribir a mano los
 * diagramas de los datos de volumen y de los casos del benchmark sin dibujar
 * posiciones ni ids. La importación de imágenes (HU-23) también la usa para
 * dibujar lo que reconoce el modelo. Prefijos de los atributos: * clave, ~ clave parcial,
 * + multivaluado, / derivado. Un objeto con `sub` es un atributo compuesto.
 */

export type AtributoCompacto = string | { nombre: string; sub: string[] };

export interface EntidadCompacta {
  nombre: string;
  atributos: AtributoCompacto[];
  debil?: boolean;
}

export interface RelacionCompacta {
  nombre: string;
  /** [entidad, cardinalidad, participación total, rol] */
  entre: [string, "1" | "N", boolean?, string?][];
  atributos?: AtributoCompacto[];
  identificadora?: boolean;
}

export interface DiagramaCompacto {
  entidades?: EntidadCompacta[];
  relaciones?: RelacionCompacta[];
}

export const slug = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

/** Convierte la descripción en un diagrama de Chen, con las figuras repartidas en una grilla. */
export function construirDiagrama(e: DiagramaCompacto): ContenidoDiagrama {
  const nodos: Nodo[] = [];
  const aristas: Arista[] = [];
  const pos = new Map<string, { x: number; y: number }>();
  const entidades = e.entidades ?? [];
  const columnas = Math.min(entidades.length, 3);
  entidades.forEach((ent, i) => {
    const id = `e-${slug(ent.nombre)}`;
    const p = { x: 200 + (i % columnas) * 460, y: 200 + Math.floor(i / columnas) * 420 };
    pos.set(ent.nombre, p);
    nodos.push({ id, tipo: "entidad", nombre: ent.nombre, ...p, debil: !!ent.debil });
  });

  function atributos(duenioId: string, centro: { x: number; y: number }, lista: AtributoCompacto[], arriba: boolean) {
    lista.forEach((a, i) => {
      const angulo = (arriba ? Math.PI : 0) + ((i + 1) / (lista.length + 1)) * Math.PI;
      const x = Math.round(centro.x + Math.cos(angulo) * 150);
      const y = Math.round(centro.y - Math.abs(Math.sin(angulo)) * (arriba ? 120 : -110));
      const texto = typeof a === "string" ? a : a.nombre;
      const nombre = texto.replace(/^[*~+/]/, "");
      const id = `a-${duenioId.slice(2)}-${slug(nombre)}`;
      nodos.push({
        id,
        tipo: "atributo",
        nombre,
        x,
        y,
        clave: texto.startsWith("*") ? "clave" : texto.startsWith("~") ? "parcial" : "ninguna",
        multivaluado: texto.startsWith("+"),
        derivado: texto.startsWith("/"),
        compuesto: typeof a !== "string",
      });
      aristas.push({ id: `p-${id}`, tipo: "pertenencia", duenio: duenioId, atributo: id });
      if (typeof a !== "string") atributos(id, { x, y }, a.sub, arriba);
    });
  }
  entidades.forEach((ent) => atributos(`e-${slug(ent.nombre)}`, pos.get(ent.nombre)!, ent.atributos, true));

  (e.relaciones ?? []).forEach((r, i) => {
    const id = `r-${slug(r.nombre)}`;
    const extremos = r.entre.map(([nombre]) => {
      const p = pos.get(nombre);
      if (!p) throw new Error(`La relación «${r.nombre}» une la entidad «${nombre}», que no existe.`);
      return p;
    });
    const recursiva = new Set(r.entre.map(([n]) => n)).size === 1;
    // Una relación sin entidades (posible en un diagrama importado) va debajo de la grilla.
    const p = !extremos.length
      ? { x: 200 + (i % 3) * 460, y: 200 + Math.ceil(entidades.length / Math.max(columnas, 1)) * 420 }
      : recursiva
      ? { x: extremos[0]!.x + 230, y: extremos[0]!.y + 150 }
      : { x: Math.round(extremos.reduce((s, q) => s + q.x, 0) / extremos.length), y: Math.round(extremos.reduce((s, q) => s + q.y, 0) / extremos.length) + (i % 2 ? 60 : 0) };
    nodos.push({ id, tipo: "relacion", nombre: r.nombre, ...p, identificadora: !!r.identificadora });
    r.entre.forEach(([entidad, cardinalidad, total, rol], j) =>
      aristas.push({
        id: `q-${slug(r.nombre)}-${j}`,
        tipo: "participacion",
        relacion: id,
        entidad: `e-${slug(entidad)}`,
        participacion: total ? "total" : "parcial",
        cardinalidad,
        ...(rol ? { rol } : {}),
      }),
    );
    if (r.atributos) atributos(id, p, r.atributos, false);
  });
  return DiagramaCoherente.parse({ version: 1, nodos, aristas });
}
