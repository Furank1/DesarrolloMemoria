import {
  ETIQUETA_DIFICULTAD,
  huecoEnRuta,
  type Dificultad,
  type EjercicioEnRuta,
  type EjercicioResumen,
  type GrupoDetalle as Grupo,
} from "@der/shared";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, mensajeDe } from "../../../api/cliente";
import { avisar } from "../../../componentes/Avisos";
import { Dialogo } from "../../../componentes/Dialogo";
import { Boton, clasesCampo } from "../../../componentes/Formulario";
import { filaAnimada } from "../../../movimiento";
import { plural } from "../../../utilidades/texto";

/** Cuántos ejercicios se sugieren como máximo al buscar. */
const MAX_SUGERENCIAS = 8;

function cantidades(grupo: Grupo): Record<Dificultad, number> {
  return Object.fromEntries(grupo.ruta.map((n) => [n.nivel, n.ejercicios.length])) as Record<Dificultad, number>;
}

interface Props {
  grupo: Grupo;
  onCambio: (grupo: Grupo) => void;
  onError: (texto: string) => void;
}

/**
 * HU-15. Ruta de ejercicios del grupo: los publicados que el docente asigna,
 * agrupados por nivel (la dificultad de cada uno) y en el orden que él fija.
 * Las acciones que dejarían un nivel vacío entre otros dos se deshabilitan y
 * se explica por qué; el servidor aplica la misma regla.
 */
