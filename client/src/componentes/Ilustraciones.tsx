import type { ReactNode } from "react";

/*
 * Ilustraciones hechas con las propias figuras de Chen, en los tres tonos de
 * la notación. Su trazo se dibuja al aparecer (clase .trazar con pathLength).
 * Acompañan los estados vacíos, los errores y las secciones que aún no están.
 */

const E = { fill: "var(--color-entidad-fondo)", stroke: "var(--color-entidad)" };
const R = { fill: "var(--color-relacion-fondo)", stroke: "var(--color-relacion)" };
const A = { fill: "var(--color-atributo-fondo)", stroke: "var(--color-atributo)" };
const LINEA = { stroke: "var(--color-linea-2)", strokeWidth: 1.5, strokeLinecap: "round" as const };
const trazo = (retraso = 0) => ({ pathLength: 1, className: "trazar", style: { animationDelay: `${retraso}s` } });

function Lienzo({ ancho, alto, children, className = "" }: { ancho: number; alto: number; children: ReactNode; className?: string }) {
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} fill="none" className={`mx-auto ${className}`} style={{ width: ancho, height: alto }} aria-hidden="true">
      {children}
    </svg>
  );
}

/** Un DER mínimo: una entidad con su atributo, conectada a una relación que espera más. */
export function IlustracionVacio({ className }: { className?: string }) {
  return (
    <Lienzo ancho={150} alto={64} className={className}>
      <path d="M52 40h22" {...LINEA} {...trazo(0.3)} />
      <path d="M30 28V17" {...LINEA} {...trazo(0.45)} />
      <rect x="8" y="28" width="44" height="24" rx="1.5" strokeWidth={1.5} {...E} {...trazo()} />
      <path d="M96 25l22 15-22 15-22-15z" strokeWidth={1.5} strokeLinejoin="round" {...R} {...trazo(0.15)} />
      <ellipse cx="30" cy="9.5" rx="17" ry="7.5" strokeWidth={1.5} {...A} {...trazo(0.5)} />
      <path d="M118 40h24" {...LINEA} strokeDasharray="2 4" />
    </Lienzo>
  );
}

/** Una conexión cortada: algo no llegó a su destino (errores de carga o de conexión). */
export function IlustracionError({ className }: { className?: string }) {
  return (
    <Lienzo ancho={170} alto={64} className={className}>
      <rect x="6" y="20" width="48" height="26" rx="1.5" strokeWidth={1.5} {...E} {...trazo()} />
      <path d="M54 33h26" {...LINEA} {...trazo(0.3)} />
      <path d="M94 33h22" {...LINEA} {...trazo(0.45)} />
      <path d="M84 24l6 8-6 3 6 8" stroke="var(--color-error)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" {...trazo(0.6)} />
      <path d="M140 18l24 15-24 15-24-15z" strokeWidth={1.5} strokeLinejoin="round" {...R} {...trazo(0.15)} />
    </Lienzo>
  );
}

/** Una entidad sola, con conexiones que no llevan a ninguna parte: página no encontrada. */
export function IlustracionNoEncontrada({ className }: { className?: string }) {
  return (
    <Lienzo ancho={200} alto={110} className={className}>
      <path d="M100 55L28 18M100 55l72-37M100 55L30 96M100 55l70 41" {...LINEA} strokeDasharray="3 5" />
      <ellipse cx="22" cy="14" rx="14" ry="7" strokeWidth={1.4} {...A} strokeDasharray="3 3" />
      <ellipse cx="178" cy="14" rx="14" ry="7" strokeWidth={1.4} {...A} strokeDasharray="3 3" />
      <path d="M30 86l12 9-12 9-12-9z" strokeWidth={1.4} strokeLinejoin="round" {...R} strokeDasharray="3 3" />
      <path d="M170 86l12 9-12 9-12-9z" strokeWidth={1.4} strokeLinejoin="round" {...R} strokeDasharray="3 3" />
      <rect x="66" y="38" width="68" height="34" rx="2" strokeWidth={1.6} {...E} {...trazo()} />
      <path d="M94 50a6 6 0 1112 2c0 3-6 4-6 7M100 63v.01" stroke="var(--color-entidad)" strokeWidth={1.8} strokeLinecap="round" {...trazo(0.5)} />
    </Lienzo>
  );
}

/** Un diagrama a medio trazar, con figuras aún punteadas: una sección que viene. */
export function IlustracionProximamente({ className }: { className?: string }) {
  return (
    <Lienzo ancho={210} alto={90} className={className}>
      <path d="M58 58h40M142 58h-4" {...LINEA} {...trazo(0.35)} />
      <path d="M36 44V27" {...LINEA} {...trazo(0.5)} />
      <rect x="8" y="44" width="52" height="28" rx="1.5" strokeWidth={1.5} {...E} {...trazo()} />
      <ellipse cx="36" cy="16" rx="20" ry="9" strokeWidth={1.5} {...A} {...trazo(0.6)} />
      <path d="M120 40l24 18-24 18-24-18z" strokeWidth={1.5} strokeLinejoin="round" {...R} {...trazo(0.2)} />
      <rect x="150" y="44" width="52" height="28" rx="1.5" strokeWidth={1.4} fill="none" stroke="var(--color-linea-2)" strokeDasharray="4 4" />
      <path d="M144 58h6" {...LINEA} strokeDasharray="2 3" />
    </Lienzo>
  );
}

/** Estado vacío, de error o de sección pendiente: ilustración, título en serif, texto y acción. */
export function EstadoIlustrado({ ilustracion, titulo, children, accion }: { ilustracion: ReactNode; titulo: string; children?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-linea-2 bg-superficie/70 px-8 py-14 text-center">
      <div className="mb-6">{ilustracion}</div>
      <h2 className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">{titulo}</h2>
      {children ? <div className="mx-auto mt-2 max-w-[460px] text-[14.5px] leading-relaxed text-tinta-2">{children}</div> : null}
      {accion ? <div className="mt-6 flex justify-center">{accion}</div> : null}
    </div>
  );
}
