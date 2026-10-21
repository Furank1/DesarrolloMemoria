import type { ReactNode } from "react";
import { Marca } from "./Marca";

/**
 * Contenedor común de las vistas de acceso: registro, inicio de sesión y
 * recuperación. A la izquierda el formulario, separado por el margen doble
 * del cuaderno; a la derecha una hoja cuadriculada donde un DER se dibuja
 * solo, con los mismos colores que la notación del diagramador. En pantallas
 * angostas queda solo el formulario.
 */
export function TarjetaAcceso({ titulo, bajada, children, pie }: { titulo: string; bajada?: ReactNode; children?: ReactNode; pie?: ReactNode }) {
  return (
    <div className="grid min-h-full bg-fondo lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <main className="flex min-h-full flex-col px-6 py-8 sm:px-12 lg:border-r-[3px] lg:border-double lg:border-margen">
        <Marca />
        <div className="flex flex-1 flex-col justify-center py-12">
          <div className="entrar w-full max-w-[380px]">
            <h1 className="titular text-[36px] leading-[1.05] text-tinta">{titulo}</h1>
            {bajada ? <p className="mb-8 mt-3 text-[15px] leading-relaxed text-tinta-2">{bajada}</p> : <div className="mb-8" />}
            {children}
            {pie ? <div className="mt-8 border-t border-linea pt-5 text-[14px] text-tinta-2">{pie}</div> : null}
          </div>
        </div>
      </main>

      <aside aria-hidden="true" className="cuadriculado hidden flex-col justify-center px-14 py-12 lg:flex">
        <DiagramaAcceso />
        <p className="entrar mt-14 max-w-[440px] text-balance titular text-[30px] leading-[1.12] text-tinta" style={{ animationDelay: "1.4s" }}>
          Practica el modelamiento de bases de datos.
        </p>
        <p className="entrar mt-3 max-w-[440px] text-[15px] leading-relaxed text-tinta-2" style={{ animationDelay: "1.5s" }}>
          Dibuja el diagrama entidad-relación de cada minimundo y recibe pistas sobre tu solución.
        </p>
      </aside>
    </div>
  );
}

/** Un DER pequeño (Estudiante –Resuelve– Ejercicio) cuyo trazo se dibuja al cargar, sin relleno: se ve el cuadriculado. */
function DiagramaAcceso() {
  const linea = { pathLength: 1, className: "trazar" } as const;
  return (
    <svg viewBox="0 0 420 200" className="w-full max-w-[540px]" fill="none">
      <g stroke="var(--color-tinta-3)" strokeWidth="1.4" strokeLinecap="round">
        <path d="M58 58 L58 104" {...linea} style={{ animationDelay: "0.5s" }} />
        <path d="M150 56 L110 104" {...linea} style={{ animationDelay: "0.55s" }} />
        <path d="M300 56 L318 104" {...linea} style={{ animationDelay: "0.6s" }} />
        <path d="M210 158 L210 172" {...linea} style={{ animationDelay: "0.65s" }} />
        <path d="M122 128 L162 128" {...linea} style={{ animationDelay: "0.35s" }} />
        <path d="M258 128 L298 128" {...linea} style={{ animationDelay: "0.35s" }} />
      </g>
      <g stroke="var(--color-atributo)" strokeWidth="1.6">
        <ellipse cx="58" cy="40" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.7s" }} />
        <ellipse cx="160" cy="38" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.75s" }} />
        <ellipse cx="296" cy="38" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.8s" }} />
        <ellipse cx="210" cy="185" rx="36" ry="13" pathLength={1} className="trazar" style={{ animationDelay: "0.85s" }} />
      </g>
      <g stroke="var(--color-entidad)" strokeWidth="2" strokeLinejoin="round">
        <rect x="6" y="104" width="116" height="48" rx="1.5" pathLength={1} className="trazar" />
        <rect x="298" y="104" width="116" height="48" rx="1.5" pathLength={1} className="trazar" style={{ animationDelay: "0.25s" }} />
      </g>
      <path d="M210 98 L258 128 L210 158 L162 128 Z" stroke="var(--color-relacion)" strokeWidth="2" strokeLinejoin="round" pathLength={1} className="trazar" style={{ animationDelay: "0.15s" }} />
      <g fill="var(--color-tinta)" fontFamily="Archivo, sans-serif" fontSize="13" fontWeight="500" textAnchor="middle" className="entrar" style={{ animationDelay: "1.2s" }}>
        <text x="64" y="132">Estudiante</text>
        <text x="210" y="132">Resuelve</text>
        <text x="356" y="132">Ejercicio</text>
      </g>
      <g fill="var(--color-tinta-2)" fontFamily="Archivo, sans-serif" fontSize="12" textAnchor="middle" className="entrar" style={{ animationDelay: "1.35s" }}>
        <text x="58" y="44" textDecoration="underline">rut</text>
        <text x="160" y="42">nombre</text>
        <text x="296" y="42" textDecoration="underline">código</text>
        <text x="210" y="189">fecha</text>
        <text x="142" y="120">N</text>
        <text x="278" y="120">M</text>
      </g>
    </svg>
  );
}
