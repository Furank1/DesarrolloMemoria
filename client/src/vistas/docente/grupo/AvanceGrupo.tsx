import { DIAS_SIN_ACTIVIDAD, Dificultad, ETIQUETA_DIFICULTAD, ETIQUETA_RESOLUCION, type AvanceGrupo as Avance, type EstadoResolucion, type GrupoDetalle as Grupo } from "@der/shared";
import { m } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../../api/cliente";
import { Hueso } from "../../../componentes/Esqueletos";
import { Seleccion } from "../../../componentes/Formulario";
import { filaAnimada } from "../../../movimiento";
import { fechaRelativa, formatearFecha } from "../../../utilidades/fechas";

type Orden = "nombre" | "menos" | "mas" | "actividad";

/** "Trabajó hace 2 h" o, si fue otro día, "Trabajó el 05-10-2026". */
function cuandoTrabajo(ultima: string): string {
  const relativa = fechaRelativa(ultima);
  return relativa.startsWith("hace") ? `Trabajó ${relativa}` : `Trabajó el ${formatearFecha(ultima)}`;
}

/** Si la última actividad quedó atrás del plazo con que el inicio avisa de la inactividad. */
function inactivo(ultima: string | null, ahora = Date.now()): boolean {
  if (!ultima) return true;
  return ahora - new Date(`${ultima.replace(" ", "T")}Z`).getTime() > DIAS_SIN_ACTIVIDAD * 24 * 60 * 60 * 1000;
}

const ICONO: Record<EstadoResolucion, string> = { terminado: "●", "en-curso": "◐", "sin-empezar": "○" };
const COLOR: Record<EstadoResolucion, string> = { terminado: "text-ok", "en-curso": "text-aviso", "sin-empezar": "text-tinta-3" };

/** La primera columna queda fija al desplazar la tabla de lado: con una ruta larga no cabe entera. */
const COLUMNA_FIJA = "sticky left-0 z-[1] border-r border-linea bg-superficie";

/**
 * HU-17. Avance de los integrantes por la ruta: nivel alcanzado, completados
 * y el estado de cada ejercicio, con lo que cada uno lleva para abrirlo. Los
 * ejercicios se agrupan por nivel en el encabezado. Se vuelve a pedir cada vez
 * que cambian los integrantes o la ruta del grupo.
 */
