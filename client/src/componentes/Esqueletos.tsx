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
    <div className="mx-auto max-w-[1240px] px-8 pb-16 pt-10">
      <Hueso className="h-9 w-72" />
      <Hueso className="mb-8 mt-3 h-4 w-[420px]" />
      <EsqueletoTabla texto={texto} filas={3} />
    </div>
  );
}

/**
 * Editor que se está abriendo, con la misma forma que el editor: el lienzo,
 * la ventana fija con las migas y el título, y la barra inferior. Muestra ya
 * el título si se conoce (llega desde la lista), con el mismo nombre de
 * transición, para que la transición de vista lo lleve de la fila a la ventana.
 */
export function EsqueletoEditor({ migas, titulo, nombreTransicion, texto }: { migas: string; titulo?: string; nombreTransicion?: string; texto: string }) {
  return (
    <div className="relative h-full bg-lienzo">
      <Anuncio>{texto}</Anuncio>
      <div className="absolute left-4 top-4 w-[340px] max-w-[calc(100%-32px)] rounded-xl border border-linea bg-superficie shadow-hoja">
        <div className="border-b border-linea px-4 pb-3 pt-2.5">
          <p className="py-1 pl-7 text-[12.5px] text-tinta-3">{migas}</p>
          {titulo ? (
            <h1 style={{ viewTransitionName: nombreTransicion }} className="mt-1 font-serif text-[21px] font-normal leading-tight tracking-[-0.01em] text-tinta">
              {titulo}
            </h1>
          ) : (
            <Hueso className="mt-2 h-5 w-48" />
          )}
          <Hueso className="mt-3 h-6 w-52 rounded-full" />
        </div>
        <div className="flex flex-col gap-3 p-4">
          <Hueso className="h-3 w-24" />
          <Hueso className="h-3 w-full" />
          <Hueso className="h-3 w-[85%]" />
          <Hueso className="h-3 w-[70%]" />
        </div>
      </div>
      <div className="grid h-full place-items-center">
        <div className="flex items-center gap-6 opacity-60">
          <Hueso className="h-10 w-24 rounded-[3px]" />
          <Hueso className="h-10 w-10 rotate-45 rounded-[3px]" />
          <Hueso className="h-10 w-24 rounded-[3px]" />
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-4 flex justify-center">
        <Hueso className="h-[50px] w-[560px] max-w-[calc(100%-32px)] rounded-xl" />
      </div>
    </div>
  );
}