export function RutaGrupo({ grupo, onCambio, onError }: Props) {
  const [publicados, setPublicados] = useState<EjercicioResumen[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [quitando, setQuitando] = useState<EjercicioEnRuta | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    api<{ ejercicios: EjercicioResumen[] }>("/ejercicios")
      .then((r) => setPublicados(r.ejercicios.filter((e) => e.estado === "publicado")))
      .catch(() => setPublicados([]));
  }, []);

  const conteo = useMemo(() => cantidades(grupo), [grupo]);
  const enRuta = useMemo(() => new Set(grupo.ruta.flatMap((n) => n.ejercicios.map((e) => e.id))), [grupo]);

  /** Nivel que quedaría vacío entre otros dos si la ruta cambia así; null si no hay problema. */
  const huecoSi = useCallback((nivel: Dificultad, cambio: 1 | -1) => huecoEnRuta({ ...conteo, [nivel]: conteo[nivel] + cambio }), [conteo]);

  const sugerencias = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return [];
    return publicados.filter((e) => !enRuta.has(e.id) && e.titulo.toLowerCase().includes(texto)).slice(0, MAX_SUGERENCIAS);
  }, [busqueda, publicados, enRuta]);

  async function enviar(ruta: string, opciones: Parameters<typeof api>[1], exito?: string) {
    if (ocupado) return;
    setOcupado(true);
    try {
      const r = await api<{ grupo: Grupo }>(ruta, opciones);
      onCambio(r.grupo);
      if (exito) avisar.exito(exito);
    } catch (err) {
      onError(mensajeDe(err, "No se pudo actualizar la ruta."));
    } finally {
      setOcupado(false);
    }
  }

  function asignar(e: EjercicioResumen) {
    void enviar(`/grupos/${grupo.id}/ruta`, { metodo: "POST", cuerpo: { ejercicioId: e.id } }, `«${e.titulo}» se agregó a la ruta.`);
  }

  function mover(nivel: Dificultad, ids: number[], desde: number, hacia: number) {
    const orden = [...ids];
    const [movido] = orden.splice(desde, 1);
    orden.splice(hacia, 0, movido!);
    void enviar(`/grupos/${grupo.id}/ruta/orden`, { metodo: "PUT", cuerpo: { nivel, ejercicios: orden } });
  }

  function quitar(e: EjercicioEnRuta) {
    setQuitando(null);
    void enviar(`/grupos/${grupo.id}/ruta/${e.id}`, { metodo: "DELETE" }, `«${e.titulo}» salió de la ruta.`);
  }

  const cerrarQuitar = useCallback(() => setQuitando(null), []);

  return (
    <section aria-labelledby="titulo-ruta">
      {/* La pestaña ya lo dice; el título queda para los lectores de pantalla. */}
      <h2 id="titulo-ruta" className="sr-only">
        Ruta de ejercicios
      </h2>
      <p className="mb-4 max-w-[640px] text-[14px] text-tinta-2">
        Los estudiantes recorren los niveles en orden: el primero está siempre disponible y cada uno se habilita al completar el anterior.
      </p>

      <div className="relative mb-4 max-w-[480px]">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.6} />
          <input
            type="search"
            aria-label="Buscar ejercicios publicados para asignar"
            placeholder="Buscar ejercicios publicados para asignarlos"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className={`${clasesCampo()} !h-[38px] !pl-9 !text-[14px]`}
          />
        </div>
        {busqueda.trim() ? (
          <ul aria-label="Ejercicios encontrados" className="mt-1.5 rounded-lg border border-linea bg-superficie text-[13.5px] shadow-suave">
            {sugerencias.length === 0 ? (
              <li className="px-4 py-3 text-tinta-3">Ningún ejercicio publicado fuera de la ruta coincide con la búsqueda.</li>
            ) : (
              sugerencias.map((e) => {
                // Un ejercicio publicado siempre tiene dificultad.
                const nivel = e.dificultad!;
                const hueco = huecoSi(nivel, 1);
                return (
                  <li key={e.id} className="flex items-center justify-between gap-3 border-t border-linea px-4 py-2 first:border-t-0">
                    <span>
                      <span className="font-medium">{e.titulo}</span> <span className="text-tinta-3">{ETIQUETA_DIFICULTAD[nivel]}</span>
                      {hueco ? <span className="block text-[12.5px] text-tinta-3">Agrega antes un ejercicio de nivel {ETIQUETA_DIFICULTAD[hueco]}.</span> : null}
                    </span>
                    <Boton
                      variante="normal"
                      onClick={() => asignar(e)}
                      disabled={!!hueco || ocupado}
                      aria-label={`Asignar «${e.titulo}»`}
                      className="!px-2.5 !py-1 !text-[12.5px]"
                    >
                      Asignar
                    </Boton>
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </div>

      <ol className="grid gap-4 lg:grid-cols-3">
        {grupo.ruta.map(({ nivel, ejercicios }, posicion) => {
          const ids = ejercicios.map((e) => e.id);
          const huecoAlQuitar = huecoSi(nivel, -1);
          return (
            <li key={nivel} aria-label={`Nivel ${ETIQUETA_DIFICULTAD[nivel]}`} className="rounded-xl border border-linea bg-superficie">
              <div className="flex items-baseline justify-between gap-3 border-b border-linea px-4 py-3">
                <h3 className="text-[14px] font-semibold text-tinta">
                  <span className="mr-1.5 text-tinta-3">{posicion + 1}.</span>
                  {ETIQUETA_DIFICULTAD[nivel]}
                </h3>
                <span className="text-[12.5px] text-tinta-3">{plural(ejercicios.length, "ejercicio", "ejercicios")}</span>
              </div>
              {ejercicios.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-tinta-3">Sin ejercicios en este nivel.</p>
              ) : (
                <ul>
                  {ejercicios.map((e, i) => (
                    <m.li key={e.id} layout="position" {...filaAnimada(i)} className="flex items-center gap-2 border-t border-linea px-3 py-2 first:border-t-0">
                      <span className="w-5 shrink-0 text-right text-[12.5px] text-tinta-3">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">{e.titulo}</span>
                        {e.soluciones ? <span className="block text-[12px] text-tinta-3">{plural(e.soluciones, "solución", "soluciones")}</span> : null}
                      </span>
                      <span className="flex shrink-0 items-center">
                        <Boton
                          variante="silencioso"
                          className="!h-7 !px-1.5"
                          aria-label={`Subir «${e.titulo}»`}
                          disabled={i === 0 || ocupado}
                          onClick={() => mover(nivel, ids, i, i - 1)}
                        >
                          <ChevronUp aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                        </Boton>
                        <Boton
                          variante="silencioso"
                          className="!h-7 !px-1.5"
                          aria-label={`Bajar «${e.titulo}»`}
                          disabled={i === ejercicios.length - 1 || ocupado}
                          onClick={() => mover(nivel, ids, i, i + 1)}
                        >
                          <ChevronDown aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                        </Boton>
                        <Boton
                          variante="peligroSilencioso"
                          className="!h-7 !px-2 !text-[12.5px]"
                          aria-label={`Quitar «${e.titulo}» de la ruta`}
                          disabled={!!huecoAlQuitar || ocupado}
                          onClick={() => (e.soluciones ? setQuitando(e) : quitar(e))}
                        >
                          Quitar
                        </Boton>
                      </span>
                    </m.li>
                  ))}
                </ul>
              )}
              {huecoAlQuitar && ejercicios.length ? (
                <p className="border-t border-linea px-4 py-2.5 text-[12.5px] text-tinta-3">
                  Es el único ejercicio entre otros dos niveles: el nivel no puede quedar vacío.
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>

      {quitando ? (
        <Dialogo
          titulo={`Quitar «${quitando.titulo}» de la ruta`}
          onCerrar={cerrarQuitar}
          acciones={
            <>
              <Boton variante="normal" onClick={cerrarQuitar}>
                Cancelar
              </Boton>
              <Boton variante="peligro" onClick={() => quitar(quitando)}>
                Quitar de la ruta
              </Boton>
            </>
          }
        >
          <p>
            {plural(quitando.soluciones, "integrante ya tiene", "integrantes ya tienen")} una solución de este ejercicio. Dejará de aparecer en la ruta del grupo y ya no podrán
            abrirla desde aquí.
          </p>
          <p className="mt-2">Las soluciones y sus retroalimentaciones se conservan.</p>
        </Dialogo>
      ) : null}
    </section>
  );
}