export function AvanceGrupo({ grupo }: { grupo: Grupo }) {
  const [avance, setAvance] = useState<Avance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orden, setOrden] = useState<Orden>("nombre");

  useEffect(() => {
    let vigente = true;
    api<{ avance: Avance }>(`/grupos/${grupo.id}/avance`)
      .then((r) => vigente && setAvance(r.avance))
      .catch((err: unknown) => vigente && setError(mensajeDe(err, "No se pudo cargar el avance del grupo.")));
    return () => {
      vigente = false;
    };
  }, [grupo]);

  const integrantes = useMemo(() => {
    const lista = [...(avance?.integrantes ?? [])];
    if (orden === "nombre") lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    // Quien nunca empezó va primero; después, de la actividad más antigua a la más reciente.
    else if (orden === "actividad") lista.sort((a, b) => (a.ultimaActividad ?? "").localeCompare(b.ultimaActividad ?? "") || a.nombre.localeCompare(b.nombre, "es"));
    else lista.sort((a, b) => (orden === "menos" ? a.completados - b.completados : b.completados - a.completados));
    return lista;
  }, [avance, orden]);

  const total = avance?.ejercicios.length ?? 0;
  // Cuántas columnas ocupa cada nivel, y qué ejercicio abre cada uno (lleva el borde que los separa).
  const niveles = Dificultad.options
    .map((nivel) => ({ nivel, columnas: avance?.ejercicios.filter((e) => e.nivel === nivel).length ?? 0 }))
    .filter((n) => n.columnas > 0);
  const abreNivel = new Set(niveles.map((n) => avance?.ejercicios.find((e) => e.nivel === n.nivel)?.id));
  const resumen = niveles.map((n) => `${avance?.integrantes.filter((i) => i.nivel === n.nivel).length ?? 0} en ${ETIQUETA_DIFICULTAD[n.nivel]}`);

  return (
    <section aria-labelledby="titulo-avance">
      <div className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-4">
        {/* La pestaña ya lo dice; el título queda para los lectores de pantalla. */}
        <h2 id="titulo-avance" className="sr-only">
          Avance del grupo
        </h2>
        <p className="text-[13.5px] text-tinta-2">{avance?.integrantes.length && total ? `Nivel alcanzado: ${resumen.join(", ")}.` : null}</p>
        {avance && avance.integrantes.length > 1 && total ? (
          <label className="flex items-center gap-2 text-[13px] text-tinta-2">
            Ordenar por
            <Seleccion value={orden} onChange={(e) => setOrden(e.target.value as Orden)} className="!h-8 !text-[13px]">
              <option value="nombre">Nombre</option>
              <option value="menos">Menos avance primero</option>
              <option value="mas">Más avance primero</option>
              <option value="actividad">Menos actividad reciente primero</option>
            </Seleccion>
          </label>
        ) : null}
      </div>

      {error ? (
        <p className="text-[13.5px] text-error">{error}</p>
      ) : !avance ? (
        <div role="status" aria-label="Cargando el avance" className="rounded-lg border border-linea bg-superficie p-5 shadow-hoja">
          <Hueso className="h-4 w-64 rounded" />
          <Hueso className="mt-3 h-4 w-48 rounded" />
        </div>
      ) : !avance.integrantes.length || !total ? (
        <div className="rounded-lg border border-dashed border-linea-2 bg-superficie/70 px-6 py-8 text-[13.5px] text-tinta-2">
          {!avance.integrantes.length ? "Cuando el grupo tenga integrantes, aquí verás su avance." : "Cuando la ruta tenga ejercicios, aquí verás el avance de cada integrante."}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13.5px]">
              <thead className="text-[12px] text-tinta-3">
                <tr>
                  <th rowSpan={2} className={`${COLUMNA_FIJA} px-5 pb-3 pt-4 align-bottom font-medium`}>
                    Integrante
                  </th>
                  {niveles.map((n) => (
                    <th key={n.nivel} colSpan={n.columnas} className="border-l border-linea px-3 pt-3 text-center font-semibold text-tinta-2">
                      {ETIQUETA_DIFICULTAD[n.nivel]}
                    </th>
                  ))}
                </tr>
                <tr>
                  {avance.ejercicios.map((e) => (
                    <th key={e.id} className={`w-24 min-w-24 max-w-24 px-2 pb-3 pt-1.5 text-center font-medium ${abreNivel.has(e.id) ? "border-l border-linea" : ""}`}>
                      <span className="line-clamp-2 leading-snug text-tinta-2" title={e.titulo}>
                        {e.titulo}
                      </span>
                      <span className="block font-normal tabular-nums">
                        {e.completados} de {avance.integrantes.length}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {integrantes.map((i, n) => (
                  <m.tr key={i.id} layout="position" {...filaAnimada(n)} className="border-t border-linea">
                    {/* text-nowrap y no whitespace-nowrap: la regresión visual oculta esas celdas, que en las demás tablas son fechas. */}
                    <th scope="row" className={`${COLUMNA_FIJA} text-nowrap px-5 py-2.5 text-left font-normal`}>
                      <span className="block font-medium text-tinta">{i.nombre}</span>
                      <span className="block text-[12px] text-tinta-3">
                        {i.nivel ? ETIQUETA_DIFICULTAD[i.nivel] : "Sin nivel"} · {i.completados} de {total}
                      </span>
                      {/* La última vez que trabajó en la ruta; si pasó el plazo de inactividad, se destaca. */}
                      <span data-fecha className={`block text-[12px] ${i.completados < total && inactivo(i.ultimaActividad) ? "font-medium text-aviso" : "text-tinta-3"}`}>
                        {i.ultimaActividad ? cuandoTrabajo(i.ultimaActividad) : "Aún no empieza la ruta"}
                      </span>
                    </th>
                    {avance.ejercicios.map((e) => {
                      const estado = i.estados[e.id] ?? "sin-empezar";
                      const texto = `${i.nombre} en «${e.titulo}»: ${ETIQUETA_RESOLUCION[estado].toLowerCase()}`;
                      return (
                        <td key={e.id} className={`px-2 py-2.5 text-center ${abreNivel.has(e.id) ? "border-l border-linea" : ""}`}>
                          {estado === "sin-empezar" ? (
                            <span role="img" aria-label={texto} title={texto} className={COLOR[estado]}>
                              {ICONO[estado]}
                            </span>
                          ) : (
                            <Link
                              to={`/docente/grupos/${grupo.id}/soluciones/${i.id}/${e.id}`}
                              aria-label={`Ver la solución de ${texto}`}
                              title={`Ver la solución (${ETIQUETA_RESOLUCION[estado].toLowerCase()})`}
                              className={`inline-grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-superficie-2 ${COLOR[estado]}`}
                            >
                              {ICONO[estado]}
                            </Link>
                          )}
                        </td>
                      );
                    })}
                  </m.tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-linea px-5 py-2.5 text-[12px] text-tinta-3">
            <span className="text-ok">●</span> Terminado · <span className="text-aviso">◐</span> En curso · <span>○</span> Sin empezar. Un clic abre la solución, solo
            para mirarla.
          </p>
        </div>
      )}
    </section>
  );
}
