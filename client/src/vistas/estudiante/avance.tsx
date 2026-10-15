import { ETIQUETA_DIFICULTAD, siguienteDesbloqueo, type RutaEstudiante } from "@der/shared";
import { m } from "motion/react";
import { transicion } from "../../movimiento";
import { plural } from "../../utilidades/texto";

/*
 * HU-16. Piezas del avance por la ruta que comparten la lista de grupos, la
 * ruta de un grupo y el inicio del estudiante.
 */

/** Qué le queda al estudiante en la ruta, en una línea. */
export function textoSiguiente(ruta: RutaEstudiante): string {
  if (!ruta.total) return "El docente aún no asigna ejercicios a este grupo.";
  const siguiente = siguienteDesbloqueo(ruta.niveles);
  if (siguiente) {
    return `Te ${siguiente.faltan === 1 ? "falta" : "faltan"} ${plural(siguiente.faltan, "ejercicio", "ejercicios")} para desbloquear ${ETIQUETA_DIFICULTAD[siguiente.nivel]}.`;
  }
  return ruta.completados === ruta.total ? "Completaste toda la ruta." : "Tienes todos los niveles desbloqueados.";
}

/** Barra de ejercicios terminados sobre el total. */
export function BarraAvance({ completados, total, className = "" }: { completados: number; total: number; className?: string }) {
  const porcentaje = total ? Math.round((completados / total) * 100) : 0;
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div
        role="progressbar"
        aria-label="Ejercicios terminados"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completados}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-superficie-2"
      >
        <m.div className="h-full rounded-full bg-ok" initial={{ width: 0 }} animate={{ width: `${porcentaje}%` }} transition={transicion("lenta", 0.1)} />
      </div>
      <span className="shrink-0 text-[13px] tabular-nums text-tinta-2">
        {completados} de {total} terminados
      </span>
    </div>
  );
}
