import { DIAS_SIN_ACTIVIDAD, Dificultad, ETIQUETA_DIFICULTAD, ETIQUETA_RESOLUCION, type AvanceGrupo as Avance, type EstadoResolucion, type GrupoDetalle as Grupo } from "@der/shared";
import { Search } from "lucide-react";
import { m } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../../api/cliente";
import { Hueso } from "../../../componentes/Esqueletos";
import { clasesCampo } from "../../../componentes/Formulario";
import { Segmentos } from "../../../componentes/Segmentos";
import { filaAnimada } from "../../../movimiento";
import { formatearFecha } from "../../../utilidades/fechas";
import { plural } from "../../../utilidades/texto";

type Orden = "nombre" | "avance" | "actividad";

const DIA = 24 * 60 * 60 * 1000;
const fechaDe = (texto: string) => new Date(`${texto.replace(" ", "T")}Z`);

/** "Hoy, 11:20", "Ayer", "Hace 11 días" o, si pasó un mes, la fecha. */
function ultimaVez(texto: string, ahora = new Date()): string {
  const fecha = fechaDe(texto);
  const medianoche = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime();
  const dias = Math.round((medianoche(ahora) - medianoche(fecha)) / DIA);
  if (dias <= 0) return `Hoy, ${fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}`;
  if (dias === 1) return "Ayer";
  return dias < 30 ? `Hace ${dias} días` : formatearFecha(texto);
}

/** Si la última actividad quedó atrás del plazo con que el inicio avisa de la inactividad. */
function inactivo(ultima: string | null, ahora = Date.now()): boolean {
  if (!ultima) return true;
  return ahora - fechaDe(ultima).getTime() > DIAS_SIN_ACTIVIDAD * DIA;
}

type Punto = EstadoResolucion | "bloqueado";

const CLASE_PUNTO: Record<Punto, string> = {
  terminado: "h-3.5 w-3.5 rounded-full bg-acento",
  "en-curso": "h-3.5 w-3.5 rounded-full border-2 border-acento bg-[linear-gradient(90deg,var(--color-acento)_50%,transparent_50%)]",
  "sin-empezar": "h-1.5 w-1.5 rounded-full bg-linea-2",
  bloqueado: "h-0.5 w-2.5 rounded-[1px] bg-linea-2",
};

function Punto({ tipo }: { tipo: Punto }) {
  return <span aria-hidden="true" className={`inline-block align-middle ${CLASE_PUNTO[tipo]}`} />;
}

/** La primera columna queda fija al desplazar la tabla de lado: con una ruta larga no cabe entera. */
const COLUMNA_NOMBRE = "sticky left-0 z-[1] min-w-[220px] bg-superficie px-5 text-left";

/**
 * HU-17. Avance de los integrantes por la ruta: nivel alcanzado, completados
 * y el estado de cada ejercicio, con lo que cada uno lleva para abrirlo. Los
 * ejercicios se agrupan por nivel en el encabezado y al pie se cuenta cuántos
 * lo completaron. Se vuelve a pedir cada vez que cambian los integrantes o la
 * ruta del grupo. Desde el inicio se puede abrir mostrando solo a quienes
 * llevan días sin actividad.
 */
