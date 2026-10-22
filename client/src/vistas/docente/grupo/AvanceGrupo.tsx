import { DIAS_SIN_ACTIVIDAD, Dificultad, ETIQUETA_DIFICULTAD, ETIQUETA_RESOLUCION, type AvanceGrupo as Avance, type GrupoDetalle as Grupo } from "@der/shared";
import { m } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../../api/cliente";
import { Hueso } from "../../../componentes/Esqueletos";
import { Seleccion } from "../../../componentes/Formulario";
import { GlifoChen } from "../../../componentes/Accesos";
import { filaAnimada } from "../../../movimiento";
import { claseMarca, FIGURA_NIVEL } from "../../estudiante/avance";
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


/** La primera columna queda fija al desplazar la tabla de lado: con una ruta larga no cabe entera. */
const COLUMNA_FIJA = "sticky left-0 z-[1] bg-fondo";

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
        <div role="status" aria-label="Cargando el avance" className="border-[1.5px] border-tinta bg-superficie p-5">
          <Hueso className="h-4 w-64 rounded" />
          <Hueso className="mt-3 h-4 w-48 rounded" />
        </div>
      ) : !avance.integrantes.length || !total ? (
        <div className="rounded-lg border border-dashed border-linea-2 bg-superficie/70 px-6 py-8 text-[13.5px] text-tinta-2">
          {!avance.integrantes.length ? "Cuando el grupo tenga integrantes, aquí verás su avance." : "Cuando la ruta tenga ejercicios, aquí verás el avance de cada integrante."}
        </div>
      ) : (
        <div className="border-t-[1.5px] border-tinta">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13.5px]">
              <thead>
                <tr>
                  <th rowSpan={2} className={`${COLUMNA_FIJA} py-2 pr-5 align-bottom`}>
                    Integrante
                  </th>
                  {niveles.map((n) => (
                    <th key={n.nivel} colSpan={n.columnas} className="border-l border-tinta px-2.5 pb-1.5 pt-2.5 text-left font-sans text-[13px] font-semibold normal-case tracking-normal text-tinta">
                      <span className="inline-flex items-center gap-2">
                        <GlifoChen figura={FIGURA_NIVEL[n.nivel]} className="h-3 w-5" />
                        {ETIQUETA_DIFICULTAD[n.nivel]}
                      </span>
                    </th>
                  ))}
                </tr>
                <tr>
                  {avance.ejercicios.map((e) => (
                    <th
                      key={e.id}
                      className={`w-24 min-w-24 max-w-24 border-b border-tinta px-1 pb-2.5 pt-1.5 text-center align-bottom normal-case tracking-normal ${abreNivel.has(e.id) ? "border-l border-l-tinta" : "border-l border-l-linea-suave"}`}
                    >
                      <span className="flex flex-col items-center gap-1">
                        <span className="line-clamp-2 font-sans text-[12px] leading-tight text-tinta" title={e.titulo}>
                          {e.titulo}
                        </span>
                        <span className="tabular-nums">
                          {e.completados} de {avance.integrantes.length}
                        </span>
                        <span aria-hidden="true" className="flex h-1 w-11 bg-linea-suave">
                          <span className="bg-tinta" style={{ width: `${avance.integrantes.length ? Math.round((e.completados / avance.integrantes.length) * 100) : 0}%` }} />
                        </span>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {integrantes.map((i, n) => (
                  <m.tr key={i.id} layout="position" {...filaAnimada(n)} className="border-b border-linea-suave hover:bg-superficie/60">
                    {/* text-nowrap y no whitespace-nowrap: la regresión visual oculta esas celdas, que en las demás tablas son fechas. */}
                    <th scope="row" className={`${COLUMNA_FIJA} text-nowrap py-2 pr-5 text-left font-normal`}>
                      <span className="block font-medium text-tinta">{i.nombre}</span>
                      <span className="block font-mono text-[11px] text-tinta-3">
                        {i.nivel ? ETIQUETA_DIFICULTAD[i.nivel] : "Sin nivel"} · {i.completados} de {total}
                      </span>
                      {/* La última vez que trabajó en la ruta; si pasó el plazo de inactividad, se destaca. */}
                      <span data-fecha className={`block font-mono text-[11px] ${i.completados < total && inactivo(i.ultimaActividad) ? "font-medium text-aviso" : "text-tinta-3"}`}>
                        {i.ultimaActividad ? cuandoTrabajo(i.ultimaActividad) : "Aún no empieza la ruta"}
                      </span>
                    </th>
                    {avance.ejercicios.map((e) => {
                      const estado = i.estados[e.id] ?? "sin-empezar";
                      const texto = `${i.nombre} en «${e.titulo}»: ${ETIQUETA_RESOLUCION[estado].toLowerCase()}`;
                      return (
                        <td key={e.id} className={`p-0 text-center ${abreNivel.has(e.id) ? "border-l border-tinta" : "border-l border-linea-suave"}`}>
                          {estado === "sin-empezar" ? (
                            <span role="img" aria-label={texto} title={texto} className="mx-auto block h-1 w-1 bg-linea-2" />
                          ) : (
                            <Link
                              to={`/docente/grupos/${grupo.id}/soluciones/${i.id}/${e.id}`}
                              aria-label={`Ver la solución de ${texto}`}
                              title={`Ver la solución (${ETIQUETA_RESOLUCION[estado].toLowerCase()})`}
                              className="grid h-11 place-items-center transition-colors hover:bg-superficie-2"
                            >
                              <span aria-hidden="true" className={claseMarca(estado)} style={{ "--lado": "14px" } as React.CSSProperties} />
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
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 font-mono text-[12px] text-tinta-3">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="marca marca-terminado" /> terminado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="marca marca-en-curso" /> en curso
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1 w-1 bg-linea-2" /> sin empezar
            </span>
            <span>· Cada marca abre la solución, solo para mirarla.</span>
          </p>
        </div>
      )}
    </section>
  );
}
