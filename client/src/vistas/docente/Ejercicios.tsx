import {
  ETIQUETA_DIFICULTAD,
  TituloEjercicio,
  type Dificultad,
  type Ejercicio,
  type EjercicioResumen,
  type EstadoEjercicio,
  type ImpactoEjercicio,
} from "@der/shared";
import { Plus, Search, Trash2 } from "lucide-react";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ErrorDeApi, mensajeDe } from "../../api/cliente";
import { useCarga } from "../../api/useCarga";
import { FilasEsqueleto } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Aviso, Boton, Campo, clasesCampo, Seleccion } from "../../componentes/Formulario";
import { MarcasDificultad } from "../../componentes/MarcasDificultad";
import { Pista } from "../../componentes/Pista";
import { Segmentos } from "../../componentes/Segmentos";
import { Pagina } from "../../componentes/Shell";
import { FilaMensaje } from "../../componentes/Tabla";
import { useCrearDesdeRuta } from "../../utilidades/rutas";
import { filaAnimada } from "../../movimiento";
import { fechaCorta } from "../../utilidades/fechas";
import { precargar } from "../../vistasDiferidas";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { plural } from "../../utilidades/texto";

type FiltroDificultad = "todas" | Dificultad | "sin";
type FiltroEstado = "todos" | EstadoEjercicio;

