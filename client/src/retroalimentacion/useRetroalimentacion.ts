import type { Retroalimentacion } from "@der/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErrorDeApi, esCancelacion, mensajeDe } from "../api/cliente";
import { useAccesoIA } from "../ia/estado";

export type EstadoPeticion =
  | { fase: "inactiva" }
  | { fase: "generando"; desde: number }
  | { fase: "error"; mensaje: string; codigo?: string };

/** Motivos que indican que el problema está en el acceso a IA: conviene volver a consultarlo. */
const DEL_ACCESO = new Set(["sin-acceso", "acceso-ilegible", "clave-invalida"]);

/**
 * HU-19, HU-21 y HU-22. Historial de una solución y solicitud de una nueva
 * retroalimentación, con cancelación. Antes de pedir se fuerza el guardado: el
 * servidor revisa la última versión guardada.
 */
export function useRetroalimentacion(
  diagramaId: number,
  { guardar, alLlegar }: { guardar: () => Promise<boolean>; alLlegar?: (r: Retroalimentacion) => void },
) {
  const [historial, setHistorial] = useState<Retroalimentacion[] | null>(null);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);
  const [peticion, setPeticion] = useState<EstadoPeticion>({ fase: "inactiva" });
  const control = useRef<AbortController | null>(null);
  const recargarAcceso = useAccesoIA((s) => s.cargar);
  const alLlegarRef = useRef(alLlegar);
  alLlegarRef.current = alLlegar;

  useEffect(() => {
    let vigente = true;
    api<{ retroalimentaciones: Retroalimentacion[] }>(`/retroalimentacion/${diagramaId}`)
      .then((r) => vigente && setHistorial(r.retroalimentaciones))
      .catch((err: unknown) => vigente && setErrorHistorial(mensajeDe(err, "No se pudo cargar el historial.")));
    return () => {
      vigente = false;
    };
  }, [diagramaId]);

  // Al salir de la vista se cancela lo que esté en curso.
  useEffect(() => () => control.current?.abort(), []);

  const pedir = useCallback(async () => {
    if (control.current) return;
    const c = new AbortController();
    control.current = c;
    setPeticion({ fase: "generando", desde: Date.now() });
    try {
      if (!(await guardar())) {
        setPeticion({
          fase: "error",
          mensaje: "No se pudo guardar tu diagrama, y la retroalimentación revisa la última versión guardada. Revisa tu conexión e inténtalo de nuevo.",
        });
        return;
      }
      if (c.signal.aborted) return setPeticion({ fase: "inactiva" });
      const r = await api<{ retroalimentacion: Retroalimentacion }>(`/retroalimentacion/${diagramaId}`, { metodo: "POST", senal: c.signal });
      setHistorial((h) => [...(h ?? []), r.retroalimentacion]);
      setPeticion({ fase: "inactiva" });
      alLlegarRef.current?.(r.retroalimentacion);
    } catch (err) {
      if (esCancelacion(err)) {
        setPeticion({ fase: "inactiva" });
        return;
      }
      const codigo = err instanceof ErrorDeApi ? err.codigo : undefined;
      setPeticion({ fase: "error", mensaje: mensajeDe(err, "No se pudo generar la retroalimentación."), codigo });
      if (codigo && DEL_ACCESO.has(codigo)) void recargarAcceso(true);
    } finally {
      control.current = null;
    }
  }, [diagramaId, guardar, recargarAcceso]);

  const cancelar = useCallback(() => control.current?.abort(), []);
  const descartarError = useCallback(() => setPeticion({ fase: "inactiva" }), []);

  return { historial, errorHistorial, peticion, pedir, cancelar, descartarError };
}
