import { ETIQUETA_DIFICULTAD, ETIQUETA_RESOLUCION, type AvanceGrupo as Avance, type EstadoResolucion, type GrupoDetalle as Grupo } from "@der/shared";
import { m } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../../api/cliente";
import { Hueso } from "../../../componentes/Esqueletos";
import { Seleccion } from "../../../componentes/Formulario";
import { filaAnimada } from "../../../movimiento";

type Orden = "nombre" | "menos" | "mas";

const ICONO: Record<EstadoResolucion, string> = { terminado: "●", "en-curso": "◐", "sin-empezar": "○" };
const COLOR: Record<EstadoResolucion, string> = { terminado: "text-ok", "en-curso": "text-aviso", "sin-empezar": "text-tinta-3" };

/**
 * HU-17. Avance de los integrantes por la ruta: nivel alcanzado, completados
 * y el estado de cada ejercicio, con lo que cada uno lleva para abrirlo. Se
 * vuelve a pedir cada vez que cambian los integrantes o la ruta del grupo.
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
    else lista.sort((a, b) => (orden === "menos" ? a.completados - b.completados : b.completados - a.completados));
    return lista;
  }, [avance, orden]);

  const total = avance?.ejercicios.length ?? 0;

  return (
    <section aria-labelledby="titulo-avance">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="titulo-avance" className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">
          Avance del grupo
        </h2>
        {avance && avance.integrantes.length > 1 && total ? (
          <label className="flex items-center gap-2 text-[13px] text-tinta-2">
            Ordenar por
            <Seleccion value={orden} onChange={(e) => setOrden(e.target.value as Orden)} className="!h-8 !text-[13px]">
              <option value="nombre">Nombre</option>
              <option value="menos">Menos avance primero</option>
              <option value="mas">Más avance primero</option>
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
        <div className="overflow-x-auto rounded-lg border border-linea bg-superficie shadow-hoja">
          <table className="w-full border-collapse text-left text-[13.5px]">
            <thead className="text-[12px] text-tinta-3">
              <tr>
                <th className="px-5 pb-3 pt-4 font-medium">Integrante</th>
                <th className="px-4 pb-3 pt-4 font-medium">Nivel</th>
                <th className="px-4 pb-3 pt-4 font-medium">Completados</th>
                {avance.ejercicios.map((e) => (
                  <th key={e.id} className="max-w-[140px] px-3 pb-3 pt-4 text-center font-medium">
                    <span className="block truncate text-tinta-2" title={e.titulo}>
                      {e.titulo}
                    </span>
                    <span className="block font-normal">
                      {ETIQUETA_DIFICULTAD[e.nivel]} · {e.completados} de {avance.integrantes.length}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* text-nowrap y no whitespace-nowrap: la regresión visual oculta esas celdas, que en las demás tablas son fechas. */}
              {integrantes.map((i, n) => (
                <m.tr key={i.id} layout="position" {...filaAnimada(n)} className="border-t border-linea">
                  <td className="px-5 py-3 font-medium">{i.nombre}</td>
                  <td className="text-nowrap px-4 py-3 text-tinta-2">{i.nivel ? ETIQUETA_DIFICULTAD[i.nivel] : "—"}</td>
                  <td className="text-nowrap px-4 py-3 tabular-nums text-tinta-2">
                    {i.completados} de {total}
                  </td>
                  {avance.ejercicios.map((e) => {
                    const estado = i.estados[e.id] ?? "sin-empezar";
                    const texto = `${i.nombre} en «${e.titulo}»: ${ETIQUETA_RESOLUCION[estado].toLowerCase()}`;
                    return (
                      <td key={e.id} className="px-3 py-3 text-center">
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
          <p className="border-t border-linea px-5 py-2.5 text-[12px] text-tinta-3">
            <span className="text-ok">●</span> Terminado · <span className="text-aviso">◐</span> En curso · <span>○</span> Sin empezar. Un clic abre la solución, solo para mirarla.
          </p>
        </div>
      )}
    </section>
  );
}
