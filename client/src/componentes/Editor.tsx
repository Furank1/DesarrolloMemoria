import { ArrowLeft, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { transicion } from "../movimiento";
import { Pista } from "./Pista";

/*
 * Piezas comunes de las vistas con diagramador (resolver un ejercicio,
 * práctica libre y diagrama de referencia del docente): bajo la barra superior,
 * el lienzo a todo el ancho y ventanas que flotan sobre él. Lo propio de la
 * vista (cómo volver, el título, su estado y el texto de trabajo) va en una
 * ventana fija a la izquierda, así el diagrama ocupa el resto de la pantalla.
 */

/** Armazón de la vista: el lienzo con sus ventanas flotantes. Ocupa el alto que le deja el Shell. */
export function MarcoEditor({ children }: { children: ReactNode }) {
  return <div className="relative h-full bg-lienzo">{children}</div>;
}

/** Rótulo de una sección dentro de una ventana (por ejemplo, «Minimundo»). */
export const ROTULO_VENTANA = "text-[11px] font-semibold uppercase tracking-[0.08em] text-tinta-3";

/**
 * Ventana fija de la vista, arriba a la izquierda del lienzo. Arriba, cómo
 * volver, las migas, el título y su estado (guardado, terminado, publicado);
 * debajo, el texto de trabajo. No se cierra: su alto se ajusta al contenido,
 * así un texto corto le deja el resto al diagrama, y si es largo se desplaza
 * por dentro sin tapar la barra inferior.
 */
export function VentanaFija({
  etiqueta,
  volver,
  migas,
  titulo,
  estado,
  pie,
  ancho = 340,
  children,
}: {
  /** Nombre accesible de la ventana (el título del ejercicio o diagrama). */
  etiqueta: string;
  volver: { a: string; texto: string };
  migas: ReactNode;
  /** El título: un encabezado o, si se puede editar, un campo. */
  titulo: ReactNode;
  /** Bajo el título: el indicador de guardado y otros estados. */
  estado: ReactNode;
  pie?: ReactNode;
  ancho?: number;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={etiqueta}
      style={{ width: ancho }}
      className="absolute left-4 top-4 z-20 flex max-h-[calc(100%-104px)] max-w-[calc(100%-32px)] flex-col overflow-hidden rounded-xl border border-linea bg-superficie shadow-suave"
    >
      <div className="shrink-0 border-b border-linea px-4 pb-3 pt-2.5">
        <div className="-ml-2 flex items-center gap-1">
          <Pista texto={volver.texto}>
            <Link
              to={volver.a}
              aria-label={volver.texto}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </Link>
          </Pista>
          <nav aria-label="Migas" className="min-w-0 truncate text-[12.5px] text-tinta-3">
            {migas}
          </nav>
        </div>
        <div className="mt-1">{titulo}</div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">{estado}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {pie ? <div className="shrink-0 border-t border-linea bg-fondo/60">{pie}</div> : null}
    </section>
  );
}

/** Separador vertical entre los estados de la ventana fija. */
export function SeparadorEstado() {
  return <span aria-hidden="true" className="h-4 w-px shrink-0 bg-linea" />;
}

/** Clases del título de la ventana fija; el campo editable las comparte para verse igual. */
export const CLASES_TITULO_VENTANA = "font-serif text-[21px] font-normal leading-tight tracking-[-0.01em] text-tinta";

/** Título editable de la ventana fija (práctica libre y editor del docente). */
export function TituloEditable({
  etiqueta,
  valor,
  nombreTransicion,
  onCambio,
  onSalir,
}: {
  etiqueta: string;
  valor: string;
  nombreTransicion: string;
  onCambio: (valor: string) => void;
  onSalir: () => void;
}) {
  return (
    <input
      aria-label={etiqueta}
      style={{ viewTransitionName: nombreTransicion }}
      value={valor}
      maxLength={120}
      onChange={(e) => onCambio(e.target.value)}
      onBlur={onSalir}
      className={`-mx-1.5 block w-[calc(100%+12px)] truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 outline-none hover:border-linea focus:border-acento focus:bg-superficie ${CLASES_TITULO_VENTANA}`}
    />
  );
}

/**
 * Interior de una ventana: el título con su botón de cerrar, el contenido (que
 * se desplaza por dentro si no cabe) y un pie opcional.
 */
export function InteriorVentana({
  id,
  titulo,
  etiquetaCerrar,
  onCerrar,
  extra,
  pie,
  children,
}: {
  id?: string;
  titulo: string;
  etiquetaCerrar: string;
  onCerrar: () => void;
  /** Controles junto al título, antes del botón de cerrar. */
  extra?: ReactNode;
  pie?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={titulo} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 shrink-0 items-center gap-2 border-b border-linea py-1.5 pl-4 pr-1.5">
        <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-tinta">{titulo}</h2>
        {extra}
        <button
          type="button"
          onClick={onCerrar}
          aria-label={etiquetaCerrar}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {pie ? <div className="shrink-0 border-t border-linea bg-fondo/60">{pie}</div> : null}
    </section>
  );
}

/** Lado del botón cerrado; con el borde, deja el ícono de 18 px centrado. */
const LADO_BOTON = 44;

/** Margen que la ventana deja abajo, para no tapar la barra inferior del diagramador (16 arriba + 88). */
const MARGEN_VERTICAL = 104;

/**
 * Ventana que se despliega desde un botón flotante, en la esquina superior
 * derecha del lienzo. Botón y ventana son una sola superficie: lo que se anima
 * es su ancho y su alto reales, nunca una escala, así que ni el borde ni el
 * ícono ni el texto se estiran en ningún cuadro. El contenido de la ventana se
 * dibuja desde el principio con su tamaño final, anclado a la derecha, y la
 * superficie lo va descubriendo al crecer; al cerrarse, lo tapa al encogerse.
 *
 * Cerrado, el botón muestra solo el ícono y se extiende con su nombre al pasar
 * el cursor o al llegar con el teclado. Al cerrar la ventana, el foco vuelve a él.
 */
export function VentanaDesplegable({
  abierta,
  onAbrir,
  ancho,
  idVentana,
  icono,
  texto,
  etiquetaBoton,
  insignia,
  recorrido,
  children,
}: {
  abierta: boolean;
  onAbrir: () => void;
  ancho: number;
  /** Id de la ventana, para el aria-controls del botón. */
  idVentana: string;
  icono: ReactNode;
  /** Nombre visible del botón al extenderse. */
  texto: string;
  /** Nombre accesible del botón (puede sumar, por ejemplo, cuántas hay). */
  etiquetaBoton: string;
  /** Número en la esquina del botón cerrado; nada si es 0. */
  insignia?: number;
  /** Marca para el recorrido guiado. */
  recorrido?: string;
  /** El interior de la ventana (normalmente un InteriorVentana). */
  children: ReactNode;
}) {
  const superficie = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const [sobre, setSobre] = useState(false);
  const [enfocado, setEnfocado] = useState(false);
  const [anchoExtendido, setAnchoExtendido] = useState(LADO_BOTON);
  const [altoMaximo, setAltoMaximo] = useState<number | undefined>(undefined);
  const extendido = !abierta && (sobre || enfocado);

  // El alto máximo sigue al del lienzo, que cambia con la ventana del navegador.
  useEffect(() => {
    const marco = superficie.current?.offsetParent;
    if (!marco) return;
    const medir = () => setAltoMaximo(Math.max(160, marco.clientHeight - MARGEN_VERTICAL));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(marco);
    return () => observador.disconnect();
  }, []);

  // El ancho extendido se mide al extenderse: el nombre puede cambiar de ancho al terminar de cargar la fuente.
  const medirBoton = () => {
    if (boton.current) setAnchoExtendido(Math.max(LADO_BOTON, boton.current.offsetWidth + 2));
  };

  // Al cerrarse, el foco vuelve al botón (ya montado en ese mismo cambio).
  const abiertaAntes = useRef(abierta);
  useEffect(() => {
    if (abiertaAntes.current && !abierta) boton.current?.focus({ preventScroll: true });
    abiertaAntes.current = abierta;
  }, [abierta]);

  // Abrir y cerrar llevan su propio ritmo; extenderse con el cursor es una respuesta más breve.
  const cambio = abiertaAntes.current !== abierta;
  const ritmo = cambio ? (abierta ? transicion("lenta") : transicion("normal")) : transicion("normal");

  return (
    <>
      <m.div
        ref={superficie}
        data-recorrido={recorrido}
        initial={false}
        animate={{
          width: abierta ? ancho : extendido ? anchoExtendido : LADO_BOTON,
          height: abierta ? "auto" : LADO_BOTON,
        }}
        transition={ritmo}
        onPointerEnter={() => {
          medirBoton();
          setSobre(true);
        }}
        onPointerLeave={() => setSobre(false)}
        style={{ maxWidth: "calc(100% - 32px)" }}
        className="absolute right-4 top-4 z-20 flex flex-col items-end overflow-hidden rounded-xl border border-linea bg-superficie shadow-suave"
      >
        <AnimatePresence initial={false}>
          {abierta ? (
            <m.div
              key="ventana"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: transicion("normal", 0.05) }}
              exit={{ opacity: 0, transition: transicion("rapida") }}
              // Tamaño final desde el primer cuadro: la superficie lo descubre, no lo deforma. El ancho descuenta su borde.
              style={{ width: ancho - 2, maxWidth: "calc(100vw - 34px)", maxHeight: altoMaximo }}
              className="flex shrink-0 flex-col"
            >
              {children}
            </m.div>
          ) : (
            <m.button
              key="boton"
              ref={boton}
              type="button"
              aria-label={etiquetaBoton}
              aria-expanded={false}
              aria-controls={idVentana}
              onClick={onAbrir}
              onFocus={(e) => {
                let visible = true;
                try {
                  visible = e.currentTarget.matches(":focus-visible");
                } catch {
                  // Un navegador sin :focus-visible: se extiende igual.
                }
                if (visible) {
                  medirBoton();
                  setEnfocado(true);
                }
              }}
              onBlur={() => setEnfocado(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: transicion("rapida", 0.12) }}
              exit={{ opacity: 0, transition: transicion("rapida") }}
              className="absolute left-0 top-0 flex h-[42px] items-center whitespace-nowrap pl-[12px] pr-[14px] text-tinta outline-none transition-colors hover:bg-superficie-2 focus-visible:bg-superficie-2"
            >
              <span aria-hidden="true" className="grid h-[18px] w-[18px] shrink-0 place-items-center text-acento">
                {icono}
              </span>
              <span
                aria-hidden="true"
                className={`pl-2 text-[14px] font-medium transition-opacity duration-[var(--dur-normal)] ease-[var(--curva)] ${extendido ? "opacity-100" : "opacity-0"}`}
              >
                {texto}
              </span>
            </m.button>
          )}
        </AnimatePresence>
      </m.div>
      {/* La insignia va fuera de la superficie, que recorta lo que sobresale. */}
      <AnimatePresence>
        {!abierta && insignia ? (
          <m.span
            key="insignia"
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1, transition: transicion("normal", 0.15) }}
            exit={{ opacity: 0, scale: 0.6, transition: transicion("rapida") }}
            className="pointer-events-none absolute right-[10px] top-[10px] z-20 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-superficie bg-acento px-1 text-[10.5px] font-semibold tabular-nums text-sobre-intenso"
          >
            {insignia}
          </m.span>
        ) : null}
      </AnimatePresence>
    </>
  );
}
