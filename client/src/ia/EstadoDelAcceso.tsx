import { PROVEEDORES, SIN_ACCESO, type AccesoIA } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { Activity, CircleCheck, KeyRound, Loader2, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, ErrorDeApi } from "../api/cliente";
import { avisar } from "../componentes/Avisos";
import { Dialogo } from "../componentes/Dialogo";
import { Etiqueta } from "../componentes/Etiqueta";
import { Boton } from "../componentes/Formulario";
import { ENTRADA, transicion } from "../movimiento";
import { formatearFecha } from "../utilidades/fechas";
import { useAccesoIA } from "./estado";
import { Monograma } from "./Monograma";

type Prueba = { ok: true; latenciaMs: number } | { ok: false; mensaje: string } | null;

/** HU-18. El acceso configurado: proveedor, modelo y clave enmascarada, con sus acciones. */
export function EstadoDelAcceso({
  acceso,
  onCambiarModelo,
  onReemplazar,
}: {
  acceso: AccesoIA;
  onCambiarModelo: () => void;
  onReemplazar: () => void;
}) {
  const fijar = useAccesoIA((s) => s.fijar);
  const [probando, setProbando] = useState(false);
  const [prueba, setPrueba] = useState<Prueba>(null);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const proveedor = acceso.proveedor!;
  const ilegible = acceso.estado === "ilegible";

  async function probar() {
    setProbando(true);
    setPrueba(null);
    try {
      const r = await api<{ latenciaMs: number; acceso: AccesoIA }>("/acceso-ia/probar", { metodo: "POST" });
      fijar(r.acceso);
      setPrueba({ ok: true, latenciaMs: r.latenciaMs });
    } catch (err) {
      setPrueba({ ok: false, mensaje: err instanceof ErrorDeApi ? err.message : "No se pudo probar la conexión." });
    } finally {
      setProbando(false);
    }
  }

  async function eliminar() {
    setEliminando(true);
    try {
      await api<void>("/acceso-ia", { metodo: "DELETE" });
      fijar(SIN_ACCESO);
      avisar.exito("Acceso a IA eliminado.", "Si ya no usarás esa clave, revócala también en la consola del proveedor.");
    } catch (err) {
      avisar.error("No se pudo eliminar el acceso.", err instanceof ErrorDeApi ? err.message : undefined);
    } finally {
      setEliminando(false);
      setConfirmarEliminar(false);
    }
  }

  return (
    <section aria-label="Tu acceso a IA" className="rounded-lg border border-linea bg-superficie shadow-hoja">
      <div className="flex items-center gap-4 border-b border-linea px-6 py-5">
        <Monograma proveedor={proveedor} tamano="grande" />
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[20px] font-normal leading-tight tracking-[-0.01em] text-tinta">{PROVEEDORES[proveedor].nombre}</h2>
          <p className="mt-0.5 truncate font-mono text-[12.5px] text-tinta-2">{acceso.modelo}</p>
        </div>
        {ilegible ? <Etiqueta tono="aviso">Vuelve a registrar tu clave</Etiqueta> : <Etiqueta tono="ok">Conectado</Etiqueta>}
      </div>

      <dl className="grid grid-cols-1 gap-x-8 gap-y-4 px-6 py-5 text-[13.5px] sm:grid-cols-3">
        <Dato titulo="Clave">
          <span className="font-mono tracking-[0.08em] text-tinta">•••• {acceso.sufijo}</span>
        </Dato>
        <Dato titulo="Última verificación">{acceso.verificadoEn ? formatearFecha(acceso.verificadoEn) : "Sin verificar"}</Dato>
        <Dato titulo="Configurado">{acceso.actualizadoEn ? formatearFecha(acceso.actualizadoEn) : "—"}</Dato>
      </dl>

      {ilegible ? (
        <p className="mx-6 mb-5 flex items-start gap-2.5 rounded-md bg-aviso-suave px-3.5 py-3 text-[13.5px] leading-snug text-aviso">
          <TriangleAlert aria-hidden="true" className="mt-[1px] h-4 w-4 shrink-0" strokeWidth={1.75} />
          Tu clave guardada ya no se puede leer, por ejemplo porque cambió la configuración del servidor. Regístrala de nuevo para seguir usando la IA.
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        {prueba ? (
          <m.div {...ENTRADA} transition={transicion("normal")} className="px-6 pb-4">
            <p
              role="status"
              className={`flex items-start gap-2.5 rounded-md px-3.5 py-3 text-[13.5px] leading-snug ${prueba.ok ? "bg-ok-suave text-ok" : "bg-error-suave text-error"}`}
            >
              {prueba.ok ? (
                <CircleCheck aria-hidden="true" className="mt-[1px] h-4 w-4 shrink-0" strokeWidth={1.75} />
              ) : (
                <TriangleAlert aria-hidden="true" className="mt-[1px] h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              {prueba.ok ? `La conexión funciona. El modelo respondió en ${(prueba.latenciaMs / 1000).toFixed(1)} s.` : prueba.mensaje}
            </p>
          </m.div>
        ) : null}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2 border-t border-linea px-6 py-4">
        {ilegible ? (
          <Boton onClick={onReemplazar}>
            <KeyRound aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            Registrar la clave de nuevo
          </Boton>
        ) : (
          <>
            <Boton variante="normal" onClick={() => void probar()} disabled={probando}>
              {probando ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} /> : <Activity aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
              {probando ? "Probando…" : "Probar conexión"}
            </Boton>
            <Boton variante="silencioso" onClick={onCambiarModelo} disabled={probando}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              Cambiar modelo
            </Boton>
            <Boton variante="silencioso" onClick={onReemplazar} disabled={probando}>
              <KeyRound aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              Reemplazar clave
            </Boton>
          </>
        )}
        <span className="flex-1" />
        <Boton variante="peligroSilencioso" onClick={() => setConfirmarEliminar(true)} disabled={probando}>
          <Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          Eliminar
        </Boton>
      </div>

      {confirmarEliminar ? (
        <Dialogo
          titulo="¿Eliminar tu acceso a IA?"
          onCerrar={() => setConfirmarEliminar(false)}
          acciones={
            <>
              <Boton variante="normal" onClick={() => setConfirmarEliminar(false)} disabled={eliminando}>
                Cancelar
              </Boton>
              <Boton variante="peligro" onClick={() => void eliminar()} disabled={eliminando}>
                {eliminando ? "Eliminando…" : "Eliminar acceso"}
              </Boton>
            </>
          }
        >
          Se borra la clave guardada y las funciones con IA quedan deshabilitadas hasta que registres otra. Tu cuenta del proveedor no cambia: si ya no
          usarás esa clave, revócala también en su consola.
        </Dialogo>
      ) : null}
    </section>
  );
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="mb-1 text-[12px] font-medium uppercase tracking-[0.04em] text-tinta-3">{titulo}</dt>
      <dd className="text-tinta-2">{children}</dd>
    </div>
  );
}
