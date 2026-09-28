import { useCallback, useEffect, useRef, useState } from "react";

/** HU-09. En qué punto está el guardado automático. */
export type EstadoGuardado = "guardado" | "pendiente" | "guardando" | "error";

/** Espera desde el último cambio antes de guardar: agrupa una ráfaga de ediciones en una sola petición. */
export const ESPERA_GUARDADO_MS = 1500;

/**
 * Texto que representa un valor sin depender del orden de sus claves. El
 * servidor y el diagramador arman el mismo documento con las claves en otro
 * orden, y eso no debe contar como un cambio.
 */
export function serializarEstable(valor: unknown): string {
  return JSON.stringify(valor, (_clave, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/**
 * HU-09. Guardado automático de un valor que cambia seguido (un diagrama, o un
 * ejercicio con su diagrama de referencia). Guarda un momento después del
 * último cambio, nunca dos peticiones a la vez, y solo si el valor realmente
 * cambió: seleccionar o acercar no genera peticiones.
 */
export function useGuardado<T>(inicial: T, guardar: (valor: T) => Promise<void>, espera = ESPERA_GUARDADO_MS) {
  const [estado, setEstado] = useState<EstadoGuardado>("guardado");
  const guardado = useRef(serializarEstable(inicial));
  const pendiente = useRef<{ valor: T; texto: string } | null>(null);
  /** Petición en curso; resuelve true si se guardó. */
  const enCurso = useRef<Promise<boolean> | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout>>();
  const funcion = useRef(guardar);
  funcion.current = guardar;

  /** Guarda lo pendiente. Resuelve true cuando todo quedó guardado, false si falló. */
  const ejecutar = useCallback(async (): Promise<boolean> => {
    clearTimeout(temporizador.current);
    for (;;) {
      // Nunca dos peticiones a la vez: se espera la que está en curso.
      while (enCurso.current) await enCurso.current;
      const actual = pendiente.current;
      if (!actual) return true;
      if (actual.texto === guardado.current) {
        pendiente.current = null;
        setEstado("guardado");
        return true;
      }
      setEstado("guardando");
      const peticion = funcion.current(actual.valor).then(
        () => true,
        () => false,
      );
      enCurso.current = peticion;
      const ok = await peticion;
      enCurso.current = null;
      if (!ok) {
        setEstado("error");
        return false;
      }
      guardado.current = actual.texto;
      if (pendiente.current === actual) {
        pendiente.current = null;
        setEstado("guardado");
        return true;
      }
      // Hubo cambios mientras se guardaba: se guardan de inmediato.
    }
  }, []);

  /** Avisa un nuevo valor. */
  const alCambiar = useCallback(
    (valor: T) => {
      const texto = serializarEstable(valor);
      if (texto === (pendiente.current?.texto ?? guardado.current)) return;
      pendiente.current = { valor, texto };
      if (texto === guardado.current && !enCurso.current) {
        // Volvió a lo guardado (por ejemplo, con deshacer): no hay nada que enviar.
        pendiente.current = null;
        clearTimeout(temporizador.current);
        setEstado("guardado");
        return;
      }
      if (!enCurso.current) setEstado("pendiente");
      clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => void ejecutar(), espera);
    },
    [ejecutar, espera],
  );

  /**
   * Guarda ya, sin esperar (botón del indicador o Ctrl+S). También reintenta
   * tras un error. Resuelve true si todo quedó guardado, por ejemplo antes de
   * publicar un ejercicio.
   */
  const guardarAhora = useCallback(() => ejecutar(), [ejecutar]);

  // Advierte al cerrar o recargar la pestaña si queda algo sin guardar.
  useEffect(() => {
    if (estado === "guardado") return;
    function alSalir(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", alSalir);
    return () => window.removeEventListener("beforeunload", alSalir);
  }, [estado]);

  // Al salir de la vista dentro de la aplicación, lo pendiente se envía sin esperar.
  useEffect(
    () => () => {
      clearTimeout(temporizador.current);
      const actual = pendiente.current;
      if (actual && actual.texto !== guardado.current) void funcion.current(actual.valor).catch(() => undefined);
    },
    [],
  );

  return { estado, alCambiar, guardarAhora };
}
