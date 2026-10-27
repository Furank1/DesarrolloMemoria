import { ChevronDown, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string;
  error?: string;
  ayuda?: ReactNode;
  /** Un enlace en la línea de la etiqueta, a la derecha (por ejemplo, para recuperar la contraseña). */
  junto?: ReactNode;
}

/** Clases comunes de los campos de texto: fondo de papel, borde cálido y anillo azul al enfocar. */
export function clasesCampo(error?: string) {
  return `w-full rounded-md border bg-superficie px-3.5 py-[10px] text-[15px] text-tinta outline-none transition placeholder:text-tinta-3
    hover:border-tinta-4 focus:border-acento focus:ring-[3px] focus:ring-acento-suave
    ${error ? "border-error" : "border-linea-2"}`;
}

export function Campo({ etiqueta, error, ayuda, junto, id, className = "", ...resto }: CampoProps) {
  const idCampo = id ?? resto.name;
  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={idCampo} className="text-[14px] font-semibold text-tinta">
          {etiqueta}
        </label>
        {junto ? <span className="text-[14px] font-medium text-tinta-2 [&_a:hover]:text-acento">{junto}</span> : null}
      </div>
      <input
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
        className={`${clasesCampo(error)} ${className}`}
        {...resto}
      />
      {error ? (
        <span id={`${idCampo}-error`} className="text-[12.5px] text-error">
          {error}
        </span>
      ) : ayuda ? (
        <span className="text-[12.5px] text-tinta-3">{ayuda}</span>
      ) : null}
    </div>
  );
}

/**
 * Lista desplegable nativa (accesible y cómoda en cualquier dispositivo) con la
 * apariencia de los campos: sin la flecha del sistema y con un chevron propio.
 */
export function Seleccion({ className = "", children, ...resto }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative inline-flex">
      <select
        {...resto}
        className={`h-9 w-full cursor-pointer appearance-none rounded-md border border-linea-2 bg-superficie pl-3 pr-9 text-[14px] text-tinta outline-none transition hover:border-tinta-4 focus:border-acento focus:ring-[3px] focus:ring-acento-suave ${className}`}
      >
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.75} />
    </span>
  );
}

export type VarianteBoton = "primario" | "normal" | "silencioso" | "peligro" | "peligroSilencioso";

/** Clases de un botón; también las usan los enlaces con aspecto de botón. */
export function clasesBoton(variante: VarianteBoton = "primario") {
  const base =
    "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-[14px] font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 disabled:cursor-not-allowed disabled:opacity-45";
  const estilos = {
    // El azul de Prusia: la acción principal de cada vista.
    primario: "border border-pizarra bg-pizarra text-marfil hover:bg-pizarra-hover hover:border-pizarra-hover",
    normal: "border border-linea-2 bg-superficie text-tinta hover:bg-superficie-2",
    silencioso: "border border-transparent bg-transparent text-tinta-2 hover:bg-superficie-2 hover:text-tinta",
    // Acciones irreversibles, como eliminar una cuenta (HU-05).
    peligro: "border border-error bg-error text-sobre-intenso hover:brightness-95",
    peligroSilencioso: "border border-transparent bg-transparent text-error hover:bg-error-suave",
  }[variante];
  return `${base} ${estilos}`;
}

export const Boton = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: VarianteBoton }>(function Boton(
  { variante = "primario", className = "", ...resto },
  ref,
) {
  return <button ref={ref} className={`${clasesBoton(variante)} ${className}`} {...resto} />;
});

export function Aviso({ tipo = "error", children }: { tipo?: "error" | "ok" | "info"; children: ReactNode }) {
  const estilos = {
    error: "bg-error-suave text-error",
    ok: "bg-ok-suave text-ok",
    info: "bg-superficie-2 text-tinta-2",
  }[tipo];
  const Icono = { error: TriangleAlert, ok: CircleCheck, info: Info }[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`aparecer mb-4 flex items-start gap-2.5 rounded-md px-3.5 py-3 text-[13.5px] leading-snug ${estilos}`}>
      <Icono aria-hidden="true" className="mt-[1px] h-4 w-4 shrink-0" strokeWidth={1.75} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

interface AreaTextoProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  etiqueta: string;
  error?: string;
  ayuda?: ReactNode;
}

/** Como Campo, pero de varias líneas: enunciados y minimundos. */
export function AreaTexto({ etiqueta, error, ayuda, id, className = "", ...resto }: AreaTextoProps) {
  const idCampo = id ?? resto.name;
  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <label htmlFor={idCampo} className="text-[14px] font-semibold text-tinta">
        {etiqueta}
      </label>
      <textarea
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
        className={`${clasesCampo(error)} resize-y leading-relaxed ${className}`}
        {...resto}
      />
      {error ? (
        <span id={`${idCampo}-error`} className="text-[12.5px] text-error">
          {error}
        </span>
      ) : ayuda ? (
        <span className="text-[12.5px] text-tinta-3">{ayuda}</span>
      ) : null}
    </div>
  );
}
