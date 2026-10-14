import { useEffect, useState } from "react";
import { api, esCancelacion, mensajeDe } from "./cliente";

interface Opciones {
  metodo?: "GET" | "POST";
  /** Mensaje si la API no trae uno propio. */
  mensajeError: string;
}

/**
 * Carga lo que devuelve una ruta de la API y lo vuelve a cargar si la ruta
 * cambia. Al cambiar de ruta o salir de la vista se cancela la petición en
 * curso, así una respuesta tardía nunca reemplaza a la de la ruta actual.
 */
export function useCarga<T>(ruta: string, { metodo = "GET", mensajeError }: Opciones) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const control = new AbortController();
    setDatos(null);
    setError(null);
    api<T>(ruta, { metodo, senal: control.signal })
      .then((r) => setDatos(r))
      .catch((err: unknown) => {
        if (!control.signal.aborted && !esCancelacion(err)) setError(mensajeDe(err, mensajeError));
      });
    return () => control.abort();
  }, [ruta, metodo, mensajeError]);

  return { datos, error };
}
