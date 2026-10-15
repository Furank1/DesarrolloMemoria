import { ETIQUETA_DIFICULTAD, nivelAlcanzado, type RutaEstudiante } from "@der/shared";
import { m } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { Hueso } from "../../componentes/Esqueletos";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { filaAnimada, RESORTE } from "../../movimiento";
import { BarraAvance, textoSiguiente } from "./avance";

/** HU-16. Los grupos del estudiante, cada uno con su avance individual por la ruta. */
export function GruposEstudiante() {
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ grupos: RutaEstudiante[] }>("/progresion")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudieron cargar tus grupos.")));
  }, []);

  return (
    <Pagina titulo="Mis grupos" bajada="Cada grupo tiene una ruta de ejercicios por nivel. Completa los de un nivel para desbloquear el siguiente.">
      {error ? (
        <EstadoIlustrado ilustracion={<IlustracionError />} titulo="No se pudieron cargar tus grupos">
          {error}
        </EstadoIlustrado>
      ) : !grupos ? (
        <div role="status" aria-label="Cargando tus grupos" className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-lg border border-linea bg-superficie p-5 shadow-hoja">
              <Hueso className="h-5 w-40 rounded" />
              <Hueso className="mt-3 h-3 w-56 rounded" />
              <Hueso className="mt-8 h-1.5 w-full rounded" />
            </div>
          ))}
        </div>
      ) : grupos.length === 0 ? (
        <EstadoIlustrado ilustracion={<IlustracionVacio />} titulo="Aún no integras ningún grupo">
          Cuando el docente te agregue a uno, aparecerá aquí con su ruta de ejercicios.
        </EstadoIlustrado>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {grupos.map((ruta, i) => {
            const alcanzado = nivelAlcanzado(ruta.niveles);
            return (
              <m.div key={ruta.grupo.id} {...filaAnimada(i)} whileHover={{ y: -3, transition: RESORTE.firme }} className="flex">
                <Link
                  to={`/estudiante/grupos/${ruta.grupo.id}`}
                  className="group flex min-h-[168px] w-full flex-col rounded-lg border border-linea bg-superficie p-5 shadow-hoja transition-[border-color,box-shadow] duration-200 hover:border-linea-2 hover:shadow-suave"
                >
                  <h2 className="font-serif text-[20px] font-normal leading-snug tracking-[-0.01em] text-tinta">{ruta.grupo.nombre}</h2>
                  {ruta.grupo.descripcion ? <p className="mt-1 line-clamp-2 text-[13.5px] text-tinta-2">{ruta.grupo.descripcion}</p> : null}
                  <span className="flex-1" />
                  {ruta.total ? <BarraAvance completados={ruta.completados} total={ruta.total} className="mt-5" /> : null}
                  <div className="mt-3 flex items-center gap-3 text-[12.5px] text-tinta-3">
                    <span>
                      {alcanzado ? <span className="font-medium text-tinta-2">Nivel {ETIQUETA_DIFICULTAD[alcanzado]} · </span> : null}
                      {textoSiguiente(ruta)}
                    </span>
                    <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium transition group-hover:text-acento">
                      Ver ruta
                      <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              </m.div>
            );
          })}
        </div>
      )}
    </Pagina>
  );
}
