import type { Variante } from "./modelo";

const E = "var(--color-entidad)";
const R = "var(--color-relacion)";
const A = "var(--color-atributo)";

/** Miniatura de cada elemento de la notación, para la paleta y los menús. */
export function IconoVariante({ variante, className = "h-4 w-[26px]" }: { variante: Variante; className?: string }) {
  const contenido = (() => {
    switch (variante) {
      case "entidad":
        return <rect x="2" y="2" width="22" height="14" rx="1" fill="var(--color-entidad-fondo)" stroke={E} strokeWidth="1.5" />;
      case "entidad-debil":
        return (
          <>
            <rect x="2" y="2" width="22" height="14" rx="1" fill="var(--color-entidad-fondo)" stroke={E} strokeWidth="1.4" />
            <rect x="5" y="5" width="16" height="8" fill="none" stroke={E} strokeWidth="1.2" />
          </>
        );
      case "relacion":
        return <path d="M13 1.5l11 7.5-11 7.5L2 9z" fill="var(--color-relacion-fondo)" stroke={R} strokeWidth="1.5" strokeLinejoin="round" />;
      case "relacion-identificadora":
        return (
          <>
            <path d="M13 1.5l11 7.5-11 7.5L2 9z" fill="var(--color-relacion-fondo)" stroke={R} strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M13 5l6 4-6 4-6-4z" fill="none" stroke={R} strokeWidth="1.2" strokeLinejoin="round" />
          </>
        );
      case "atributo":
        return <ellipse cx="13" cy="9" rx="11" ry="6.5" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.5" />;
      case "atributo-clave":
        return (
          <>
            <ellipse cx="13" cy="9" rx="11" ry="6.5" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.5" />
            <path d="M8 11.5h10" stroke={A} strokeWidth="1.4" />
          </>
        );
      case "atributo-parcial":
        return (
          <>
            <ellipse cx="13" cy="9" rx="11" ry="6.5" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.5" />
            <path d="M8 11.5h10" stroke={A} strokeWidth="1.4" strokeDasharray="2 1.6" />
          </>
        );
      case "atributo-multivaluado":
        return (
          <>
            <ellipse cx="13" cy="9" rx="11" ry="6.5" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.4" />
            <ellipse cx="13" cy="9" rx="7.5" ry="3.8" fill="none" stroke={A} strokeWidth="1.2" />
          </>
        );
      case "atributo-derivado":
        return <ellipse cx="13" cy="9" rx="11" ry="6.5" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.5" strokeDasharray="3 2" />;
      case "atributo-compuesto":
        return (
          <>
            <path d="M9 7.5L4.5 13M9 7.5l8.5 5" stroke={A} strokeWidth="1.1" />
            <ellipse cx="9" cy="5.5" rx="6.5" ry="4" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.3" />
            <ellipse cx="5" cy="13.5" rx="4" ry="2.6" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.1" />
            <ellipse cx="19.5" cy="13" rx="5" ry="3" fill="var(--color-atributo-fondo)" stroke={A} strokeWidth="1.1" />
          </>
        );
    }
  })();
  return (
    <svg viewBox="0 0 26 18" className={`shrink-0 ${className}`} aria-hidden="true">
      {contenido}
    </svg>
  );
}

/** Íconos de trazo para la barra de herramientas. */
export function Icono({ nombre, className = "h-4 w-4" }: { nombre: "menos" | "mas" | "ajustar" | "ayuda" | "cerrar" | "papelera" | "aviso" | "deshacer" | "rehacer" | "check" | "nube"; className?: string }) {
  const trazos = {
    menos: <path d="M5 12h14" />,
    mas: <path d="M12 5v14M5 12h14" />,
    ajustar: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
    ayuda: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17h.01" />
      </>
    ),
    cerrar: <path d="M6 6l12 12M18 6L6 18" />,
    papelera: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
    aviso: (
      <>
        <path d="M12 3l9.5 17H2.5z" />
        <path d="M12 10v4M12 17h.01" />
      </>
    ),
    deshacer: <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" />,
    rehacer: <path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13" />,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
    nube: <path d="M7 18.5h10.5a4 4 0 00.6-7.95A6 6 0 006.4 9.1 4.75 4.75 0 007 18.5z" />,
  }[nombre];
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {trazos}
    </svg>
  );
}
