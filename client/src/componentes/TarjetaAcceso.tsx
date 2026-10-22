import type { ReactNode } from "react";
import { Marca } from "./Marca";

/**
 * Contenedor común de las vistas de acceso: registro, inicio de sesión y
 * recuperación. Una lámina enmarcada sobre papel cuadriculado: arriba la
 * marca, a la izquierda el formulario y a la derecha un DER de ejemplo con su
 * cajetín, como el de un plano. En pantallas angostas queda solo el formulario.
 */
export function TarjetaAcceso({ titulo, bajada, children, pie }: { titulo: string; bajada?: ReactNode; children?: ReactNode; pie?: ReactNode }) {
  return (
    <div className="cuadriculado flex min-h-full p-3 sm:p-6">
      <div className="flex min-w-0 flex-1 flex-col border-[1.5px] border-tinta">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-tinta bg-fondo px-5 py-3.5">
          <Marca />
          <span className="rotulo max-sm:hidden">Modelamiento de bases de datos · Notación de Chen</span>
        </header>

        <div className="flex min-h-0 flex-1 flex-wrap">
          <main className="flex flex-[1_1_420px] flex-col justify-center gap-7 bg-fondo px-6 py-12 sm:px-16 lg:border-r lg:border-tinta">
            <div className="entrar w-full max-w-[380px]">
              <div className="mb-7 flex flex-col gap-1.5">
                <span className="rotulo">Acceso</span>
                <h1 className="titular text-[36px] leading-[1.1] text-tinta">{titulo}</h1>
                {bajada ? <p className="mt-1.5 text-[14.5px] leading-relaxed text-tinta-2">{bajada}</p> : null}
              </div>
              {children}
              {pie ? <div className="mt-6 text-[14px] text-tinta-2">{pie}</div> : null}
            </div>
          </main>

          <section aria-label="Diagrama de ejemplo" className="hidden min-h-[520px] flex-[1.4_1_520px] flex-col justify-between lg:flex">
            <div className="grid flex-1 place-items-center p-10">
              <DiagramaAcceso />
            </div>
            <dl className="grid w-[min(100%,460px)] grid-cols-2 self-end border-l-[1.5px] border-t-[1.5px] border-tinta bg-superficie font-mono text-[12px]">
              <div className="col-span-2 border-b border-tinta px-3.5 py-2.5">
                <dt className="rotulo text-[10px]">Lámina</dt>
                <dd className="font-sans text-[15px] font-semibold text-tinta">Practica el modelamiento, recibe revisión.</dd>
              </div>
              <div className="border-r border-tinta px-3.5 py-2.5">
                <dt className="rotulo text-[10px]">Institución</dt>
                <dd className="text-tinta">Universidad de Talca</dd>
              </div>
              <div className="px-3.5 py-2.5">
                <dt className="rotulo text-[10px]">Cardinalidad</dt>
                <dd className="text-tinta">N:M</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

/** Un DER pequeño (Estudiante –Resuelve– Ejercicio) cuyo trazo se dibuja al cargar. */
function DiagramaAcceso() {
  const linea = { pathLength: 1, className: "trazar" } as const;
  return (
    <svg role="img" aria-label="Diagrama entidad-relación: Estudiante resuelve Ejercicio, N a M" viewBox="0 0 640 300" className="w-full max-w-[640px]">
      <g fill="none" stroke="var(--color-tinta)" strokeWidth="1.25">
        <path d="M150 150 L250 150 M390 150 L490 150" {...linea} style={{ animationDelay: "0.35s" }} />
        <path d="M70 128 L52 72 M110 128 L150 72 M320 188 L320 236 M570 128 L590 72" {...linea} style={{ animationDelay: "0.5s" }} />
      </g>
      <rect x="30" y="128" width="120" height="44" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.5" pathLength={1} className="trazar" />
      <path d="M320 112 L390 150 L320 188 L250 150 Z" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth="1.5" pathLength={1} className="trazar" style={{ animationDelay: "0.15s" }} />
      <rect x="490" y="128" width="120" height="44" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.5" pathLength={1} className="trazar" style={{ animationDelay: "0.25s" }} />
      <g fill="var(--color-atributo-fondo)" stroke="var(--color-atributo)" strokeWidth="1.5">
        <ellipse cx="52" cy="54" rx="40" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.7s" }} />
        <ellipse cx="160" cy="54" rx="50" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.75s" }} />
        <ellipse cx="320" cy="254" rx="44" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.8s" }} />
        <ellipse cx="592" cy="54" rx="46" ry="18" pathLength={1} className="trazar" style={{ animationDelay: "0.85s" }} />
      </g>
      <g fill="var(--color-tinta)" fontFamily="IBM Plex Sans, sans-serif" fontSize="14" textAnchor="middle" className="entrar" style={{ animationDelay: "1.1s" }}>
        <text x="90" y="155" fontWeight="600">
          Estudiante
        </text>
        <text x="320" y="155" fontWeight="600">
          Resuelve
        </text>
        <text x="550" y="155" fontWeight="600">
          Ejercicio
        </text>
        <text x="52" y="59" textDecoration="underline">
          rut
        </text>
        <text x="160" y="59">nombre</text>
        <text x="320" y="259">nota</text>
        <text x="592" y="59" textDecoration="underline">
          código
        </text>
      </g>
      <g fill="var(--color-tinta)" fontFamily="IBM Plex Mono, monospace" fontSize="13" className="entrar" style={{ animationDelay: "1.2s" }}>
        <text x="232" y="142">N</text>
        <text x="400" y="142">M</text>
      </g>
    </svg>
  );
}
