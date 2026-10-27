import type { RutaEstudiante } from "@der/shared";
import { m } from "motion/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { Hueso } from "../../componentes/Esqueletos";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { filaAnimada } from "../../movimiento";
import { BarraNiveles, nivelesDe, textoSiguiente } from "./avance";

/**
 * HU-16. Los grupos del estudiante en un panel, uno por fila: el nombre y lo
 * que le falta, la barra de niveles y cuántos ejercicios completó.
 */
export function GruposEstudiante() {
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ grupos: RutaEstudiante[] }>("/progresion")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudieron cargar tus grupos.")));
  }, []);

  return (
    <Pagina titulo="Mis grupos" bajada="Cada grupo tiene su propia ruta de ejercicios. Elige uno para seguir avanzando.">
      {error ? (
        <EstadoIlustrado ilustracion={<IlustracionError />} titulo="No se pudieron cargar tus grupos">
          {error}
        </EstadoIlustrado>
      ) : !grupos ? (
        <div role="status" aria-label="Cargando tus grupos" className="divide-y divide-linea rounded-xl border border-linea bg-superficie">
          {[0, 1].map((i) => (
            <div key={i} className="px-6 py-[22px]">
              <Hueso className="h-5 w-56 rounded" />
              <Hueso className="mt-2 h-3.5 w-80 rounded" />
            </div>
          ))}
        </div>
      ) : grupos.length === 0 ? (
        <EstadoIlustrado ilustracion={<IlustracionVacio />} titulo="Aún no integras ningún grupo">
          Cuando el docente te agregue a uno, aparecerá aquí con su ruta de ejercicios.
        </EstadoIlustrado>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-linea bg-superficie">
          {grupos.map((ruta, i) => {
            const { niveles, alcanzado } = nivelesDe(ruta);
            return (
              <m.li key={ruta.grupo.id} {...filaAnimada(i)} className="border-linea [&+&]:border-t">
                <Link
                  to={`/estudiante/grupos/${ruta.grupo.id}`}
                  className="grid items-center gap-x-7 gap-y-3 px-6 py-[22px] transition-colors hover:bg-superficie-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]"
                >
                  <div className="min-w-0">
                    <h2 className="titular text-[18.4px] font-bold text-tinta">{ruta.grupo.nombre}</h2>
                    <p className="text-[14px] text-tinta-3">
                      {ruta.total ? `Nivel ${alcanzado} de ${niveles.length}. ` : ""}
                      {textoSiguiente(ruta)}
                    </p>
                  </div>
                  <div>{ruta.total ? <BarraNiveles ruta={ruta} /> : null}</div>
                  <div className="md:text-right">
                    <strong className="titular block text-[28px] font-normal leading-[1.1] tabular-nums text-tinta">
                      {ruta.completados} de {ruta.total}
                    </strong>
                    <span className="text-[13px] text-tinta-3">ejercicios completados</span>
                  </div>
                </Link>
              </m.li>
            );
          })}
        </ul>
      )}
    </Pagina>
  );
}
