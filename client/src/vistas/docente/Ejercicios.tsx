import {
  ETIQUETA_DIFICULTAD,
  TituloEjercicio,
  type Dificultad,
  type Ejercicio,
  type EjercicioResumen,
  type EstadoEjercicio,
  type ImpactoEjercicio,
} from "@der/shared";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ErrorDeApi, mensajeDe } from "../../api/cliente";
import { useCarga } from "../../api/useCarga";
import { FilasEsqueleto } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Aviso, Boton, Campo, Seleccion } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { FilaMensaje } from "../../componentes/Tabla";
import { useCrearDesdeRuta } from "../../utilidades/rutas";
import { filaAnimada } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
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

  return (
    <Pagina
      titulo="Ejercicios"
      bajada="Minimundos con su diagrama de referencia. Solo los publicados quedan disponibles para los estudiantes."
      acciones={<Boton onClick={() => setCreando(true)}>Nuevo ejercicio</Boton>}
    >
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Buscar por título"
          placeholder="Buscar por título"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="w-full max-w-[340px] h-9 rounded-md border border-linea-2 bg-superficie px-3 text-[14px] outline-none transition placeholder:text-tinta-3 hover:border-tinta-3/60 focus:border-acento focus:ring-[3px] focus:ring-acento-suave"
        />
        <Seleccion aria-label="Filtrar por dificultad" value={dificultad} onChange={(e) => setDificultad(e.target.value as FiltroDificultad)}>
          <option value="todas">Toda dificultad</option>
          {(Object.keys(ETIQUETA_DIFICULTAD) as Dificultad[]).map((d) => (
            <option key={d} value={d}>
              {ETIQUETA_DIFICULTAD[d]}
            </option>
          ))}
          <option value="sin">Sin dificultad</option>
        </Seleccion>
        <Seleccion aria-label="Filtrar por estado" value={estado} onChange={(e) => setEstado(e.target.value as FiltroEstado)}>
          <option value="todos">Todos los estados</option>
          <option value="borrador">Borradores</option>
          <option value="publicado">Publicados</option>
        </Seleccion>
        {ejercicios ? <span className="text-[13px] text-tinta-3">{plural(visibles.length, "ejercicio", "ejercicios")}</span> : null}
      </div>

      <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <thead className="text-[12px] text-tinta-3">
            <tr>
              <th className="px-5 pb-3 pt-4 font-medium">Título</th>
              <th className="px-5 pb-3 pt-4 font-medium">Dificultad</th>
              <th className="px-5 pb-3 pt-4 font-medium">Estado</th>
              <th className="px-5 pb-3 pt-4 font-medium">Grupos</th>
              <th className="px-5 pb-3 pt-4 font-medium">Soluciones</th>
              <th className="px-5 pb-3 pt-4 font-medium">Última edición</th>
              <th className="px-5 pb-3 pt-4 font-medium">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ejercicios === null ? (
              <FilasEsqueleto columnas={7} />
            ) : ejercicios.length === 0 ? (
              <FilaMensaje columnas={7}>Todavía no hay ejercicios. Crea el primero con «Nuevo ejercicio».</FilaMensaje>
            ) : visibles.length === 0 ? (
              <FilaMensaje columnas={7}>Ningún ejercicio coincide con la búsqueda.</FilaMensaje>
            ) : (
              visibles.map((e, i) => (
                <m.tr key={e.id} layout="position" {...filaAnimada(i)} className="border-t border-linea transition-colors hover:bg-superficie-2/45">
                  <td className="px-5 py-3.5 font-medium">
                    <Link
                      to={`/docente/ejercicios/${e.id}`}
                      onClick={(ev) => abrirConTransicion(ev, `/docente/ejercicios/${e.id}`, { state: { titulo: e.titulo } })}
                      onMouseEnter={() => precargar("/docente/ejercicios/1")}
                      onFocus={() => precargar("/docente/ejercicios/1")}
                      style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }}
                      className="hover:text-acento hover:underline"
                    >
                      {e.titulo}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5">{e.dificultad ? ETIQUETA_DIFICULTAD[e.dificultad] : <span className="text-tinta-3">Sin indicar</span>}</td>
                  <td className="px-5 py-3.5">
                    {e.estado === "publicado" ? <Etiqueta tono="ok">Publicado</Etiqueta> : <Etiqueta tono="aviso">Borrador</Etiqueta>}
                  </td>
                  <td className="px-5 py-3.5 tabular-nums text-tinta-2">{e.grupos}</td>
                  <td className="px-5 py-3.5 tabular-nums text-tinta-2">{e.soluciones}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-tinta-2">{formatearFecha(e.actualizadoEn)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      {e.estado === "borrador" ? (
                        <Boton variante="normal" onClick={() => void cambiarEstado(e, "publicado")} aria-label={`Publicar ${e.titulo}`}>
                          Publicar
                        </Boton>
                      ) : (
                        <Boton variante="normal" onClick={() => void cambiarEstado(e, "borrador")} aria-label={`Despublicar ${e.titulo}`}>
                          Despublicar
                        </Boton>
                      )}
                      <Boton variante="peligroSilencioso" onClick={() => setAEliminar(e)} aria-label={`Eliminar ${e.titulo}`}>
                        Eliminar
                      </Boton>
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
