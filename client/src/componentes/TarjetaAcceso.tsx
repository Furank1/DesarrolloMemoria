import type { ReactNode } from "react";
import { Marca } from "./Marca";
import { BotonTema } from "./SelectorTema";

/**
 * Contenedor común de las vistas de acceso: registro, inicio de sesión y
 * recuperación. A la izquierda (40 %) un DER sobre el lienzo punteado del
 * diagramador, «Estudiante ejercita en ERudito», con el lema debajo; a la
 * derecha (60 %) el formulario en una columna centrada, con la marca en la
 * esquina. En el HTML el formulario va primero, para que en pantallas
 * angostas quede arriba.
 */
export function TarjetaAcceso({ titulo, bajada, children, pie }: { titulo: string; bajada?: ReactNode; children?: ReactNode; pie?: ReactNode }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[4fr_6fr]">
      <BotonTema className="fixed right-5 top-5 z-20" />
      <main className="flex flex-col items-center bg-superficie px-6 py-9 sm:px-14 lg:col-start-2 lg:row-start-1">
        <Marca className="self-start" />
        <div className="entrar my-auto w-full max-w-[380px] py-12">
          <h1 className="titular text-[36.8px] font-normal leading-[1.1] text-tinta">{titulo}</h1>
          {bajada ? <p className="mt-2.5 text-[16px] text-tinta-2">{bajada}</p> : null}
          <div className="mt-9">{children}</div>
          {pie ? <div className="mt-7 border-t border-linea pt-6 text-[14px] text-tinta-2">{pie}</div> : null}
        </div>
      </main>

      <section
        aria-label="Qué es ERudito"
        className="lienzo-punteado flex flex-col items-center justify-center overflow-hidden border-t border-linea px-12 py-14 text-center [background-size:24px_24px] lg:col-start-1 lg:row-start-1 lg:border-r lg:border-t-0"
      >
        <DiagramaAcceso />
        <h2 className="titular mt-9 text-balance text-[28px] font-normal leading-[1.15] text-tinta">Practica el modelamiento de Bases de Datos</h2>
      </section>
    </div>
  );
}

/** Estudiante –Ejercita– ERudito: el rombo en el acento, trazado figura a figura una sola vez al cargar. */
function DiagramaAcceso() {
  const trazo = (orden: number) => ({ pathLength: 1, className: "trazar", style: { animationDelay: `${orden * 110 + 200}ms`, animationDuration: "900ms" } });
  const rotulo = (orden: number) => ({ className: "entrar", style: { animationDelay: `${orden * 110 + 650}ms` } });
  return (
    <svg role="img" aria-label="Diagrama: Estudiante ejercita en ERudito" viewBox="0 0 720 120" className="w-full max-w-[760px]">
      <g fill="var(--color-superficie)" stroke="var(--color-tinta)" strokeWidth="1.6" vectorEffect="non-scaling-stroke">
        <path d="M190 60H275M445 60H530" fill="none" stroke="var(--color-tinta-2)" strokeWidth="1.4" {...trazo(3)} />
        <rect x="30" y="31" width="160" height="58" rx="2" {...trazo(0)} />
        <path d="M360 8 445 60 360 112 275 60Z" stroke="var(--color-acento)" {...trazo(2)} />
        <rect x="530" y="31" width="160" height="58" rx="2" {...trazo(1)} />
      </g>
      <g fill="var(--color-tinta)" fontFamily="var(--font-sans)" fontSize="16" fontWeight="700" letterSpacing="-0.01em" textAnchor="middle" dominantBaseline="central">
        <text x="110" y="60" {...rotulo(1)}>
          Estudiante
        </text>
        <text x="360" y="60" {...rotulo(3)}>
          Ejercita
        </text>
        <text x="610" y="60" {...rotulo(2)}>
          ERudito
        </text>
      </g>
    </svg>
  );
}