/** HU-12. Listado de ejercicios del docente, con búsqueda, filtros y publicación. */
export function EjerciciosDocente() {
  const [ejercicios, setEjercicios] = useState<EjercicioResumen[] | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [dificultad, setDificultad] = useState<FiltroDificultad>("todas");
  // El inicio puede llegar con ?estado=borrador para mostrar lo que falta publicar.
  const [parametros] = useSearchParams();
  const [estado, setEstado] = useState<FiltroEstado>(() => (parametros.get("estado") === "borrador" ? "borrador" : "todos"));
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [creando, setCreando] = useState(false);
  const abrirCreacion = useCallback(() => setCreando(true), []);
  useCrearDesdeRuta(abrirCreacion);
  const [aEliminar, setAEliminar] = useState<EjercicioResumen | null>(null);
  const abrirConTransicion = useNavegarConTransicion();

  const cargar = useCallback(async () => {
    try {
      setEjercicios((await api<{ ejercicios: EjercicioResumen[] }>("/ejercicios")).ejercicios);
    } catch (err) {
      setEjercicios([]);
      setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudo cargar el listado de ejercicios.") });
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return (ejercicios ?? []).filter(
      (e) =>
        (dificultad === "todas" || (dificultad === "sin" ? e.dificultad === null : e.dificultad === dificultad)) &&
        (estado === "todos" || e.estado === estado) &&
        (!texto || e.titulo.toLowerCase().includes(texto)),
    );
  }, [ejercicios, busqueda, dificultad, estado]);

  /** Publicar o despublicar: la fila cambia al instante y vuelve atrás si el servidor lo rechaza. */
  async function cambiarEstado(e: EjercicioResumen, nuevo: EstadoEjercicio) {
    const fijar = (estado: EstadoEjercicio) => setEjercicios((lista) => lista?.map((x) => (x.id === e.id ? { ...x, estado } : x)) ?? lista);
    setAviso(null);
    fijar(nuevo);
    try {
      await api(`/ejercicios/${e.id}/estado`, { metodo: "PATCH", cuerpo: { estado: nuevo } });
      avisar.exito(nuevo === "publicado" ? `«${e.titulo}» quedó publicado.` : `«${e.titulo}» volvió a borrador.`);
    } catch (err) {
      fijar(e.estado);
      // Si falta algo para publicar, se dice qué.
      const faltas = err instanceof ErrorDeApi ? Object.values(err.campos) : [];
      setAviso({ tipo: "error", texto: [mensajeDe(err, "No se pudo cambiar el estado del ejercicio."), ...faltas].join(" ") });
    }
  }

  const cerrarCrear = useCallback(() => setCreando(false), []);
  const cerrarEliminar = useCallback(() => setAEliminar(null), []);

  const cuenta = (e: FiltroEstado) => (ejercicios ?? []).filter((x) => e === "todos" || x.estado === e).length;

  return (
    <Pagina
      titulo="Ejercicios"
      bajada="Para publicar un ejercicio necesitas su minimundo, su dificultad y un diagrama de referencia, que los estudiantes nunca ven."
      acciones={
        <Boton onClick={() => setCreando(true)}>
          <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
          Nuevo ejercicio
        </Boton>
      }
    >
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] max-w-[340px] flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.6} />
          <input
            type="search"
            aria-label="Buscar por título"
            placeholder="Buscar por título"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className={`${clasesCampo()} !h-[38px] !pl-9 !text-[14px]`}
          />
        </div>
        <Segmentos
          etiqueta="Filtrar por estado"
          id="estado-ejercicios"
          valor={estado}
          onCambio={setEstado}
          opciones={(
            [
              ["todos", "Todos"],
              ["publicado", "Publicados"],
              ["borrador", "Borradores"],
            ] as const
          ).map(([valor, texto]) => ({ valor, texto: ejercicios ? `${texto} ${cuenta(valor)}` : texto }))}
        />
        <Seleccion aria-label="Filtrar por dificultad" value={dificultad} onChange={(e) => setDificultad(e.target.value as FiltroDificultad)} className="!h-[38px] !text-[14px]">
          <option value="todas">Cualquier dificultad</option>
          {(Object.keys(ETIQUETA_DIFICULTAD) as Dificultad[]).map((d) => (
            <option key={d} value={d}>
              {ETIQUETA_DIFICULTAD[d]}
            </option>
          ))}
          <option value="sin">Sin dificultad</option>
        </Seleccion>
      </div>

      <div className="overflow-x-auto overflow-y-hidden rounded-xl border border-linea bg-superficie">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-b border-linea">
              <th className="px-5 py-3.5">Ejercicio</th>
              <th className="px-5 py-3.5">Dificultad</th>
              <th className="px-5 py-3.5">Estado</th>
              <th className="hidden px-5 py-3.5 md:table-cell">En rutas</th>
              <th className="hidden px-5 py-3.5 md:table-cell">Actualizado</th>
              <th className="px-5 py-3.5">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ejercicios === null ? (
              <FilasEsqueleto columnas={6} />
            ) : ejercicios.length === 0 ? (
              <FilaMensaje columnas={6}>Todavía no hay ejercicios. Crea el primero con «Nuevo ejercicio».</FilaMensaje>
            ) : visibles.length === 0 ? (
              <FilaMensaje columnas={6}>Ningún ejercicio coincide con la búsqueda.</FilaMensaje>
            ) : (
              visibles.map((e, i) => (
                <m.tr key={e.id} layout="position" {...filaAnimada(i)} className="border-t border-linea text-tinta-2 transition-colors first:border-t-0 hover:bg-superficie-2">
                  <td className="px-5 py-4">
                    <Link
                      to={`/docente/ejercicios/${e.id}`}
                      onClick={(ev) => abrirConTransicion(ev, `/docente/ejercicios/${e.id}`, { state: { titulo: e.titulo } })}
                      onMouseEnter={() => precargar("/docente/ejercicios/1")}
                      onFocus={() => precargar("/docente/ejercicios/1")}
                      style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }}
                      className="block text-[16px] font-semibold text-tinta transition-colors hover:text-acento"
                    >
                      {e.titulo}
                    </Link>
                    <span className="text-tinta-3">{e.soluciones ? plural(e.soluciones, "solución de estudiantes", "soluciones de estudiantes") : "Sin soluciones todavía"}</span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4">{e.dificultad ? <MarcasDificultad nivel={e.dificultad} /> : <span className="text-tinta-3">Sin indicar</span>}</td>
                  <td className="px-5 py-4">
                    {e.estado === "publicado" ? <Etiqueta tono="acento">Publicado</Etiqueta> : <Etiqueta tono="aviso">Borrador</Etiqueta>}
                  </td>
                  <td className="hidden whitespace-nowrap px-5 py-4 md:table-cell">{e.grupos ? plural(e.grupos, "grupo", "grupos") : "Ninguno"}</td>
                  <td className="hidden whitespace-nowrap px-5 py-4 md:table-cell">{fechaCorta(e.actualizadoEn)}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1">
                      {e.estado === "borrador" ? (
                        <button type="button" onClick={() => void cambiarEstado(e, "publicado")} aria-label={`Publicar ${e.titulo}`} className="rounded-md px-2 py-1 text-[14px] font-semibold text-acento hover:bg-acento-suave">
                          Publicar
                        </button>
                      ) : (
                        <button type="button" onClick={() => void cambiarEstado(e, "borrador")} aria-label={`Despublicar ${e.titulo}`} className="rounded-md px-2 py-1 text-[14px] font-semibold text-tinta-3 hover:bg-superficie-3 hover:text-tinta">
                          Despublicar
                        </button>
                      )}
                      <Pista texto="Eliminar">
                        <button type="button" onClick={() => setAEliminar(e)} aria-label={`Eliminar ${e.titulo}`} className="grid h-8 w-8 place-items-center rounded-md text-tinta-3 hover:bg-error-suave hover:text-error">
                          <Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.7} />
                        </button>
                      </Pista>
                    </div>
                  </td>
                </m.tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {creando ? <DialogoCrear onCerrar={cerrarCrear} /> : null}
      {aEliminar ? (
        <DialogoEliminar
          ejercicio={aEliminar}
          onCerrar={cerrarEliminar}
          onEliminado={async () => {
            setAEliminar(null);
            avisar.exito(`Se eliminó «${aEliminar.titulo}».`);
            await cargar();
          }}
        />
      ) : null}
    </Pagina>
  );
}

