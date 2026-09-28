import type { AristaDER, NodoDER } from "./modelo";

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * HU-07. Decide si una eliminación merece confirmación y, si la merece,
 * explica qué se pierde. Recibe lo que React Flow va a borrar: los nodos y
 * todas las conexiones afectadas, incluidas las de esos nodos.
 *
 * Se confirma cuando se pierde más de lo que se ve seleccionado: varios
 * elementos, o una entidad o relación con conexiones. Un atributo o una
 * conexión sueltos se borran de inmediato, porque deshacer los recupera.
 */
export function confirmacionEliminar(nodos: readonly NodoDER[], aristas: readonly AristaDER[]): string | null {
  if (nodos.length === 0) {
    return aristas.length >= 2 ? `Se eliminarán ${plural(aristas.length, "conexión", "conexiones")}.` : null;
  }
  const unico = nodos.length === 1 ? nodos[0] : undefined;
  if (unico && (unico.type === "atributo" ? aristas.length <= 1 : aristas.length === 0)) return null;

  const borrados = new Set(nodos.map((n) => n.id));
  const sueltos = aristas.filter((a) => a.data?.tipo === "pertenencia" && !borrados.has(a.target)).length;
  const que = unico ? `«${unico.data.nombre}»` : plural(nodos.length, "elemento", "elementos");
  let mensaje = `Se eliminará${unico ? "" : "n"} ${que}`;
  mensaje += aristas.length ? ` junto con ${plural(aristas.length, "conexión", "conexiones")}.` : ".";
  if (sueltos) mensaje += ` ${plural(sueltos, "atributo quedará suelto", "atributos quedarán sueltos")}.`;
  return mensaje;
}
