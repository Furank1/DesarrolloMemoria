import type { InputHTMLAttributes, ReactNode } from "react";

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string;
  error?: string;
  ayuda?: ReactNode;
}

/** Clases comunes de los campos de texto: fondo claro, borde cálido y anillo arcilla al enfocar. */
export function clasesCampo(error?: string) {
  return `w-full rounded-md border bg-superficie px-3 py-[9px] text-[14px] text-tinta outline-none transition placeholder:text-tinta-3
    hover:border-tinta-3/60 focus:border-acento focus:ring-[3px] focus:ring-acento-suave
    ${error ? "border-error" : "border-linea-2"}`;
}

export function Campo({ etiqueta, error, ayuda, id, className = "", ...resto }: CampoProps) {
  const idCampo = id ?? resto.name;
  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <label htmlFor={idCampo} className="text-[13px] font-medium text-tinta">
        {etiqueta}
      </label>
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

export type VarianteBoton = "primario" | "normal" | "silencioso" | "peligro" | "peligroSilencioso";

/** Clases de un botón; también las usan los enlaces con aspecto de botón. */
export function clasesBoton(variante: VarianteBoton = "primario") {
  const base =
    "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-[13.5px] font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 disabled:cursor-not-allowed disabled:opacity-45";
  const estilos = {
    // Pizarra con texto marfil: la acción principal de cada vista.
    primario: "border border-pizarra bg-pizarra text-marfil shadow-hoja hover:bg-pizarra-hover hover:border-pizarra-hover",
    normal: "border border-linea-2 bg-superficie text-tinta shadow-hoja hover:border-tinta-3/50 hover:bg-superficie-2/60",
    silencioso: "border border-transparent bg-transparent text-tinta-2 hover:bg-superficie-2 hover:text-tinta",
    // Acciones irreversibles, como eliminar una cuenta (HU-05).
    peligro: "border border-error bg-error text-sobre-intenso hover:brightness-95",
    peligroSilencioso: "border border-transparent bg-transparent text-error hover:bg-error-suave",
  }[variante];
  return `${base} ${estilos}`;
}

export function Boton({
  variante = "primario",
  className = "",
  ...resto
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: VarianteBoton }) {
  return <button className={`${clasesBoton(variante)} ${className}`} {...resto} />;
}

export function Aviso({ tipo = "error", children }: { tipo?: "error" | "ok" | "info"; children: ReactNode }) {
  const estilos = {
    error: "bg-error-suave text-error",
    ok: "bg-ok-suave text-ok",
    info: "bg-superficie-2 text-tinta-2",
  }[tipo];
  const icono = {
    error: <path d="M12 8v5M12 16.5v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />,
    ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8v.01" />
      </>
    ),
  }[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`aparecer mb-4 flex items-start gap-2.5 rounded-md px-3.5 py-3 text-[13.5px] leading-snug ${estilos}`}>
      <svg viewBox="0 0 24 24" className="mt-[1px] h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icono}
      </svg>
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
      <label htmlFor={idCampo} className="text-[13px] font-medium text-tinta">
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
