import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  observacionesPorAtender,
  siguienteDesbloqueo,
  type Dificultad,
  type EjercicioDisponible,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { TriangleAlert } from "lucide-react";
import { m } from "motion/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/cliente";
import type { FiguraChen } from "../../componentes/Accesos";
import { clasesBoton } from "../../componentes/Formulario";
import { transicion } from "../../movimiento";
import { plural } from "../../utilidades/texto";

/*
 * HU-16 y HU-21. Piezas del avance por la ruta que comparten la lista de
 * grupos, la ruta de un grupo, el inicio del estudiante y la resolución de un
 * ejercicio: qué queda por hacer, en qué orden y qué dijo la última revisión.
 */

export const FIGURA_NIVEL: Record<Dificultad, FiguraChen> = { basico: "entidad", intermedio: "relacion", avanzado: "atributo" };
const ORDEN_NIVEL: Dificultad[] = ["basico", "intermedio", "avanzado"];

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

/** Un ejercicio de las rutas del estudiante, con el grupo por el que se abre (HU-16). */
export interface EjercicioDeRuta extends EjercicioDisponible {
  grupo: { id: number; nombre: string };
  bloqueado: boolean;
}

/**
 * Los ejercicios de todos sus grupos, cada uno una vez. Si está en varios, se
 * abre por el primero que lo tenga desbloqueado.
 */
export function ejerciciosDeRutas(grupos: RutaEstudiante[]): EjercicioDeRuta[] {
  const vistos = new Map<number, EjercicioDeRuta>();
  for (const { grupo, niveles } of grupos) {
    for (const nivel of niveles) {
      for (const e of nivel.ejercicios) {
        const previo = vistos.get(e.id);
        if (!previo || (previo.bloqueado && nivel.desbloqueado)) {
          vistos.set(e.id, { ...e, grupo: { id: grupo.id, nombre: grupo.nombre }, bloqueado: !nivel.desbloqueado });
        }
      }
    }
  }
  return [...vistos.values()];
}

/**
 * Lo que queda por hacer, en el orden en que conviene: primero lo que está en
 * curso (lo guardado más recientemente arriba) y después lo que no ha
 * empezado, de menor a mayor nivel. Lo bloqueado no se lista: el avance dice
 * qué falta para abrirlo.
 */
export function pendientesDe(todos: EjercicioDeRuta[]): EjercicioDeRuta[] {
  const disponibles = todos.filter((e) => !e.bloqueado && e.estado !== "terminado");
  const enCurso = disponibles.filter((e) => e.estado === "en-curso").sort((a, b) => (b.actualizadoEn ?? "").localeCompare(a.actualizadoEn ?? ""));
  const sinEmpezar = disponibles.filter((e) => e.estado === "sin-empezar").sort((a, b) => ORDEN_NIVEL.indexOf(a.dificultad) - ORDEN_NIVEL.indexOf(b.dificultad));
  return [...enCurso, ...sinEmpezar];
}

/** Cuántas observaciones de la revisión piden trabajo (lo que falta, sobra o hay que revisar). */
export const pendientesDeLaRevision = (u: UltimaRetroalimentacion) => observacionesPorAtender(u.retroalimentacion);

/** Qué pasa con un ejercicio sin terminar, según su última revisión. */
export function detalleDe(e: EjercicioDisponible, ultima: UltimaRetroalimentacion | undefined): string {
  if (!ultima) return ETIQUETA_RESOLUCION[e.estado];
  if (!ultima.vigente) return "Cambió desde la última revisión";
  const n = pendientesDeLaRevision(ultima);
  return n ? `${plural(n, "observación", "observaciones")} por atender` : "Listo para marcar terminado";
}

/**
 * HU-21. La última retroalimentación de cada ejercicio, por id. Si no se puede
 * cargar queda vacía: la vista sigue sirviendo, solo no dice qué señalaron.
 */
export function useUltimasRetroalimentaciones(): Map<number, UltimaRetroalimentacion> {
  const [ultimas, setUltimas] = useState<Map<number, UltimaRetroalimentacion>>(new Map());
  useEffect(() => {
    let vigente = true;
    api<{ ultimas: UltimaRetroalimentacion[] }>("/retroalimentacion/ultimas")
      .then((r) => vigente && setUltimas(new Map(r.ultimas.map((u) => [u.ejercicioId, u]))))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, []);
  return ultimas;
}

/** El acceso a IA, solo cuando impide recibir retroalimentación: sin configurar o con la clave ilegible. */
export function AvisoIA({ ilegible, className = "" }: { ilegible: boolean; className?: string }) {
  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-aviso/40 bg-aviso-suave px-5 py-4 ${className}`}>
      <TriangleAlert aria-hidden="true" className="h-5 w-5 shrink-0 text-aviso" strokeWidth={1.75} />
      <p className="min-w-0 flex-[1_1_320px] text-[14px] leading-snug text-tinta">
        {ilegible
          ? "Tu clave de IA guardada ya no se puede leer. Regístrala de nuevo para seguir recibiendo retroalimentación."
          : "Para recibir retroalimentación sobre tus soluciones, conecta tu cuenta de un proveedor de IA. Toma un par de minutos."}
      </p>
      <Link to="/acceso-ia" className={clasesBoton("normal")}>
        {ilegible ? "Registrar la clave" : "Configurar el acceso"}
      </Link>
    </div>
  );
}
