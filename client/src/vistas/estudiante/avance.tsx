import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  observacionesPorAtender,
  siguienteDesbloqueo,
  type Dificultad,
  type EjercicioDisponible,
  type EstadoResolucion,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/cliente";
import type { FiguraChen } from "../../componentes/Accesos";
import { clasesBoton } from "../../componentes/Formulario";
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

/** La marca de estado de un ejercicio de la ruta; lo de un nivel bloqueado va punteado. */
export const claseMarca = (estado: EstadoResolucion, bloqueado = false) =>
  `marca ${bloqueado && estado !== "terminado" ? "marca-bloqueado" : estado === "terminado" ? "marca-terminado" : estado === "en-curso" ? "marca-en-curso" : ""}`;

/**
 * Avance por la ruta: una marca por ejercicio (relleno, a medias, vacío o
 * punteado si su nivel está bloqueado), con un hueco entre niveles. Se cuentan
 * los ejercicios en vez de leer un porcentaje.
 */
export function BarraAvance({ ruta, className = "" }: { ruta: RutaEstudiante; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-3.5 gap-y-2 ${className}`}>
      <div role="img" aria-label={`${ruta.completados} de ${ruta.total} ejercicios terminados`} className="flex flex-wrap items-center gap-[3px]">
        {ruta.niveles.map((n, i) => (
          <span key={n.nivel} className={`flex gap-[3px] ${i > 0 ? "ml-[5px]" : ""}`}>
            {n.ejercicios.map((e) => (
              <span key={e.id} className={claseMarca(e.estado, !n.desbloqueado)} style={{ width: 18, height: 10 }} />
            ))}
          </span>
        ))}
      </div>
      <span className="font-mono text-[13px] tabular-nums text-tinta">
        {ruta.completados}/{ruta.total}
      </span>
    </div>
  );
}

/** Los niveles de la ruta que tienen ejercicios y cuántos de ellos ya están abiertos. */
export function nivelesDe(ruta: RutaEstudiante) {
  const niveles = ruta.niveles.filter((n) => n.ejercicios.length);
  return { niveles, alcanzado: niveles.filter((n) => n.desbloqueado).length };
}

/** Barra de niveles: un tramo por nivel con ejercicios, lleno según lo terminado en él. */
export function BarraNiveles({ ruta, className = "" }: { ruta: RutaEstudiante; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid auto-cols-fr grid-flow-col gap-1 ${className}`}>
      {nivelesDe(ruta).niveles.map((n) => {
        const hechos = n.ejercicios.filter((e) => e.estado === "terminado").length;
        return (
          <span key={n.nivel} className="h-1.5 overflow-hidden rounded-[3px] bg-linea">
            <span className="block h-full rounded-[3px] bg-acento" style={{ width: `${(hechos / n.ejercicios.length) * 100}%` }} />
          </span>
        );
      })}
    </span>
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

/** Lo que le queda al estudiante en el nivel en que está del grupo en que trabajó por última vez. */
export interface PendientesDelGrupo {
  ruta: RutaEstudiante;
  nivel: Dificultad;
  faltan: number;
  /** Falso si aún no guarda ningún ejercicio: entonces se toma el primer grupo con ruta. */
  trabajado: boolean;
}

/**
 * El grupo en que guardó una solución más recientemente y, en él, cuántos
 * ejercicios le faltan del nivel más alto que tiene desbloqueado. Si un
 * ejercicio está en varios grupos, cuenta el primero que lo tiene abierto.
 * Null si ningún grupo tiene ejercicios.
 */
export function pendientesDelUltimoGrupo(grupos: RutaEstudiante[]): PendientesDelGrupo | null {
  let reciente: { ruta: RutaEstudiante; fecha: string } | null = null;
  for (const ruta of grupos) {
    for (const nivel of ruta.niveles) {
      if (!nivel.desbloqueado) continue;
      for (const e of nivel.ejercicios) {
        if (e.actualizadoEn && (!reciente || e.actualizadoEn > reciente.fecha)) reciente = { ruta, fecha: e.actualizadoEn };
      }
    }
  }
  const ruta = reciente?.ruta ?? grupos.find((r) => r.total > 0);
  const actual = ruta?.niveles.filter((n) => n.desbloqueado).at(-1);
  if (!ruta || !actual) return null;
  return { ruta, nivel: actual.nivel, faltan: actual.faltan, trabajado: reciente !== null };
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
