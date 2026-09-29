import { ArrowRight } from "lucide-react";
import { m } from "motion/react";
import { Link } from "react-router-dom";
import { RESORTE, transicion } from "../movimiento";

export type FiguraChen = "entidad" | "relacion" | "atributo";

/** Una figura de Chen como glifo: da identidad a cada acceso sin recurrir a íconos genéricos. */
export function GlifoChen({ figura, className = "" }: { figura: FiguraChen; className?: string }) {
  return (
    <svg viewBox="0 0 40 28" fill="none" className={`h-7 w-10 ${className}`} aria-hidden="true">
      {figura === "entidad" ? (
        <rect x="3" y="5" width="34" height="18" rx="1.5" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.6" />
      ) : figura === "relacion" ? (
        <path d="M20 2.5L37 14 20 25.5 3 14z" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth="1.6" strokeLinejoin="round" />
      ) : (
        <ellipse cx="20" cy="14" rx="17" ry="10" fill="var(--color-atributo-fondo)" stroke="var(--color-atributo)" strokeWidth="1.6" />
      )}
    </svg>
  );
}

export interface Acceso {
  a: string;
  titulo: string;
  descripcion: string;
  figura: FiguraChen;
}

/** Accesos de la página de inicio: hojas amplias con glifo, título en serif y una flecha que avanza al pasar el cursor. */
export function Accesos({ accesos }: { accesos: Acceso[] }) {
  return (
    <div className={`grid gap-4 ${accesos.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
      {accesos.map((x, i) => (
        <m.div
          key={x.a}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transicion("lenta", 0.05 + i * 0.06)}
          whileHover={{ y: -3, transition: RESORTE.firme }}
          className="flex"
        >
          <Link
            to={x.a}
            className="group flex min-h-[188px] w-full flex-col rounded-lg border border-linea bg-superficie p-6 shadow-hoja transition-[border-color,box-shadow] duration-200 hover:border-linea-2 hover:shadow-suave"
          >
            <GlifoChen figura={x.figura} className="transition-transform duration-300 group-hover:scale-110" />
            <h2 className="mt-5 font-serif text-[22px] font-normal leading-tight tracking-[-0.01em] text-tinta">{x.titulo}</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-tinta-2">{x.descripcion}</p>
            <div className="flex-1" />
            <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-tinta-3 transition group-hover:text-acento">
              Abrir
              <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
            </span>
          </Link>
        </m.div>
      ))}
    </div>
  );
}
