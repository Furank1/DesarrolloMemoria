import type { CSSProperties, ReactNode } from "react";

/*
 * Esqueletos de carga: bloques con la forma del contenido que viene, en lugar
 * de un "Cargando…" suelto. Un texto oculto lo anuncia a los lectores de
 * pantalla.
 */

/** Un bloque gris con un brillo que lo recorre. */
export function Hueso({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={`hueso block rounded-md ${className}`} style={style} />;
}

function Anuncio({ children }: { children: ReactNode }) {
  return (
    <span role="status" className="sr-only">
      {children}
    </span>
  );
}

/** Filas de una tabla que aún carga, con columnas de ancho variado. */
export function EsqueletoTabla({ filas = 4, columnas = 4, texto = "Cargando…" }: { filas?: number; columnas?: number; texto?: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
      <Anuncio>{texto}</Anuncio>
      <div className="flex gap-6 px-5 pb-3 pt-4">
        {Array.from({ length: columnas }, (_, c) => (
          <Hueso key={c} className="h-3" style={{ width: c === 0 ? 120 : 72 }} />
        ))}
      </div>
      {Array.from({ length: filas }, (_, f) => (
        <div key={f} className="flex items-center gap-6 border-t border-linea px-5 py-[17px]" style={{ opacity: 1 - f * 0.16 }}>
          {Array.from({ length: columnas }, (_, c) => (
            <Hueso key={c} className="h-3.5" style={{ width: c === 0 ? 150 + ((f * 37) % 90) : 60 + ((f + c) * 23) % 50 }} />
          ))}
          <span className="flex-1" />
          <Hueso className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

/** Filas de esqueleto dentro de una tabla ya dibujada (su encabezado es el real). */
export function FilasEsqueleto({ columnas, filas = 4, texto = "Cargando…" }: { columnas: number; filas?: number; texto?: string }) {
  return (
    <>
      {Array.from({ length: filas }, (_, f) => (
        <tr key={f} className="border-t border-linea" style={{ opacity: 1 - f * 0.16 }}>
          {Array.from({ length: columnas }, (_, c) => (
            <td key={c} className="px-5 py-[17px]">
              {f === 0 && c === 0 ? <Anuncio>{texto}</Anuncio> : null}
              {c === columnas - 1 ? <Hueso className="ml-auto h-8 w-24" /> : <Hueso className="h-3.5" style={{ width: c === 0 ? 140 + ((f * 37) % 80) : 48 + ((f + c) * 19) % 40 }} />}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Página que se está abriendo: título, bajada y una tabla. */
export function EsqueletoPagina({ texto }: { texto: string }) {
  return (
    <div className="max-w-[1180px] px-12 pb-16 pt-11">
      <Hueso className="h-9 w-72" />
      <Hueso className="mb-8 mt-3 h-4 w-[420px]" />
      <EsqueletoTabla texto={texto} filas={3} />
    </div>
  );
}

/**
 * Editor que se está abriendo. Muestra ya el título si se conoce (llega desde
 * la lista), con el mismo nombre de transición, para que la transición de
 * vista lo lleve de la fila al encabezado.
 */
export function EsqueletoEditor({ migas, titulo, nombreTransicion, texto }: { migas: string; titulo?: string; nombreTransicion?: string; texto: string }) {
  return (
    <div className="flex h-screen flex-col px-7 pb-6 pt-5">
      <Anuncio>{texto}</Anuncio>
      <header className="mb-3.5">
        <p className="text-[12.5px] text-tinta-3">{migas}</p>
        {titulo ? (
          <h1 style={{ viewTransitionName: nombreTransicion }} className="px-px font-serif text-[26px] font-normal leading-tight tracking-[-0.015em] text-tinta">
            {titulo}
          </h1>
        ) : (
          <Hueso className="mt-2 h-7 w-64" />
        )}
      </header>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex w-[300px] shrink-0 flex-col gap-3 rounded-lg border border-linea bg-superficie p-4 shadow-hoja">
          <Hueso className="h-3 w-28" />
          <Hueso className="h-3 w-full" />
          <Hueso className="h-3 w-[85%]" />
          <Hueso className="h-3 w-[70%]" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
          <div className="flex h-12 items-center gap-3 border-b border-linea px-4">
            <Hueso className="h-3.5 w-32" />
            <span className="flex-1" />
            <Hueso className="h-7 w-24" />
            <Hueso className="h-7 w-28" />
          </div>
          <div className="flex min-h-0 flex-1">
            <div className="flex w-[192px] flex-col gap-3 border-r border-linea p-4">
              {Array.from({ length: 7 }, (_, i) => (
                <Hueso key={i} className="h-3.5" style={{ width: 70 + ((i * 29) % 60) }} />
              ))}
            </div>
            <div className="grid flex-1 place-items-center bg-lienzo">
              <div className="flex items-center gap-6 opacity-60">
                <Hueso className="h-10 w-24 rounded-[3px]" />
                <Hueso className="h-10 w-10 rotate-45 rounded-[3px]" />
                <Hueso className="h-10 w-24 rounded-[3px]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
