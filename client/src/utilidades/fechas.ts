/**
 * Convierte una fecha de SQLite ("AAAA-MM-DD HH:MM:SS", en UTC) a DD-MM-AAAA
 * en la zona horaria del navegador.
 */
export function formatearFecha(texto: string): string {
  const fecha = new Date(`${texto.replace(" ", "T")}Z`);
  if (Number.isNaN(fecha.getTime())) return texto;
  return fecha.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "hace un momento", "hace 5 min", "hace 2 h"; desde ayer, la fecha. */
export function fechaRelativa(texto: string, ahora = Date.now()): string {
  const fecha = new Date(`${texto.replace(" ", "T")}Z`);
  if (Number.isNaN(fecha.getTime())) return texto;
  const segundos = Math.round((ahora - fecha.getTime()) / 1000);
  if (segundos < 60) return "hace un momento";
  if (segundos < 3600) return `hace ${Math.floor(segundos / 60)} min`;
  if (segundos < 6 * 3600) return `hace ${Math.floor(segundos / 3600)} h`;
  const hora = fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
  return `${formatearFecha(texto)}, ${hora}`;
}

/** "Hoy", "Ayer", "12 oct." o, si es de otro año, "12 oct. 2025": la fecha de una fila, sin hora. */
export function fechaCorta(texto: string, ahora = new Date()): string {
  const fecha = new Date(`${texto.replace(" ", "T")}Z`);
  if (Number.isNaN(fecha.getTime())) return texto;
  const dia = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime();
  const dias = Math.round((dia(ahora) - dia(fecha)) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return fecha.toLocaleDateString("es-CL", { day: "numeric", month: "short", ...(fecha.getFullYear() === ahora.getFullYear() ? {} : { year: "numeric" }) });
}
