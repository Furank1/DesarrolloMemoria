import type { InputHTMLAttributes, ReactNode } from "react";

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string;
  error?: string;
  ayuda?: ReactNode;
}

export function Campo({ etiqueta, error, ayuda, id, className = "", ...resto }: CampoProps) {
  const idCampo = id ?? resto.name;
  return (
    <div className="mb-3.5 flex flex-col gap-1.5">
      <label htmlFor={idCampo} className="text-[12.5px] font-semibold text-tinta-2">
        {etiqueta}
      </label>
      <input
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
        className={`w-full rounded-md border bg-superficie px-[11px] py-[9px] text-tinta outline-none transition
          focus:border-acento focus:ring-[3px] focus:ring-acento-suave
          ${error ? "border-error" : "border-linea-2"} ${className}`}
        {...resto}
      />
      {error ? (
        <span id={`${idCampo}-error`} className="text-xs text-error">
          {error}
        </span>
      ) : ayuda ? (
        <span className="text-xs text-tinta-3">{ayuda}</span>
      ) : null}
    </div>
  );
}

export function Boton({
  variante = "primario",
  className = "",
  ...resto
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "normal" | "silencioso" | "peligro" | "peligroSilencioso" }) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-[13.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
  const estilos = {
    primario: "border border-acento bg-acento text-white hover:bg-acento-hover hover:border-acento-hover",
    normal: "border border-linea-2 bg-superficie text-tinta hover:bg-superficie-2",
    silencioso: "border border-transparent bg-transparent text-tinta-2 hover:bg-superficie-2 hover:text-tinta",
    // Acciones irreversibles, como eliminar una cuenta (HU-05).
    peligro: "border border-error bg-error text-white hover:opacity-90",
    peligroSilencioso: "border border-transparent bg-transparent text-error hover:bg-error-suave",
  }[variante];
  return <button className={`${base} ${estilos} ${className}`} {...resto} />;
}

export function Aviso({ tipo = "error", children }: { tipo?: "error" | "ok" | "info"; children: ReactNode }) {
  const estilos = {
    error: "bg-error-suave text-error",
    ok: "bg-ok-suave text-ok",
    info: "bg-superficie-2 text-tinta-2",
  }[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`mb-3.5 rounded-md px-3.5 py-3 text-[13px] ${estilos}`}>
      {children}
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
    <div className="mb-3.5 flex flex-col gap-1.5">
      <label htmlFor={idCampo} className="text-[12.5px] font-semibold text-tinta-2">
        {etiqueta}
      </label>
      <textarea
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
        className={`w-full resize-y rounded-md border bg-superficie px-[11px] py-[9px] leading-relaxed text-tinta outline-none transition
          focus:border-acento focus:ring-[3px] focus:ring-acento-suave
          ${error ? "border-error" : "border-linea-2"} ${className}`}
        {...resto}
      />
      {error ? (
        <span id={`${idCampo}-error`} className="text-xs text-error">
          {error}
        </span>
      ) : ayuda ? (
        <span className="text-xs text-tinta-3">{ayuda}</span>
      ) : null}
    </div>
  );
}
