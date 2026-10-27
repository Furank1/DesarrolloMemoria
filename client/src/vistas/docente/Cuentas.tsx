import type { CuentaEliminada, CuentaEstudiante, EstadoCuenta, ImpactoEliminacion } from "@der/shared";
import { Search, Trash2 } from "lucide-react";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { useCarga } from "../../api/useCarga";
import { FilasEsqueleto } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Aviso, Boton, clasesBoton, clasesCampo } from "../../componentes/Formulario";
import { Pista } from "../../componentes/Pista";
import { Segmentos } from "../../componentes/Segmentos";
import { Pagina } from "../../componentes/Shell";
import { FilaMensaje } from "../../componentes/Tabla";
import { filaAnimada } from "../../movimiento";
import { fechaCorta, formatearFecha } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";

type Filtro = "todas" | EstadoCuenta | "sin-grupo";

/** Sin grupo cuenta solo a los activos: a un desactivado no hay a qué grupo agregarlo. */
const coincide = (c: CuentaEstudiante, f: Filtro) => f === "todas" || (f === "sin-grupo" ? c.estado === "activa" && !c.grupos.length : c.estado === f);

const PALABRAS = ["Ningún", "Un", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez"];

/** HU-05 */
export function CuentasDocente() {
  const [cuentas, setCuentas] = useState<CuentaEstudiante[] | null>(null);
  const [eliminadas, setEliminadas] = useState<CuentaEliminada[]>([]);
  const [busqueda, setBusqueda] = useState("");
  // El inicio llega con ?filtro=sin-grupo para mostrar a quienes no ven ninguna ruta.
  const [parametros] = useSearchParams();
  const [filtro, setFiltro] = useState<Filtro>(() => (parametros.get("filtro") === "sin-grupo" ? "sin-grupo" : "todas"));
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [aDesactivar, setADesactivar] = useState<CuentaEstudiante | null>(null);
  const [aEliminar, setAEliminar] = useState<CuentaEstudiante | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [r1, r2] = await Promise.all([
        api<{ cuentas: CuentaEstudiante[] }>("/cuentas"),
        api<{ eliminadas: CuentaEliminada[] }>("/cuentas/eliminadas"),
      ]);
      setCuentas(r1.cuentas);
      setEliminadas(r2.eliminadas);
    } catch (err) {
      setCuentas([]);
      setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudo cargar el listado de cuentas.") });
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return (cuentas ?? []).filter(
      (c) =>
        coincide(c, filtro) &&
        (!texto || c.nombre.toLowerCase().includes(texto) || c.correo.toLowerCase().includes(texto)),
    );
  }, [cuentas, busqueda, filtro]);

  /** Activar o desactivar: la fila cambia al instante; luego se recargan los grupos, que el servidor ajusta. */
  async function cambiarEstado(cuenta: CuentaEstudiante, estado: EstadoCuenta) {
    const fijar = (e: EstadoCuenta) => setCuentas((lista) => lista?.map((c) => (c.id === cuenta.id ? { ...c, estado: e } : c)) ?? lista);
    setAviso(null);
    fijar(estado);
    try {
      await api(`/cuentas/${cuenta.id}/estado`, { metodo: "PATCH", cuerpo: { estado } });
      avisar.exito(estado === "activa" ? `Se reactivó la cuenta de ${cuenta.nombre}.` : `Se desactivó la cuenta de ${cuenta.nombre}.`);
      void cargar();
    } catch (err) {
      fijar(cuenta.estado);
      setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudo cambiar el estado de la cuenta.") });
    }
  }

  const cerrarDesactivar = useCallback(() => setADesactivar(null), []);
  const cerrarEliminar = useCallback(() => setAEliminar(null), []);

  const cuenta = (f: Filtro) => (cuentas ?? []).filter((c) => coincide(c, f)).length;
  const sinGrupo = cuenta("sin-grupo");

  return (
    <Pagina
      titulo="Cuentas de estudiante"
      bajada={
        sinGrupo
          ? `${sinGrupo === 1 ? "Un estudiante se registró y todavía no tiene" : `${PALABRAS[sinGrupo] ?? sinGrupo} estudiantes se registraron y todavía no tienen`} grupo. ${sinGrupo === 1 ? "Agrégalo" : "Agrégalos"} para que vea${sinGrupo === 1 ? "" : "n"} una ruta.`
          : "Desactiva, reactiva o elimina las cuentas con acceso a la plataforma."
      }
    >
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] max-w-[340px] flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.6} />
          <input
            type="search"
            aria-label="Buscar por nombre o correo"
            placeholder="Buscar por nombre o correo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className={`${clasesCampo()} !h-[38px] !pl-9 !text-[14px]`}
          />
        </div>
        <Segmentos
          etiqueta="Filtrar por estado"
          id="filtro-cuentas"
          valor={filtro}
          onCambio={setFiltro}
          opciones={(
            [
              ["todas", "Todas"],
              ["activa", "Activas"],
              ["desactivada", "Desactivadas"],
              ["sin-grupo", "Sin grupo"],
            ] as const
          ).map(([valor, texto]) => ({ valor, texto: cuentas ? `${texto} ${cuenta(valor)}` : texto }))}
        />
      </div>

      <div className="overflow-x-auto overflow-y-hidden rounded-xl border border-linea bg-superficie">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-b border-linea">
              <th className="px-5 py-3.5">Estudiante</th>
              <th className="hidden px-5 py-3.5 md:table-cell">Grupos</th>
              <th className="px-5 py-3.5">Estado</th>
              <th className="hidden px-5 py-3.5 md:table-cell">Registro</th>
              <th className="px-5 py-3.5">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {cuentas === null ? (
              <FilasEsqueleto columnas={5} />
            ) : cuentas.length === 0 ? (
              <FilaMensaje columnas={5}>Todavía no hay cuentas de estudiante registradas.</FilaMensaje>
            ) : visibles.length === 0 ? (
              <FilaMensaje columnas={5}>Ninguna cuenta coincide con la búsqueda.</FilaMensaje>
            ) : (
              visibles.map((c, i) => (
                <m.tr key={c.id} layout="position" {...filaAnimada(i)} className="border-t border-linea text-tinta-2 transition-colors first:border-t-0 hover:bg-superficie-2">
                  <td className="px-5 py-4">
                    <strong className="block text-[16px] font-semibold text-tinta">{c.nombre}</strong>
                    <span className="text-tinta-3">{c.correo}</span>
                    {/* En pantallas angostas la columna de grupos se oculta: los grupos van bajo el correo. */}
                    <span className="mt-1 block text-[13px] text-tinta-3 md:hidden">{c.grupos.length ? c.grupos.map((g) => g.nombre).join(", ") : "Sin grupo"}</span>
                  </td>
                  <td className="hidden px-5 py-4 md:table-cell">
                    {c.grupos.length === 0 ? (
                      "Sin grupo"
                    ) : (
                      <ul>
                        {c.grupos.map((g) => (
                          <li key={g.id}>{g.nombre}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    {c.estado === "activa" ? (
                      <Etiqueta tono="acento">Activa</Etiqueta>
                    ) : (
                      <>
                        <Etiqueta tono="neutro">Desactivada</Etiqueta>
                        {c.desactivadoEn ? <div className="mt-1 text-[13px] text-tinta-3">desde el {formatearFecha(c.desactivadoEn)}</div> : null}
                      </>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap px-5 py-4 md:table-cell">{fechaCorta(c.creadoEn)}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1">
                      {c.estado === "activa" && !c.grupos.length ? (
                        <Link to="/docente/grupos" className={`${clasesBoton("normal")} !h-9 !px-3.5`}>
                          Agregar a un grupo
                        </Link>
                      ) : null}
                      {c.estado === "activa" ? (
                        <button type="button" onClick={() => setADesactivar(c)} aria-label={`Desactivar a ${c.nombre}`} className="rounded-md px-2.5 py-1.5 text-[14px] font-semibold text-tinta-2 hover:bg-superficie-3 hover:text-tinta">
                          Desactivar
                        </button>
                      ) : (
                        <button type="button" onClick={() => void cambiarEstado(c, "activa")} aria-label={`Reactivar a ${c.nombre}`} className="rounded-md px-2.5 py-1.5 text-[14px] font-semibold text-acento hover:bg-acento-suave">
                          Reactivar
                        </button>
                      )}
                      <Pista texto="Eliminar">
                        <button type="button" onClick={() => setAEliminar(c)} aria-label={`Eliminar a ${c.nombre}`} className="grid h-8 w-8 place-items-center rounded-md text-tinta-3 hover:bg-error-suave hover:text-error">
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

      {eliminadas.length ? (
        <details className="mt-6 max-w-[900px]">
          <summary className="cursor-pointer text-[13px] font-medium text-tinta-2 hover:text-tinta">Cuentas eliminadas ({eliminadas.length})</summary>
          <ul className="mt-2 rounded-xl border border-linea bg-superficie text-[14px]">
            {eliminadas.map((e) => (
              <li key={e.id} className="flex flex-wrap gap-x-4 border-t border-linea px-4 py-2.5 first:border-t-0">
                <span className="font-medium">{e.nombre}</span>
                <span className="text-tinta-2">{e.correo}</span>
                <span className="ml-auto text-tinta-3">
                  Registrada el {formatearFecha(e.registradoEn)} · eliminada el {formatearFecha(e.eliminadoEn)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {aDesactivar ? (
        <Dialogo
          titulo={`Desactivar la cuenta de ${aDesactivar.nombre}`}
          onCerrar={cerrarDesactivar}
          acciones={
            <>
              <Boton variante="normal" onClick={cerrarDesactivar}>
                Cancelar
              </Boton>
              <Boton
                onClick={() => {
                  const cuenta = aDesactivar;
                  setADesactivar(null);
                  void cambiarEstado(cuenta, "desactivada");
                }}
              >
                Desactivar
              </Boton>
            </>
          }
        >
          <p>El estudiante no podrá iniciar sesión hasta que reactives la cuenta. Sus diagramas y retroalimentaciones se conservan.</p>
          <p className="mt-2">También sale de los grupos que integra, y al reactivarla no vuelve a ellos.</p>
        </Dialogo>
      ) : null}

      {aEliminar ? (
        <DialogoEliminar
          cuenta={aEliminar}
          onCerrar={cerrarEliminar}
          onEliminada={async () => {
            setAEliminar(null);
            avisar.exito(`Se eliminó la cuenta de ${aEliminar.nombre}.`);
            await cargar();
          }}
        />
      ) : null}
    </Pagina>
  );
}

function DialogoEliminar({ cuenta, onCerrar, onEliminada }: { cuenta: CuentaEstudiante; onCerrar: () => void; onEliminada: () => Promise<void> }) {
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const carga = useCarga<ImpactoEliminacion>(`/cuentas/${cuenta.id}/impacto`, { mensajeError: "No se pudo calcular qué datos se perderían." });
  const impacto = carga.datos;

  const coincide = confirmacion.trim().toLowerCase() === cuenta.correo.toLowerCase();

  async function eliminar() {
    setEliminando(true);
    setError(null);
    try {
      await api<void>(`/cuentas/${cuenta.id}`, { metodo: "DELETE" });
      await onEliminada();
    } catch (err) {
      setError(mensajeDe(err, "No se pudo eliminar la cuenta."));
      setEliminando(false);
    }
  }

  return (
    <Dialogo
      titulo={`Eliminar la cuenta de ${cuenta.nombre}`}
      onCerrar={onCerrar}
      acciones={
        <>
          <Boton variante="normal" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton variante="peligro" disabled={!coincide || !impacto || eliminando} onClick={() => void eliminar()}>
            {eliminando ? "Eliminando…" : "Eliminar definitivamente"}
          </Boton>
        </>
      }
    >
      {error ?? carga.error ? <Aviso>{error ?? carga.error}</Aviso> : null}
      <div className="mb-3 rounded-md bg-error-suave px-3.5 py-3 text-error">
        <p className="font-semibold">Esta acción no se puede deshacer.</p>
        {impacto ? (
          <p className="mt-1">
            Se borrarán {plural(impacto.diagramas, "diagrama", "diagramas")} y{" "}
            {plural(impacto.retroalimentaciones, "retroalimentación", "retroalimentaciones")}
            {impacto.grupos ? `, y la cuenta saldrá de ${plural(impacto.grupos, "grupo", "grupos")}` : ""}.
          </p>
        ) : (
          <p className="mt-1">Calculando qué datos se perderían…</p>
        )}
      </div>
      <p className="mb-3">Si solo quieres impedir el acceso y conservar su trabajo, desactiva la cuenta en su lugar.</p>
      <label htmlFor="confirmar-correo" className="mb-1.5 block text-[13px] font-medium text-tinta">
        Para confirmar, escribe el correo de la cuenta: <span className="font-mono text-tinta">{cuenta.correo}</span>
      </label>
      <input
        id="confirmar-correo"
        autoComplete="off"
        value={confirmacion}
        onChange={(e) => setConfirmacion(e.target.value)}
        className="w-full rounded-md border border-linea-2 bg-superficie px-3 py-[9px] text-tinta outline-none transition focus:border-error focus:ring-[3px] focus:ring-error-suave"
      />
    </Dialogo>
  );
}
