import { ETIQUETA_DIFICULTAD, ETIQUETA_RESOLUCION, type Dificultad, type EjercicioDisponible, type EstadoResolucion } from "@der/shared";
import { m } from "motion/react";
import { ArrowRight, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen, type FiguraChen } from "../../componentes/Accesos";
import { Hueso } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { useAccesoIA } from "../../ia/estado";
import { filaAnimada, RESORTE, transicion } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";

const NIVELES: { dificultad: Dificultad; figura: FiguraChen }[] = [
  { dificultad: "basico", figura: "entidad" },
  { dificultad: "intermedio", figura: "relacion" },
  { dificultad: "avanzado", figura: "atributo" },
];

const TONO: Record<EstadoResolucion, "ok" | "aviso" | "neutro"> = {
  terminado: "ok",
  "en-curso": "aviso",
  "sin-empezar": "neutro",
};

/**
 * HU-13. Los ejercicios publicados, agrupados por dificultad. Es la entrada
 * provisoria: con HU-15 y HU-16 el estudiante llegará a ellos por la ruta de
 * su grupo.
 */
export function EjerciciosEstudiante() {
  const [ejercicios, setEjercicios] = useState<EjercicioDisponible[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);

  useEffect(() => {
    api<{ ejercicios: EjercicioDisponible[] }>("/resolucion")
      .then((r) => setEjercicios(r.ejercicios))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudieron cargar los ejercicios.")));
    void cargarAcceso();
  }, [cargarAcceso]);

  const terminados = ejercicios?.filter((e) => e.estado === "terminado").length ?? 0;
  const sinIA = acceso?.estado === "sin-configurar";

  return (
    <Pagina
      titulo="Ejercicios"
      bajada="Resuelve los ejercicios que publicó el docente. Mientras trabajas puedes pedir retroalimentación automática sobre tu solución."
      acciones={
        sinIA ? (
          <Link
            to="/acceso-ia"
            className="inline-flex items-center gap-2 rounded-full border border-acento-linea bg-acento-suave/60 px-3.5 py-1.5 text-[13px] font-medium text-acento transition-colors hover:bg-acento-suave"
          >
            <Sparkles aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            Configura tu acceso a IA
          </Link>
        ) : null
      }
    >
      {error ? (
        <EstadoIlustrado ilustracion={<IlustracionError />} titulo="No se pudieron cargar los ejercicios">
          {error}
        </EstadoIlustrado>
      ) : !ejercicios ? (
        <div role="status" aria-label="Cargando los ejercicios" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-lg border border-linea bg-superficie p-5 shadow-hoja">
              <Hueso className="h-5 w-40 rounded" />
              <Hueso className="mt-3 h-3 w-24 rounded" />
              <Hueso className="mt-8 h-3 w-32 rounded" />
            </div>
          ))}
        </div>
      ) : ejercicios.length === 0 ? (
        <EstadoIlustrado ilustracion={<IlustracionVacio />} titulo="Aún no hay ejercicios publicados">
          Cuando el docente publique uno, aparecerá aquí.
        </EstadoIlustrado>
      ) : (
        <>
          <Avance terminados={terminados} total={ejercicios.length} />
          {NIVELES.map(({ dificultad, figura }) => {
            const delNivel = ejercicios.filter((e) => e.dificultad === dificultad);
            if (!delNivel.length) return null;
            return (
              <section key={dificultad} aria-labelledby={`nivel-${dificultad}`} className="mb-9">
                <h2 id={`nivel-${dificultad}`} className="mb-3.5 flex items-center gap-2.5 text-[13px] font-medium uppercase tracking-[0.06em] text-tinta-2">
                  <GlifoChen figura={figura} className="h-5 w-7" />
                  {ETIQUETA_DIFICULTAD[dificultad]}
                  <span className="font-normal normal-case tracking-normal text-tinta-3">· {plural(delNivel.length, "ejercicio", "ejercicios")}</span>
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {delNivel.map((e, i) => (
                    <TarjetaEjercicio key={e.id} ejercicio={e} indice={i} />
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </Pagina>
  );
}

function Avance({ terminados, total }: { terminados: number; total: number }) {
  const porcentaje = total ? Math.round((terminados / total) * 100) : 0;
  return (
    <div className="mb-8 flex max-w-[520px] items-center gap-4">
      <div
        role="progressbar"
        aria-label="Ejercicios terminados"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={terminados}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-superficie-2"
      >
        <m.div className="h-full rounded-full bg-acento" initial={{ width: 0 }} animate={{ width: `${porcentaje}%` }} transition={transicion("lenta", 0.1)} />
      </div>
      <span className="shrink-0 text-[13px] tabular-nums text-tinta-2">
        {terminados} de {total} terminados
      </span>
    </div>
  );
}

function TarjetaEjercicio({ ejercicio: e, indice }: { ejercicio: EjercicioDisponible; indice: number }) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = `/estudiante/ejercicios/${e.id}`;
  return (
    <m.div {...filaAnimada(indice)} whileHover={{ y: -3, transition: RESORTE.firme }} className="flex">
      <Link
        to={destino}
        onClick={(ev) => abrirConTransicion(ev, destino, { state: { titulo: e.titulo } })}
        className="group flex min-h-[156px] w-full flex-col rounded-lg border border-linea bg-superficie p-5 shadow-hoja transition-[border-color,box-shadow] duration-200 hover:border-linea-2 hover:shadow-suave"
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }}
            className="font-serif text-[19px] font-normal leading-snug tracking-[-0.01em] text-tinta"
          >
            {e.titulo}
          </h3>
          <Etiqueta tono={TONO[e.estado]}>{ETIQUETA_RESOLUCION[e.estado]}</Etiqueta>
        </div>
        <span className="flex-1" />
        <div className="mt-5 flex items-center gap-3 text-[12.5px] text-tinta-3">
          <span>{e.actualizadoEn ? `Guardado el ${formatearFecha(e.actualizadoEn)}` : "Aún sin abrir"}</span>
          {e.retroalimentaciones > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-acento" strokeWidth={1.75} />
              {plural(e.retroalimentaciones, "retroalimentación", "retroalimentaciones")}
            </span>
          ) : null}
          <span className="ml-auto inline-flex items-center gap-1 font-medium text-tinta-3 transition group-hover:text-acento">
            {e.estado === "sin-empezar" ? "Empezar" : "Continuar"}
            <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </div>
      </Link>
    </m.div>
  );
}
