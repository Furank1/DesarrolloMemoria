import type { ReactNode } from "react";
import { Marca } from "./Marca";

/**
 * Contenedor común de las vistas de acceso: registro, inicio de sesión y
 * recuperación. Pantalla dividida: a la izquierda un panel pizarra con la
 * marca y un DER que se dibuja solo; a la derecha el formulario sobre marfil.
 * En pantallas angostas queda solo el formulario.
 */
export function TarjetaAcceso({ titulo, bajada, children, pie }: { titulo: string; bajada?: ReactNode; children?: ReactNode; pie?: ReactNode }) {
  return (
    <div className="grid min-h-full bg-fondo font-acceso lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <aside className="panel-acceso hidden flex-col px-14 py-12 lg:flex">
        <Marca sobreOscuro />
        <div className="flex flex-1 flex-col items-center justify-center">
          <DiagramaAcceso />
          <p className="entrar mt-12 text-balance text-center font-serif text-[26px] font-normal leading-snug tracking-[-0.01em] text-sobre-panel" style={{ animationDelay: "1.4s" }}>
            Practica el modelamiento de bases de datos.
          </p>
        </div>
      </aside>

      <main className="flex min-h-full flex-col items-center justify-center px-6 py-12">
        <div className="entrar w-full max-w-[380px]">
          <Marca className="mb-10 lg:hidden" />
          <h1 className="font-serif text-[32px] font-normal leading-tight tracking-[-0.015em] text-tinta">{titulo}</h1>
          {bajada ? <p className="mb-7 mt-2 text-[14.5px] leading-relaxed text-tinta-2">{bajada}</p> : <div className="mb-7" />}
          {children}
          {pie ? <div className="mt-7 border-t border-linea pt-5 text-center text-[13.5px] text-tinta-2">{pie}</div> : null}
        </div>
      </main>
    </div>
  );
}

/** Un DER pequeño (Estudiante –Resuelve– Ejercicio) cuyo trazo se dibuja al cargar. */
function DiagramaAcceso() {
  const linea = { pathLength: 1, className: "trazar" } as const;
  return (
    <svg viewBox="0 0 420 200" className="w-full max-w-[420px]" fill="none" aria-hidden="true">
      <g stroke="var(--color-trazo-panel)" strokeWidth="1.5" strokeLinecap="round">
        <path d="M58 58 L58 104" {...linea} style={{ animationDelay: "0.5s" }} />
        <path d="M150 56 L110 104" {...linea} style={{ animationDelay: "0.55s" }} />
        <path d="M300 56 L318 104" {...linea} style={{ animationDelay: "0.6s" }} />
        <path d="M210 158 L210 172" {...linea} style={{ animationDelay: "0.65s" }} />
        <path d="M122 128 L162 128" {...linea} style={{ animationDelay: "0.35s" }} />
        <path d="M258 128 L298 128" {...linea} style={{ animationDelay: "0.35s" }} />
      </g>
      <g stroke="var(--color-sobre-panel-3)" strokeWidth="1.5">
        <ellipse cx="58" cy="40" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.7s" }} />
        <ellipse cx="160" cy="38" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.75s" }} />
        <ellipse cx="296" cy="38" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.8s" }} />
        <ellipse cx="210" cy="185" rx="36" ry="13" pathLength={1} className="trazar" style={{ animationDelay: "0.85s" }} />
      </g>
      <g stroke="var(--color-arcilla)" strokeWidth="2" strokeLinejoin="round">
        <rect x="6" y="104" width="116" height="48" rx="1.5" pathLength={1} className="trazar" />
        <path d="M210 98 L258 128 L210 158 L162 128 Z" pathLength={1} className="trazar" style={{ animationDelay: "0.15s" }} />
        <rect x="298" y="104" width="116" height="48" rx="1.5" pathLength={1} className="trazar" style={{ animationDelay: "0.25s" }} />
      </g>
      <g fill="var(--color-sobre-panel)" fontFamily="Inter, sans-serif" fontSize="13" textAnchor="middle" className="entrar" style={{ animationDelay: "1.2s" }}>
        <text x="64" y="132">Estudiante</text>
        <text x="210" y="132">Resuelve</text>
        <text x="356" y="132">Ejercicio</text>
      </g>
      <g fill="var(--color-sobre-panel-2)" fontFamily="Inter, sans-serif" fontSize="12" textAnchor="middle" className="entrar" style={{ animationDelay: "1.35s" }}>
        <text x="58" y="44" textDecoration="underline">rut</text>
        <text x="160" y="42">nombre</text>
        <text x="296" y="42" textDecoration="underline">código</text>
        <text x="210" y="189">fecha</text>
        <text x="142" y="120" fill="var(--color-arcilla)">N</text>
        <text x="278" y="120" fill="var(--color-arcilla)">M</text>
      </g>
    </svg>
  );
}
