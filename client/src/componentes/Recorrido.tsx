import { m } from "motion/react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RESORTE } from "../movimiento";
import { Boton } from "./Formulario";

/*
 * Recorrido guiado: oscurece la página salvo la zona que se explica (una
 * máscara SVG con un hueco que se desliza de paso en paso) y muestra una
 * tarjeta al lado. Esc lo cierra; las flechas avanzan y retroceden.
 */

export interface PasoRecorrido {
  /** Selector del elemento que se destaca (por ejemplo, [data-recorrido="paleta"]). */
  selector: string;
  titulo: string;
  texto: ReactNode;
  /** Dónde va la tarjeta respecto del elemento; "dentro" la pone en su esquina superior izquierda. */
  lado: "derecha" | "izquierda" | "arriba" | "abajo" | "dentro";
}

interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

const HOLGURA = 8;
const ANCHO_TARJETA = 330;
const MARGEN = 16;

function cajaDe(selector: string): Caja | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left - HOLGURA, y: r.top - HOLGURA, ancho: r.width + HOLGURA * 2, alto: r.height + HOLGURA * 2 };
}

function posicionTarjeta(c: Caja, lado: PasoRecorrido["lado"], altoTarjeta: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const acotar = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));
  let x: number;
  let y: number;
  switch (lado) {
    case "derecha":
      x = c.x + c.ancho + MARGEN;
      y = c.y;
      break;
    case "izquierda":
      x = c.x - ANCHO_TARJETA - MARGEN;
      y = c.y;
      break;
    case "arriba":
      x = c.x + c.ancho - ANCHO_TARJETA;
      y = c.y - altoTarjeta - MARGEN;
      break;
    case "abajo":
      x = c.x + c.ancho - ANCHO_TARJETA;
      y = c.y + c.alto + MARGEN;
      break;
    default:
      x = c.x + 24;
      y = c.y + 24;
  }
  return { x: acotar(x, MARGEN, vw - ANCHO_TARJETA - MARGEN), y: acotar(y, MARGEN, vh - altoTarjeta - MARGEN) };
}

export function Recorrido({ pasos, onCerrar }: { pasos: PasoRecorrido[]; onCerrar: () => void }) {
  const [indice, setIndice] = useState(0);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [altoTarjeta, setAltoTarjeta] = useState(200);
  const tarjeta = useRef<HTMLDivElement>(null);
  const siguienteRef = useRef<HTMLButtonElement>(null);
  const idTitulo = useId();
  const idMascara = useId();
  const paso = pasos[indice]!;
  const ultimo = indice === pasos.length - 1;

  const medir = useCallback(() => setCaja(cajaDe(paso.selector)), [paso.selector]);
  useLayoutEffect(() => {
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [medir]);
  useLayoutEffect(() => {
    if (tarjeta.current) setAltoTarjeta(tarjeta.current.offsetHeight);
  }, [indice]);
  useEffect(() => siguienteRef.current?.focus(), [indice]);

  const avanzar = useCallback(() => (ultimo ? onCerrar() : setIndice((i) => i + 1)), [ultimo, onCerrar]);
  const retroceder = useCallback(() => setIndice((i) => Math.max(0, i - 1)), []);
  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
      else if (e.key === "ArrowRight") avanzar();
      else if (e.key === "ArrowLeft") retroceder();
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    // En captura: el recorrido atiende estas teclas antes que el diagramador.
    document.addEventListener("keydown", alPresionar, true);
    return () => document.removeEventListener("keydown", alPresionar, true);
  }, [avanzar, retroceder, onCerrar]);

  const c = caja ?? { x: window.innerWidth / 2, y: window.innerHeight / 2, ancho: 0, alto: 0 };
  const pos = posicionTarjeta(c, paso.lado, altoTarjeta);

  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <svg aria-hidden="true" className="velo absolute inset-0 h-full w-full">
        <defs>
          <mask id={idMascara}>
            <rect width="100%" height="100%" fill="white" />
            <m.rect initial={false} animate={{ attrX: c.x, attrY: c.y, width: c.ancho, height: c.alto }} transition={RESORTE.suave} rx={12} fill="black" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="var(--color-velo)" mask={`url(#${idMascara})`} />
        <m.rect
          initial={false}
          animate={{ attrX: c.x, attrY: c.y, width: c.ancho, height: c.alto }}
          transition={RESORTE.suave}
          rx={12}
          fill="none"
          stroke="var(--color-acento)"
          strokeWidth={2}
        />
      </svg>
      <m.div
        ref={tarjeta}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        initial={{ opacity: 0, x: pos.x, y: pos.y + 8 }}
        animate={{ opacity: 1, x: pos.x, y: pos.y }}
        transition={RESORTE.suave}
        className="absolute left-0 top-0 rounded-xl border border-linea bg-superficie p-5 shadow-[var(--sombra-dialogo)]"
        style={{ width: ANCHO_TARJETA }}
      >
        <p className="text-[12px] font-medium text-acento">
          Paso {indice + 1} de {pasos.length}
        </p>
        <h2 id={idTitulo} className="mt-1 font-serif text-[20px] font-normal leading-tight tracking-[-0.01em] text-tinta">
          {paso.titulo}
        </h2>
        <div className="mt-2 text-[13.5px] leading-relaxed text-tinta-2">{paso.texto}</div>
        <div className="mt-5 flex items-center gap-2">
          <Boton variante="silencioso" className="-ml-2 !px-2" onClick={onCerrar}>
            Omitir
          </Boton>
          <div className="flex-1" />
          {indice > 0 ? (
            <Boton variante="normal" onClick={retroceder}>
              Anterior
            </Boton>
          ) : null}
          <Boton ref={siguienteRef} onClick={avanzar}>
            {ultimo ? "Terminar" : "Siguiente"}
          </Boton>
        </div>
        <div className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
          {pasos.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === indice ? "w-5 bg-acento" : "w-1.5 bg-linea-2"}`} />
          ))}
        </div>
      </m.div>
    </div>,
    document.body,
  );
}
