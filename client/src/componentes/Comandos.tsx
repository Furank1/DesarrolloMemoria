import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/*
 * Registro de comandos para la paleta (Ctrl+K). Cada vista aporta los suyos
 * mientras está montada (el diagramador, por ejemplo, agrega "Agregar
 * entidad" u "Ordenar"), sin que la paleta conozca a nadie en particular.
 */

export interface Comando {
  id: string;
  /** Sección de la paleta donde aparece. */
  grupo: string;
  texto: string;
  /** Atajo que se muestra a la derecha, si lo tiene. */
  atajo?: string;
  /** Palabras extra para encontrarlo al buscar. */
  palabras?: string;
  icono?: ReactNode;
  ejecutar: () => void;
}

interface Registro {
  registrar: (clave: string, comandos: readonly Comando[]) => () => void;
}

const ContextoRegistro = createContext<Registro | null>(null);
const ContextoLista = createContext<readonly Comando[]>([]);

export function ProveedorComandos({ children }: { children: ReactNode }) {
  const [porClave, setPorClave] = useState<Record<string, readonly Comando[]>>({});
  const registrar = useCallback((clave: string, comandos: readonly Comando[]) => {
    setPorClave((m) => ({ ...m, [clave]: comandos }));
    return () =>
      setPorClave((m) => {
        const { [clave]: _quitado, ...resto } = m;
        return resto;
      });
  }, []);
  const registro = useMemo(() => ({ registrar }), [registrar]);
  const lista = useMemo(() => Object.values(porClave).flat(), [porClave]);
  return (
    <ContextoRegistro.Provider value={registro}>
      <ContextoLista.Provider value={lista}>{children}</ContextoLista.Provider>
    </ContextoRegistro.Provider>
  );
}

/** Aporta comandos a la paleta mientras el componente está montado. La lista debe ser estable (useMemo). */
export function useComandos(clave: string, comandos: readonly Comando[]) {
  const registro = useContext(ContextoRegistro);
  useEffect(() => registro?.registrar(clave, comandos), [registro, clave, comandos]);
}

export function useComandosRegistrados(): readonly Comando[] {
  return useContext(ContextoLista);
}
