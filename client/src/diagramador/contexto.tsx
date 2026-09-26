import type { Diagrama } from "@der/shared";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { crearEstado, type AlmacenDiagrama, type EstadoDiagrama } from "./estado";

/*
 * Cada diagramador tiene su propio estado, así pueden convivir dos en la misma
 * pantalla (por ejemplo, la solución del estudiante y la referencia del docente).
 */

const Contexto = createContext<AlmacenDiagrama | null>(null);

export function ProveedorDiagrama({ inicial, children }: { inicial?: Diagrama; children: ReactNode }) {
  const [almacen] = useState(() => crearEstado(inicial));
  return <Contexto.Provider value={almacen}>{children}</Contexto.Provider>;
}

export function useAlmacen(): AlmacenDiagrama {
  const almacen = useContext(Contexto);
  if (!almacen) throw new Error("useAlmacen debe usarse dentro de <ProveedorDiagrama>.");
  return almacen;
}

export function useDiagrama<T>(selector: (s: EstadoDiagrama) => T): T {
  return useStore(useAlmacen(), selector);
}
