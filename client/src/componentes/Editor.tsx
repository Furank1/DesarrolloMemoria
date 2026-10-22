import { ArrowLeft, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Pista } from "./Pista";

/*
 * Piezas comunes de las vistas con diagramador (resolver un ejercicio,
 * práctica libre, diagrama de referencia del docente y solución de un
 * integrante). Como una lámina: una cabecera a todo el ancho (cómo volver, las
 * migas, el título y su estado), el texto de trabajo acoplado a la izquierda,
 * el lienzo al centro y, si la vista lo tiene, un panel acoplado a la derecha.
 * Nada flota sobre el diagrama salvo lo propio del lienzo.
 *
 * El marco es una grilla: cada pieza se ubica por sus clases, no por el orden
 * en que la vista la escribe. En pantallas angostas las piezas se apilan.
 */

/** Armazón de la vista: la grilla de la lámina. Ocupa el alto que le deja el Shell. */
export function MarcoEditor({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid h-full grid-cols-1 grid-rows-[auto_auto_minmax(0,1fr)] bg-fondo md:grid-cols-[auto_minmax(0,1fr)_auto] md:grid-rows-[auto_minmax(0,1fr)]">
      {children}
    </div>
  );
}

/** Clases de la celda del lienzo: la vista envuelve su Diagramador en ella. */
export const CLASE_LIENZO = "relative min-h-[420px] min-w-0 row-start-3 md:col-start-2 md:row-start-2 md:min-h-0";

/** Rótulo de una sección dentro de un panel (por ejemplo, «Enunciado»). */
export const ROTULO_VENTANA = "rotulo";

/**
 * La cabecera y el panel izquierdo de la vista. Arriba, cómo volver, las
 * migas, el título y su estado (guardado, terminado, publicado); a la
 * izquierda, el texto de trabajo, que se desplaza por dentro si es largo, y un
 * pie opcional.
 */
export function VentanaFija({
  etiqueta,
  volver,
  migas,
  titulo,
  estado,
  pie,
  ancho = 300,
  children,
}: {
  /** Nombre accesible del panel (el título del ejercicio o diagrama). */
  etiqueta: string;
  volver: { a: string; texto: string };
  migas: ReactNode;
  /** El título: un encabezado o, si se puede editar, un campo. */
  titulo: ReactNode;
  /** A la derecha de la cabecera: el indicador de guardado y otros estados. */
  estado: ReactNode;
  pie?: ReactNode;
  ancho?: number;
  children: ReactNode;
}) {
  return (
    <>
      <header className="row-start-1 flex min-h-[52px] min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b-[1.5px] border-tinta px-4 py-2 md:col-start-1 md:col-end-3 md:px-5">
        <Pista texto={volver.texto}>
          <Link
            to={volver.a}
            aria-label={volver.texto}
            className="grid h-8 w-8 shrink-0 place-items-center border-[1.5px] border-tinta text-tinta transition-colors hover:bg-superficie-2"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </Pista>
        <nav aria-label="Migas" className="min-w-0 truncate font-mono text-[12px] text-tinta-3">
          {migas}
        </nav>
        <div className="min-w-0 max-w-full">{titulo}</div>
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1.5">{estado}</div>
      </header>
      <section
        aria-label={etiqueta}
        style={{ "--ancho": `${ancho}px` } as React.CSSProperties}
        className="row-start-2 flex max-h-[35vh] min-h-0 flex-col border-b border-tinta bg-fondo md:col-start-1 md:row-start-2 md:max-h-none md:w-[var(--ancho)] md:border-b-0 md:border-r"
      >
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {pie ? <div className="shrink-0 border-t border-tinta">{pie}</div> : null}
      </section>
    </>
  );
}

/** Separador vertical entre los estados de la cabecera. */
export function SeparadorEstado() {
  return <span aria-hidden="true" className="h-4 w-px shrink-0 bg-linea" />;
}

/** Clases del título de la cabecera; el campo editable las comparte para verse igual. */
export const CLASES_TITULO_VENTANA = "text-[17px] font-semibold leading-tight text-tinta";

