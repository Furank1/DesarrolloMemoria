import {
  Dificultad,
  ETIQUETA_DIFICULTAD,
  huecoAlAgregar,
  huecoEnRuta,
  type EjercicioEnRuta,
  type EjercicioResumen,
  type GrupoDetalle as Grupo,
} from "@der/shared";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, mensajeDe } from "../../../api/cliente";
import { avisar } from "../../../componentes/Avisos";
import { Dialogo } from "../../../componentes/Dialogo";
import { Boton } from "../../../componentes/Formulario";
import { MarcasDificultad } from "../../../componentes/MarcasDificultad";
import { SeleccionMultiple, type SeccionSeleccion } from "../../../componentes/SeleccionMultiple";
import { filaAnimada } from "../../../movimiento";
import { plural } from "../../../utilidades/texto";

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
  const [agregando, setAgregando] = useState(false);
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

  // Publicados que aún no están en la ruta, por nivel y por título.
  const candidatos = useMemo((): SeccionSeleccion[] => {
    const libres = publicados.filter((e) => !enRuta.has(e.id)).sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));
    return Dificultad.options
      .map((nivel) => ({
        titulo: <MarcasDificultad nivel={nivel} />,
        etiqueta: `Nivel ${ETIQUETA_DIFICULTAD[nivel]}`,
        opciones: libres
          .filter((e) => e.dificultad === nivel)
          .map((e) => ({
            id: e.id,
            titulo: e.titulo,
            detalle: e.grupos ? `En ${plural(e.grupos, "otro grupo", "otros grupos")}` : undefined,
            buscable: e.titulo,
          })),
      }))
      .filter((sec) => sec.opciones.length > 0);
  }, [publicados, enRuta]);

  const nivelDe = useMemo(() => new Map(publicados.map((e) => [e.id, e.dificultad!])), [publicados]);

  /** La misma regla que aplica el servidor, sobre la ruta que resultaría de agregar lo elegido. */
  const bloqueo = useCallback(
    (ids: number[]) => {
      const hueco = huecoAlAgregar(conteo, ids.map((id) => nivelDe.get(id)!));
      return hueco ? `Así el nivel ${ETIQUETA_DIFICULTAD[hueco]} quedaría vacío entre otros dos. Elige también un ejercicio de ese nivel.` : null;
    },
    [conteo, nivelDe],
  );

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

  /** HU-15. Asigna los elegidos en una sola petición: entran todos o ninguno. */
  async function asignar(ids: number[]): Promise<string | null> {
    try {
      const r = await api<{ grupo: Grupo }>(`/grupos/${grupo.id}/ruta`, { metodo: "POST", cuerpo: { ejercicioIds: ids } });
      onCambio(r.grupo);
      setAgregando(false);
      const titulo = ids.length === 1 ? publicados.find((e) => e.id === ids[0])?.titulo : null;
      avisar.exito(titulo ? `«${titulo}» se agregó a la ruta.` : `Se agregaron ${ids.length} ejercicios a la ruta.`);
      return null;
    } catch (err) {
      return mensajeDe(err, "No se pudieron agregar los ejercicios.");
    }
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
  const cerrarAgregar = useCallback(() => setAgregando(false), []);

  return (
    <section aria-labelledby="titulo-ruta">
      {/* La pestaña ya lo dice; el título queda para los lectores de pantalla. */}
      <h2 id="titulo-ruta" className="sr-only">
        Ruta de ejercicios
      </h2>
      {/* Como en Integrantes: el contexto a la izquierda y la acción de agregar a la derecha. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[640px] text-[14px] text-tinta-2">
          Los estudiantes recorren los niveles en orden: el primero está siempre disponible y cada uno se habilita al completar el anterior.
        </p>
        <Boton variante="normal" onClick={() => setAgregando(true)}>
          <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          Agregar ejercicios
        </Boton>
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

      {agregando ? (
        <SeleccionMultiple
          titulo="Agregar ejercicios"
          descripcion="Elige ejercicios publicados. Cada uno entra al final de su nivel; el orden se ajusta después."
          etiquetaFiltro="Filtrar por título"
          secciones={candidatos}
          vacio="Todos los ejercicios publicados ya están en la ruta. Publica otro desde Ejercicios para agregarlo."
          textoConfirmar={(n) => (n === 0 ? "Agregar" : n === 1 ? "Agregar 1 ejercicio" : `Agregar ${n} ejercicios`)}
          bloqueo={bloqueo}
          onConfirmar={asignar}
          onCerrar={cerrarAgregar}
        />
      ) : null}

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
