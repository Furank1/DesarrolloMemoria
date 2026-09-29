import { Check, CircleHelp, Cloud, LoaderCircle, Map, Minus, PenLine, Plus, Redo2, Scan, Trash2, TriangleAlert, Undo2, Workflow, X } from "lucide-react";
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

const ICONOS = {
  menos: Minus,
  mas: Plus,
  ajustar: Scan,
  ayuda: CircleHelp,
  cerrar: X,
  papelera: Trash2,
  aviso: TriangleAlert,
  deshacer: Undo2,
  rehacer: Redo2,
  check: Check,
  nube: Cloud,
  girando: LoaderCircle,
  mapa: Map,
  ordenar: Workflow,
  trazo: PenLine,
} as const;

export type NombreIcono = keyof typeof ICONOS;

/** Íconos de interfaz (Lucide), con el mismo grosor de trazo en toda la plataforma. */
export function Icono({ nombre, className = "h-4 w-4" }: { nombre: NombreIcono; className?: string }) {
  const Componente = ICONOS[nombre];
  return <Componente aria-hidden="true" className={`shrink-0 ${className}`} strokeWidth={1.75} />;
}
