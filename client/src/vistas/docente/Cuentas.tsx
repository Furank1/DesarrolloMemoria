import type { CuentaEliminada, CuentaEstudiante, EstadoCuenta, ImpactoEliminacion } from "@der/shared";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, mensajeDe } from "../../api/cliente";
import { FilasEsqueleto } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { Aviso, Boton, Seleccion } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { filaAnimada } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";

type Filtro = "todas" | EstadoCuenta;

function plural(n: number, singular: string, pluralTexto: string): string {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

/** HU-05 */
export function CuentasDocente() {
  const [cuentas, setCuentas] = useState<CuentaEstudiante[] | null>(null);
  const [eliminadas, setEliminadas] = useState<CuentaEliminada[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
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
        (filtro === "todas" || c.estado === filtro) &&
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

  return (
    <Pagina titulo="Cuentas de estudiante" bajada="Desactiva, reactiva o elimina las cuentas con acceso a la plataforma.">
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Buscar por nombre o correo"
          placeholder="Buscar por nombre o correo"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="w-full max-w-[340px] h-9 rounded-md border border-linea-2 bg-superficie px-3 text-[14px] outline-none transition placeholder:text-tinta-3 hover:border-tinta-3/60 focus:border-acento focus:ring-[3px] focus:ring-acento-suave"
        />
        <Seleccion
          aria-label="Filtrar por estado"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as Filtro)}
        >
          <option value="todas">Todas</option>
          <option value="activa">Activas</option>
          <option value="desactivada">Desactivadas</option>
        </Seleccion>
        {cuentas ? <span className="text-[13px] text-tinta-3">{plural(visibles.length, "cuenta", "cuentas")}</span> : null}
      </div>

      <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <thead className="text-[12px] text-tinta-3">
            <tr>
              <th className="px-5 pb-3 pt-4 font-medium">Nombre</th>
              <th className="px-5 pb-3 pt-4 font-medium">Correo</th>
              <th className="px-5 pb-3 pt-4 font-medium">Grupos</th>
              <th className="px-5 pb-3 pt-4 font-medium">Estado</th>
              <th className="px-5 pb-3 pt-4 font-medium">Registro</th>
              <th className="px-5 pb-3 pt-4 font-medium">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {cuentas === null ? (
              <FilasEsqueleto columnas={6} />
            ) : cuentas.length === 0 ? (
              <FilaMensaje>Todavía no hay cuentas de estudiante registradas.</FilaMensaje>
            ) : visibles.length === 0 ? (
              <FilaMensaje>Ninguna cuenta coincide con la búsqueda.</FilaMensaje>
            ) : (
              visibles.map((c, i) => (
                <m.tr key={c.id} layout="position" {...filaAnimada(i)} className="border-t border-linea transition-colors hover:bg-superficie-2/45">
                  <td className="px-5 py-3.5 font-medium">{c.nombre}</td>
                  <td className="px-5 py-3.5 text-tinta-2">{c.correo}</td>
                  <td className="px-5 py-3.5">
                    {c.grupos.length ? (
                      <div className="flex flex-wrap gap-1">
                        {c.grupos.map((g) => (
                          <span key={g.id} className="rounded-full bg-superficie-2 px-2.5 py-[3px] text-[12px] text-tinta-2">
                            {g.nombre}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-tinta-3">Sin grupo</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    {c.estado === "activa" ? (
                      <span className="rounded-full bg-ok-suave px-2.5 py-[3px] text-[12px] font-medium text-ok">Activa</span>
                    ) : (
                      <>
                        <span className="rounded-full bg-superficie-2 px-2.5 py-[3px] text-[12px] font-medium text-tinta-2">Desactivada</span>
                        {c.desactivadoEn ? <div className="mt-1 text-xs text-tinta-3">desde el {formatearFecha(c.desactivadoEn)}</div> : null}
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-tinta-2">{formatearFecha(c.creadoEn)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      {c.estado === "activa" ? (
                        <Boton variante="normal" onClick={() => setADesactivar(c)} aria-label={`Desactivar a ${c.nombre}`}>
                          Desactivar
                        </Boton>
                      ) : (
                        <Boton variante="normal" onClick={() => void cambiarEstado(c, "activa")} aria-label={`Reactivar a ${c.nombre}`}>
                          Reactivar
                        </Boton>
                      )}
                      <Boton variante="peligroSilencioso" onClick={() => setAEliminar(c)} aria-label={`Eliminar a ${c.nombre}`}>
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

      {eliminadas.length ? (
        <details className="mt-6 max-w-[900px]">
          <summary className="cursor-pointer text-[13px] font-medium text-tinta-2 hover:text-tinta">Cuentas eliminadas ({eliminadas.length})</summary>
          <ul className="mt-2 rounded-lg border border-linea bg-superficie text-[13.5px] shadow-hoja">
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

function FilaMensaje({ children }: { children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={6} className="px-5 py-12 text-center text-tinta-3">
        {children}
      </td>
    </tr>
  );
}

function DialogoEliminar({ cuenta, onCerrar, onEliminada }: { cuenta: CuentaEstudiante; onCerrar: () => void; onEliminada: () => Promise<void> }) {
  const [impacto, setImpacto] = useState<ImpactoEliminacion | null>(null);
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);

  useEffect(() => {
    api<ImpactoEliminacion>(`/cuentas/${cuenta.id}/impacto`)
      .then(setImpacto)
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudo calcular qué datos se perderían.")));
  }, [cuenta.id]);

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
      {error ? <Aviso>{error}</Aviso> : null}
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