export function AvanceGrupo({ grupo, soloInactivos = false, onQuitarFiltro }: { grupo: Grupo; soloInactivos?: boolean; onQuitarFiltro?: () => void }) {
  const [avance, setAvance] = useState<Avance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orden, setOrden] = useState<Orden>("nombre");
  const [busqueda, setBusqueda] = useState("");

  useEffect(() => {
    let vigente = true;
    api<{ avance: Avance }>(`/grupos/${grupo.id}/avance`)
      .then((r) => vigente && setAvance(r.avance))
      .catch((err: unknown) => vigente && setError(mensajeDe(err, "No se pudo cargar el avance del grupo.")));
    return () => {
      vigente = false;
    };
  }, [grupo]);

  const total = avance?.ejercicios.length ?? 0;
  const sinActividad = (i: Avance["integrantes"][number]) => i.completados < total && inactivo(i.ultimaActividad);

  const integrantes = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const lista = (avance?.integrantes ?? []).filter((i) => (!soloInactivos || (i.completados < total && inactivo(i.ultimaActividad))) && (!texto || i.nombre.toLowerCase().includes(texto)));
    if (orden === "nombre") lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    // Quien nunca empezó va primero; después, de la actividad más antigua a la más reciente.
    else if (orden === "actividad") lista.sort((a, b) => (a.ultimaActividad ?? "").localeCompare(b.ultimaActividad ?? "") || a.nombre.localeCompare(b.nombre, "es"));
    else lista.sort((a, b) => b.completados - a.completados || a.nombre.localeCompare(b.nombre, "es"));
    return lista;
  }, [avance, orden, busqueda, soloInactivos, total]);

  // Cuántas columnas ocupa cada nivel, y qué ejercicio abre cada uno (lleva el borde que los separa).
  const niveles = Dificultad.options
    .map((nivel) => ({ nivel, columnas: avance?.ejercicios.filter((e) => e.nivel === nivel).length ?? 0 }))
    .filter((n) => n.columnas > 0);
  const posicion = (nivel: Dificultad | null) => (nivel ? niveles.findIndex((n) => n.nivel === nivel) : -1);
  const abreNivel = new Set(niveles.map((n) => avance?.ejercicios.find((e) => e.nivel === n.nivel)?.id));
  const borde = (id: number) => (abreNivel.has(id) ? "border-l border-linea" : "");

  return (
    <section aria-labelledby="titulo-avance">
      {/* La vista ya lo dice en el encabezado; el título queda para los lectores de pantalla. */}
      <h2 id="titulo-avance" className="sr-only">
        Avance del grupo
      </h2>

      {soloInactivos ? (
        <p className="mb-3.5 inline-flex h-6 items-center gap-1.5 rounded-full bg-acento-suave px-2.5 text-[13px] text-acento-tinta">
          Sin actividad hace más de {DIAS_SIN_ACTIVIDAD} días
          <button type="button" onClick={onQuitarFiltro} className="font-bold hover:underline">
            Quitar
          </button>
        </p>
      ) : null}

      <div className="mb-4 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <p className="flex flex-wrap gap-x-[18px] gap-y-2 text-[13px] text-tinta-2">
          <Leyenda tipo="terminado" texto="Completado" />
          <Leyenda tipo="en-curso" texto="Empezado" />
          <Leyenda tipo="sin-empezar" texto="Sin empezar" />
          <Leyenda tipo="bloqueado" texto="Nivel bloqueado" />
        </p>
        {avance && avance.integrantes.length > 1 && total ? (
          <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">
            <div className="relative min-w-0 flex-1 md:w-[260px] md:flex-none">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.6} />
              <input
                type="search"
                aria-label="Buscar integrante"
                placeholder="Buscar integrante"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className={`${clasesCampo()} !h-[38px] !pl-9 !text-[14px]`}
              />
            </div>
            <Segmentos
              etiqueta="Ordenar"
              id="orden-avance"
              valor={orden}
              onCambio={setOrden}
              opciones={[
                { valor: "nombre", texto: "Por nombre" },
                { valor: "avance", texto: "Por avance" },
                { valor: "actividad", texto: "Por actividad" },
              ]}
            />
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="text-[14px] text-error">{error}</p>
      ) : !avance ? (
        <div role="status" aria-label="Cargando el avance" className="rounded-xl border border-linea bg-superficie p-5">
          <Hueso className="h-4 w-64 rounded" />
          <Hueso className="mt-3 h-4 w-48 rounded" />
        </div>
      ) : !avance.integrantes.length || !total ? (
        <div className="rounded-xl border border-dashed border-linea-2 bg-superficie/70 px-6 py-8 text-[14px] text-tinta-2">
          {!avance.integrantes.length ? "Cuando el grupo tenga integrantes, aquí verás su avance." : "Cuando la ruta tenga ejercicios, aquí verás el avance de cada integrante."}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-linea bg-superficie">
            <table className="w-full border-separate border-spacing-0 text-center text-[14px]">
              <thead className="text-tinta-3">
                <tr>
                  <th rowSpan={2} scope="col" className={`${COLUMNA_NOMBRE} w-full border-b border-linea pb-3 align-bottom`}>
                    Integrante
                  </th>
                  <th rowSpan={2} scope="col" className="min-w-24 border-b border-linea px-4 pb-3 align-bottom">
                    Nivel
                  </th>
                  <th rowSpan={2} scope="col" className="min-w-24 border-b border-linea px-4 pb-3 align-bottom">
                    Completados
                  </th>
                  {niveles.map((n) => (
                    <th key={n.nivel} colSpan={n.columnas} scope="colgroup" className="whitespace-nowrap border-l border-linea px-3 pb-1.5 pt-[18px] text-[13px] text-tinta-2">
                      {ETIQUETA_DIFICULTAD[n.nivel]}
                    </th>
                  ))}
                </tr>
                <tr>
                  {avance.ejercicios.map((e) => (
                    <th key={e.id} scope="col" title={e.titulo} className={`h-[150px] border-b border-linea pb-2.5 align-bottom ${borde(e.id)}`}>
                      <span className="inline-block max-h-[136px] rotate-180 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-[550] text-tinta-2 [writing-mode:vertical-rl]">{e.titulo}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {integrantes.map((i, n) => {
                  const alcanzado = posicion(i.nivel);
                  return (
                    <m.tr key={i.id} layout="position" {...filaAnimada(n)} className="group">
                      {/* text-nowrap y no whitespace-nowrap: la regresión visual oculta esas celdas, que en las demás tablas son fechas. */}
                      <th scope="row" className={`${COLUMNA_NOMBRE} h-14 text-nowrap border-b border-linea font-semibold text-tinta group-hover:bg-superficie-2`}>
                        {i.nombre}
                        {/* La última vez que trabajó en la ruta; si pasó el plazo de inactividad, se destaca. */}
                        <small data-fecha className={`block text-[13px] font-normal ${sinActividad(i) ? "text-aviso" : "text-tinta-3"}`}>
                          {i.ultimaActividad ? `Última actividad: ${ultimaVez(i.ultimaActividad)}` : "Aún no empieza la ruta"}
                        </small>
                      </th>
                      <td className="border-b border-linea px-4 tabular-nums text-tinta-2 group-hover:bg-superficie-2">
                        {alcanzado >= 0 ? (
                          <span title={ETIQUETA_DIFICULTAD[i.nivel!]}>
                            {alcanzado + 1} de {niveles.length}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="border-b border-linea px-4 tabular-nums text-tinta-2 group-hover:bg-superficie-2">
                        <strong className="text-tinta">{i.completados}</strong> de {total}
                      </td>
                      {avance.ejercicios.map((e) => {
                        const estado = i.estados[e.id] ?? "sin-empezar";
                        const bloqueado = estado === "sin-empezar" && posicion(e.nivel) > alcanzado;
                        const texto = `${i.nombre} en «${e.titulo}»: ${bloqueado ? "nivel bloqueado" : ETIQUETA_RESOLUCION[estado].toLowerCase()}`;
                        return (
                          <td key={e.id} className={`w-11 min-w-11 border-b border-linea p-0 group-hover:bg-superficie-2 ${borde(e.id)}`}>
                            {estado === "sin-empezar" ? (
                              <span role="img" aria-label={texto} title={texto} className="grid h-14 place-items-center">
                                <Punto tipo={bloqueado ? "bloqueado" : "sin-empezar"} />
                              </span>
                            ) : (
                              <Link
                                to={`/docente/grupos/${grupo.id}/soluciones/${i.id}/${e.id}`}
                                aria-label={`Ver la solución de ${texto}`}
                                title={`${e.titulo}: ${ETIQUETA_RESOLUCION[estado].toLowerCase()}`}
                                className="grid h-14 place-items-center"
                              >
                                <Punto tipo={estado} />
                              </Link>
                            )}
                          </td>
                        );
                      })}
                    </m.tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className={`${COLUMNA_NOMBRE} h-12 text-[13px] font-semibold text-tinta-3`}>
                    Lo completaron
                  </th>
                  <td />
                  <td />
                  {avance.ejercicios.map((e) => (
                    <td key={e.id} title={`${e.titulo}: ${e.completados} de ${avance.integrantes.length}`} className={`text-[13px] font-semibold tabular-nums text-tinta-2 ${borde(e.id)}`}>
                      {e.completados}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-3.5 text-[14px] text-tinta-3">
            {soloInactivos
              ? `${integrantes.length === 1 ? "1 integrante lleva" : `${integrantes.length} integrantes llevan`} más de ${DIAS_SIN_ACTIVIDAD} días sin tocar la ruta. Escríbeles o revisa en qué ejercicio quedaron.`
              : `Mostrando ${integrantes.length} de ${plural(avance.integrantes.length, "integrante", "integrantes")}. Un ejercicio empezado abre la solución del integrante en modo de solo lectura.`}
          </p>
        </>
      )}
    </section>
  );
}

function Leyenda({ tipo, texto }: { tipo: Punto; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Punto tipo={tipo} />
      {texto}
    </span>
  );
}