function DialogoCrear({ onCerrar }: { onCerrar: () => void }) {
  const navegar = useNavigate();
  const [titulo, setTitulo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const t = TituloEjercicio.safeParse(titulo);
    if (!t.success) {
      setError(t.error.issues[0]!.message);
      return;
    }
    setEnviando(true);
    try {
      const { ejercicio } = await api<{ ejercicio: Ejercicio }>("/ejercicios", { metodo: "POST", cuerpo: { titulo: t.data } });
      navegar(`/docente/ejercicios/${ejercicio.id}`, { state: { titulo: ejercicio.titulo } });
    } catch (err) {
      setError(mensajeDe(err, "No se pudo crear el ejercicio."));
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      titulo="Nuevo ejercicio"
      onCerrar={onCerrar}
      acciones={
        <>
          <Boton variante="normal" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="crear-ejercicio" disabled={enviando}>
            {enviando ? "Creando…" : "Crear y editar"}
          </Boton>
        </>
      }
    >
      <form id="crear-ejercicio" onSubmit={(e) => void crear(e)} noValidate>
        <Campo
          etiqueta="Título"
          name="titulo"
          autoFocus
          maxLength={120}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          error={error ?? undefined}
          ayuda="Se crea como borrador. El minimundo, la dificultad y el diagrama de referencia se completan en el editor."
        />
      </form>
    </Dialogo>
  );
}

function DialogoEliminar({ ejercicio, onCerrar, onEliminado }: { ejercicio: EjercicioResumen; onCerrar: () => void; onEliminado: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const carga = useCarga<ImpactoEjercicio>(`/ejercicios/${ejercicio.id}/impacto`, { mensajeError: "No se pudo calcular qué se perdería." });
  const impacto = carga.datos;

  async function eliminar() {
    setEliminando(true);
    try {
      await api<void>(`/ejercicios/${ejercicio.id}`, { metodo: "DELETE" });
      await onEliminado();
    } catch (err) {
      setError(mensajeDe(err, "No se pudo eliminar el ejercicio."));
      setEliminando(false);
    }
  }

  const asociado = impacto && (impacto.grupos > 0 || impacto.soluciones > 0);

  return (
    <Dialogo
      titulo={`Eliminar «${ejercicio.titulo}»`}
      onCerrar={onCerrar}
      acciones={
        <>
          <Boton variante="normal" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton variante="peligro" disabled={!impacto || eliminando} onClick={() => void eliminar()}>
            {eliminando ? "Eliminando…" : "Eliminar"}
          </Boton>
        </>
      }
    >
      {error ?? carga.error ? <Aviso>{error ?? carga.error}</Aviso> : null}
      {!impacto ? (
        <p>Revisando qué está asociado a este ejercicio…</p>
      ) : asociado ? (
        <div className="rounded-md bg-error-suave px-3.5 py-3 text-error">
          <p className="font-semibold">Este ejercicio ya está en uso.</p>
          <p className="mt-1">
            Está asignado a {plural(impacto.grupos, "grupo", "grupos")} y tiene {plural(impacto.soluciones, "solución", "soluciones")} de estudiantes
            {impacto.retroalimentaciones > 0 ? ` con ${plural(impacto.retroalimentaciones, "retroalimentación", "retroalimentaciones")}` : ""}. Al eliminarlo se
            borran también esas soluciones y sus retroalimentaciones.
          </p>
        </div>
      ) : (
        <p>El ejercicio no está asignado a ningún grupo ni tiene soluciones. Se borrará de forma definitiva.</p>
      )}
      {asociado && ejercicio.estado === "publicado" ? <p className="mt-3">Si solo quieres retirarlo de la vista de los estudiantes, despublícalo en su lugar.</p> : null}
    </Dialogo>
  );
}
