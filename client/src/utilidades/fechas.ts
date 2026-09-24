/**
 * Convierte una fecha de SQLite ("AAAA-MM-DD HH:MM:SS", en UTC) a DD-MM-AAAA
 * en la zona horaria del navegador.
 */
export function formatearFecha(texto: string): string {
  const fecha = new Date(`${texto.replace(" ", "T")}Z`);
  if (Number.isNaN(fecha.getTime())) return texto;
  return fecha.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });
}