/** Título editable de la cabecera (práctica libre y editor del docente). */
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
      className={`-mx-1.5 block w-[min(420px,100%)] truncate rounded-sm border border-transparent bg-transparent px-1.5 py-0.5 outline-none hover:border-linea focus:border-tinta focus:bg-superficie ${CLASES_TITULO_VENTANA}`}
    />
  );
}

/**
 * Interior del panel derecho: el título con su botón para cerrarlo, a la
 * altura de la cabecera; el contenido, que se desplaza por dentro, y un pie
 * opcional.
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
      <div className="flex min-h-[52px] shrink-0 items-center gap-2 border-b-[1.5px] border-tinta py-1.5 pl-5 pr-2">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-tinta">{titulo}</h2>
        {extra}
        <button
          type="button"
          onClick={onCerrar}
          aria-label={etiquetaCerrar}
          className="grid h-8 w-8 shrink-0 place-items-center text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta"
        >
          <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {pie ? <div className="shrink-0 border-t border-tinta">{pie}</div> : null}
    </section>
  );
}

/** Id del panel que se acaba de cerrar: su botón, al volver a montarse en la cabecera, recupera el foco. */
let focoPendiente: string | null = null;

/**
 * Panel acoplado a la derecha del lienzo. Abierto, ocupa todo el alto, con su
 * título a la altura de la cabecera; cerrado no ocupa nada, y se abre desde su
 * BotonDesplegable, que la vista pone en la cabecera. En pantallas angostas
 * cubre la vista.
 */
export function VentanaDesplegable({
  abierta,
  ancho,
  idVentana,
  recorrido,
  children,
}: {
  abierta: boolean;
  ancho: number;
  /** Id del panel, el mismo que usa su botón. */
  idVentana: string;
  /** Marca para el recorrido guiado. */
  recorrido?: string;
  /** El interior del panel (normalmente un InteriorVentana). */
  children: ReactNode;
}) {
  // Al cerrarse, el foco vuelve a su botón. Es un efecto de diseño para que quede anotado antes de que el botón, ya montado, lo busque.
  const abiertaAntes = useRef(abierta);
  useLayoutEffect(() => {
    if (abiertaAntes.current && !abierta) focoPendiente = idVentana;
    abiertaAntes.current = abierta;
  }, [abierta, idVentana]);

  if (!abierta) return null;
  return (
    <div
      data-recorrido={recorrido}
      style={{ "--ancho": `${ancho}px` } as React.CSSProperties}
      className="flex min-h-0 flex-col bg-superficie max-md:fixed max-md:inset-0 max-md:z-40 md:col-start-3 md:row-start-1 md:row-end-3 md:w-[var(--ancho)] md:border-l md:border-tinta"
    >
      {children}
    </div>
  );
}

/** El botón de la cabecera que abre un panel acoplado; muestra su nombre y, si hay, cuántas hay. */
export function BotonDesplegable({
  onAbrir,
  idVentana,
  icono,
  texto,
  etiqueta,
  insignia,
  recorrido,
}: {
  onAbrir: () => void;
  idVentana: string;
  icono: ReactNode;
  texto: string;
  /** Nombre accesible (puede sumar, por ejemplo, cuántas hay). */
  etiqueta: string;
  insignia?: number;
  recorrido?: string;
}) {
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focoPendiente === idVentana) {
      focoPendiente = null;
      boton.current?.focus({ preventScroll: true });
    }
  }, [idVentana]);
  return (
    <button
      ref={boton}
      type="button"
      data-recorrido={recorrido}
      aria-label={etiqueta}
      aria-expanded={false}
      aria-controls={idVentana}
      onClick={onAbrir}
      className="inline-flex h-9 items-center gap-2 whitespace-nowrap border-[1.5px] border-tinta px-3 text-[13.5px] font-medium text-tinta transition-colors hover:bg-superficie-2"
    >
      <span aria-hidden="true" className="grid h-4 w-4 shrink-0 place-items-center">
        {icono}
      </span>
      <span aria-hidden="true">{texto}</span>
      {insignia ? (
        <span aria-hidden="true" className="font-mono text-[12px] font-normal tabular-nums text-tinta-3">
          {insignia}
        </span>
      ) : null}
    </button>
  );
}
