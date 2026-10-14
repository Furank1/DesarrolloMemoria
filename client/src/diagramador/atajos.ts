import type { Variante } from "./modelo";

/*
 * Atajos de teclado del diagramador. Esta tabla es la única fuente: la usan
 * el manejador de teclas (useAtajos), la paleta y las listas de ayuda (la
 * guía del diagramador y el inicio del estudiante), así no pueden quedar
 * desalineadas. Solo tiene datos: el inicio la importa sin cargar el diagramador.
 */

export interface Atajo {
  tecla: string;
  accion: string;
}

interface AtajoFigura extends Atajo {
  variante: Variante;
}

/** Atajos que crean una figura. Mayús + E o R crea la variante débil o identificadora. */
export const ATAJOS_FIGURAS: readonly AtajoFigura[] = [
  { tecla: "E", accion: "Entidad", variante: "entidad" },
  { tecla: "Mayús+E", accion: "Entidad débil", variante: "entidad-debil" },
  { tecla: "R", accion: "Relación", variante: "relacion" },
  { tecla: "Mayús+R", accion: "Relación identificadora", variante: "relacion-identificadora" },
  { tecla: "A", accion: "Atributo", variante: "atributo" },
  { tecla: "K", accion: "Atributo clave", variante: "atributo-clave" },
];

/** Los de una sola tecla, para las listas de ayuda. */
export const ATAJOS_FIGURAS_SIMPLES: readonly Atajo[] = ATAJOS_FIGURAS.filter((a) => !a.tecla.includes("+"));

/** Atajos de edición. */
export const ATAJOS_EDICION: readonly Atajo[] = [
  { tecla: "Enter", accion: "Renombrar" },
  { tecla: "Supr", accion: "Eliminar" },
  { tecla: "Ctrl+Z", accion: "Deshacer" },
  { tecla: "Ctrl+Y", accion: "Rehacer" },
  { tecla: "Ctrl+S", accion: "Guardar" },
  { tecla: "Esc", accion: "Cancelar" },
];

/** Atajo de una figura, para mostrarlo junto a ella en la paleta. */
export const atajoDe = (variante: Variante): string | undefined => ATAJOS_FIGURAS.find((a) => a.variante === variante)?.tecla;

/** Figura que crea una tecla. Con Mayús, la variante si la hay; si no, la de la tecla sola. */
export function varianteDeTecla(tecla: string, mayus: boolean): Variante | undefined {
  const t = tecla.toUpperCase();
  const buscar = (nombre: string) => ATAJOS_FIGURAS.find((a) => a.tecla === nombre)?.variante;
  return (mayus ? buscar(`Mayús+${t}`) : undefined) ?? buscar(t);
}
