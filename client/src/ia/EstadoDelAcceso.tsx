import { PROVEEDORES, SIN_ACCESO, type AccesoIA } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { Activity, CircleCheck, Loader2, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { api, ErrorDeApi } from "../api/cliente";
import { avisar } from "../componentes/Avisos";
import { Dialogo } from "../componentes/Dialogo";
import { Etiqueta } from "../componentes/Etiqueta";
import { Boton } from "../componentes/Formulario";
import { ENTRADA, transicion } from "../movimiento";
import { formatearFecha } from "../utilidades/fechas";
import { useAccesoIA } from "./estado";
import { PasoHecho } from "./Asistente";

type Prueba = { ok: true; latenciaMs: number } | { ok: false; mensaje: string } | null;

/** HU-18. El acceso configurado, como los tres pasos ya resueltos (proveedor, clave y modelo), con sus acciones. */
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
    <section aria-label="Tu acceso a IA">
      <ol aria-label="Pasos" className="grid">
        <PasoHecho titulo="Proveedor" valor={PROVEEDORES[proveedor].nombre} accion={{ texto: "Cambiar", etiqueta: "Cambiar proveedor", alPulsar: onReemplazar, deshabilitado: probando }} />
        <PasoHecho
          titulo="Clave de la API"
          valor={
            ilegible ? (
              <span className="text-aviso">Ya no se puede leer: regístrala de nuevo.</span>
            ) : (
              <>
                Comprobada con {PROVEEDORES[proveedor].nombre}. Termina en <span className="tabular-nums">{acceso.sufijo}</span>
              </>
            )
          }
          accion={{ texto: ilegible ? "Registrar de nuevo" : "Reemplazar", etiqueta: ilegible ? "Registrar la clave de nuevo" : "Reemplazar clave", alPulsar: onReemplazar, deshabilitado: probando }}
        />
        <PasoHecho titulo="Modelo" valor={acceso.modelo} accion={ilegible ? undefined : { texto: "Cambiar", etiqueta: "Cambiar modelo", alPulsar: onCambiarModelo, deshabilitado: probando }} />
      </ol>

      {ilegible ? (
        <p className="mt-5 flex items-start gap-2.5 rounded-md border border-aviso-linea bg-aviso-suave px-3.5 py-3 text-[14px] leading-snug text-aviso">
          <TriangleAlert aria-hidden="true" className="mt-[1px] h-4 w-4 shrink-0" strokeWidth={1.75} />
          Tu clave guardada ya no se puede leer, por ejemplo porque cambió la configuración del servidor. Regístrala de nuevo para seguir usando la IA.
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        {prueba ? (
          <m.div {...ENTRADA} transition={transicion("normal")} className="mt-5">
            <p
              role="status"
              className={`flex items-start gap-2.5 rounded-md px-3.5 py-3 text-[14px] leading-snug ${prueba.ok ? "bg-ok-suave text-ok" : "bg-error-suave text-error"}`}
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

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        {ilegible ? <Etiqueta tono="aviso">Vuelve a registrar tu clave</Etiqueta> : <Etiqueta tono="acento">Conectado</Etiqueta>}
        <span className="text-[13px] text-tinta-3">{acceso.verificadoEn ? `Verificado el ${formatearFecha(acceso.verificadoEn)}` : "Sin verificar"}</span>
        <span className="flex-1" />
        {ilegible ? null : (
          <Boton variante="normal" onClick={() => void probar()} disabled={probando}>
            {probando ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} /> : <Activity aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
            {probando ? "Probando…" : "Probar conexión"}
          </Boton>
        )}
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
