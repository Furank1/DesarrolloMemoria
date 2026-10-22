import { observacionesPorAtender, PROVEEDORES, ProveedorIA, type AccesoIA, type Observacion, type Retroalimentacion } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Info, KeyRound, Loader2, RotateCw, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import { Link } from "react-router-dom";
import { InteriorVentana } from "../componentes/Editor";
import { Hueso } from "../componentes/Esqueletos";
import { clasesBoton } from "../componentes/Formulario";
import { Pista } from "../componentes/Pista";
import type { ControlDiagramador } from "../diagramador/Diagramador";
import { ENTRADA, transicion } from "../movimiento";
import { fechaRelativa } from "../utilidades/fechas";
import { Generando } from "./Generando";
import { TarjetaObservacion } from "./TarjetaObservacion";
import type { EstadoPeticion } from "./useRetroalimentacion";

/** Qué ofrecer ante cada motivo de error (HU-22). */
function accionesDe(codigo?: string): { acceso?: string; reintentar?: boolean } {
  switch (codigo) {
    case "sin-acceso":
    case "acceso-ilegible":
    case "clave-invalida":
    case "sin-permiso":
    case "sin-credito":
      return { acceso: "Revisar mi acceso a IA" };
    case "modelo-no-disponible":
    case "rechazo-del-modelo":
      return { acceso: "Elegir otro modelo" };
    case "respuesta-invalida":
    case "respuesta-cortada":
      return { acceso: "Elegir otro modelo", reintentar: true };
    case "tiempo-agotado":
    case "proveedor-no-disponible":
    case undefined:
      return { reintentar: true };
    default:
      return {};
  }
}

const nombreProveedor = (p: string) => {
  const r = ProveedorIA.safeParse(p);
  return r.success ? PROVEEDORES[r.data].nombre : p;
};

/**
 * HU-19 a HU-22. Interior de la ventana de retroalimentación de la vista de
 * resolución, que se despliega sobre el lienzo desde su botón: pedirla, esperarla, leerla junto al diagrama
 * y recorrer las anteriores.
 */
export function PanelRetroalimentacion({
  id,
  onCerrar,
  acceso,
  historial,
  errorHistorial,
  peticion,
  onPedir,
  onCancelar,
  huellaActual,
  idsActuales,
  diagramaVacio,
  notacion,
  control,
  terminado = false,
  onMarcarTerminado,
}: {
  id?: string;
  onCerrar: () => void;
  acceso: AccesoIA | null;
  historial: Retroalimentacion[] | null;
  errorHistorial: string | null;
  peticion: EstadoPeticion;
  onPedir: () => void;
  onCancelar: () => void;
  huellaActual: string;
  idsActuales: ReadonlySet<string>;
  diagramaVacio: boolean;
  /** Observaciones de notación del diagrama actual: mientras haya alguna, no se puede pedir (HU-19). */
  notacion: readonly Observacion[];
  control: RefObject<ControlDiagramador | null>;
  /** Si la solución ya está marcada como terminada (HU-13). */
  terminado?: boolean;
  /** Marcarla como terminada desde aquí, cuando la última revisión no dejó nada por atender. */
  onMarcarTerminado?: () => void;
}) {
  const [indice, setIndice] = useState<number | null>(null);
  const total = historial?.length ?? 0;
  // Al llegar una nueva, se muestra la más reciente.
  useEffect(() => setIndice(null), [total]);
  // Al cerrar la ventana, no quedan marcas en el lienzo.
  useEffect(() => () => control.current?.marcar(null), [control]);

  const ventana = (contenido: React.ReactNode, extras?: { extra?: React.ReactNode; pie?: React.ReactNode }) => (
    <InteriorVentana id={id} titulo="Retroalimentación" etiquetaCerrar="Cerrar la retroalimentación" onCerrar={onCerrar} extra={extras?.extra} pie={extras?.pie}>
      {contenido}
    </InteriorVentana>
  );

  if (!acceso) {
    return ventana(
      <div className="space-y-3 p-4" role="status" aria-label="Cargando">
        <Hueso className="h-9 rounded-md" />
        <Hueso className="h-24 rounded-md" />
      </div>,
    );
  }

  if (acceso.estado !== "listo") {
    return ventana(<SinAcceso ilegible={acceso.estado === "ilegible"} />);
  }

  const actual = historial && total ? historial[indice ?? total - 1]! : null;
  const generando = peticion.fase === "generando";
  const cambio = actual && actual.huella !== huellaActual;
  // La última revisión, sobre el diagrama tal como está y sin nada por atender: la solución puede estar lista.
  const lista = !!actual && (indice === null || indice === total - 1) && !cambio && observacionesPorAtender(actual) === 0 && !terminado && !!onMarcarTerminado;

  const pie = (
    <div className="flex flex-col gap-2 px-3.5 pb-3.5 pt-3">
      <Pista texto="Pedir retroalimentación sobre tu diagrama" atajo="Ctrl+Enter">
        <button
          type="button"
          onClick={onPedir}
          disabled={generando || diagramaVacio || notacion.length > 0}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-acento px-3.5 text-[14px] font-medium text-sobre-intenso transition-colors hover:bg-acento-hover disabled:cursor-default disabled:bg-acento/45"
        >
          {generando ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} /> : <Sparkles aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
          Revisar
        </button>
      </Pista>
      <p className="flex items-center justify-between gap-2 text-[11.5px] text-tinta-3">
        <span className="min-w-0 truncate">
          {acceso.proveedor ? PROVEEDORES[acceso.proveedor].nombre : ""} · <span className="font-mono">{acceso.modelo}</span>
        </span>
        <Pista texto="Las pistas las escribe un modelo de lenguaje y pueden contener imprecisiones. Contrástalas siempre con el minimundo.">
          <span tabIndex={0} className="inline-flex shrink-0 cursor-help items-center gap-1 rounded-full bg-superficie-2 px-2 py-[2px] font-medium text-tinta-2 outline-none focus-visible:ring-2 focus-visible:ring-acento-suave">
            <Info aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
            Apoyo automatizado
          </span>
        </Pista>
      </p>
    </div>
  );

  return ventana(
    <>
      {diagramaVacio ? (
        <p className="mx-4 mt-3.5 text-[12.5px] text-tinta-3">Agrega al menos una entidad para poder pedirla.</p>
      ) : notacion.length ? (
        <div className="px-4 pt-3.5">
          <NotacionPendiente observaciones={notacion} control={control} />
        </div>
      ) : null}
      <AnimatePresence mode="wait" initial={false}>
        {peticion.fase === "generando" ? (
          <m.div key="generando" {...ENTRADA} transition={transicion("normal")}>
            <Generando desde={peticion.desde} onCancelar={onCancelar} />
          </m.div>
        ) : (
          <m.div key={`r-${actual?.id ?? "nada"}`} {...ENTRADA} transition={transicion("normal")} className="px-4 py-4">
            {peticion.fase === "error" ? <ErrorPeticion mensaje={peticion.mensaje} codigo={peticion.codigo} onReintentar={onPedir} /> : null}
            {errorHistorial ? <p className="mb-3 text-[12.5px] text-error">{errorHistorial}</p> : null}
            {!historial && !errorHistorial ? (
              <div className="space-y-2" role="status" aria-label="Cargando el historial">
                <Hueso className="h-4 w-3/4 rounded" />
                <Hueso className="h-16 rounded-md" />
              </div>
            ) : actual ? (
              <>
                <Navegacion total={total} posicion={(indice ?? total - 1) + 1} fecha={actual.creadoEn} onIr={(n) => setIndice(n - 1)} />
                {cambio ? (
                  <p className="mb-3 flex items-start gap-2 rounded-md bg-superficie-2 px-3 py-2 text-[12.5px] leading-snug text-tinta-2">
                    <RotateCw aria-hidden="true" className="mt-[1px] h-3.5 w-3.5 shrink-0 text-tinta-3" strokeWidth={2} />
                    Tu diagrama cambió desde esta retroalimentación. Pide otra para revisar la versión actual.
                  </p>
                ) : null}
                <p className="mb-4 font-serif text-[15px] leading-relaxed text-tinta">{actual.resumen}</p>
                {actual.observaciones.length ? (
                  <ul aria-label="Observaciones" className="space-y-2.5">
                    {actual.observaciones.map((o, i) => (
                      <TarjetaObservacion key={`${actual.id}-${i}`} observacion={o} indice={i} idsActuales={idsActuales} control={control} />
                    ))}
                  </ul>
                ) : null}
                {lista ? (
                  <div className="mt-4 rounded-md border border-ok/30 bg-ok-suave px-3.5 py-3">
                    <p className="text-[13px] leading-snug text-tinta">No quedaron observaciones por atender. Si tu solución está lista, márcala como terminada para avanzar en la ruta.</p>
                    <button
                      type="button"
                      onClick={onMarcarTerminado}
                      className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-md border border-ok/40 bg-superficie px-3 text-[13px] font-medium text-ok transition-colors hover:bg-ok-suave"
                    >
                      <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.5} />
                      Marcar como terminado
                    </button>
                  </div>
                ) : null}
                <p className="mt-4 text-[11.5px] text-tinta-3">
                  Generada con {nombreProveedor(actual.proveedor)} · <span className="font-mono">{actual.modelo}</span>
                </p>
              </>
            ) : peticion.fase !== "error" ? (
              <Invitacion />
            ) : null}
          </m.div>
        )}
      </AnimatePresence>
    </>,
    { pie },
  );
}

function Navegacion({ total, posicion, fecha, onIr }: { total: number; posicion: number; fecha: string; onIr: (n: number) => void }) {
  const boton = "grid h-7 w-7 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="mb-3 flex items-center gap-1">
      <button type="button" className={boton} onClick={() => onIr(posicion - 1)} disabled={posicion <= 1} aria-label="Retroalimentación anterior">
        <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      </button>
      <p className="min-w-0 flex-1 text-center text-[12px] text-tinta-3">
        <span className="font-medium text-tinta-2">
          {posicion} de {total}
        </span>{" "}
        · {fechaRelativa(fecha)}
      </p>
      <button type="button" className={boton} onClick={() => onIr(posicion + 1)} disabled={posicion >= total} aria-label="Retroalimentación siguiente">
        <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      </button>
    </div>
  );
}

function ErrorPeticion({ mensaje, codigo, onReintentar }: { mensaje: string; codigo?: string; onReintentar: () => void }) {
  const { acceso, reintentar } = accionesDe(codigo);
  return (
    <div role="alert" className="aparecer mb-4 rounded-md bg-error-suave px-3.5 py-3 text-[13px] leading-snug text-error">
      <p>{mensaje}</p>
      {acceso || reintentar ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {reintentar ? (
            <button type="button" onClick={onReintentar} className="inline-flex items-center gap-1 rounded-md bg-superficie px-2.5 py-1 font-medium text-tinta shadow-hoja hover:bg-superficie-2">
              <RotateCw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
              Reintentar
            </button>
          ) : null}
          {acceso ? (
            <Link to="/acceso-ia" className="inline-flex items-center gap-1 rounded-md bg-superficie px-2.5 py-1 font-medium text-tinta shadow-hoja hover:bg-superficie-2">
              <KeyRound aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
              {acceso}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Cuántas observaciones se listan en la ventana; el resto queda en el indicador de notación del diagramador. */
const MAX_NOTACION = 5;

/**
 * HU-19. Las faltas de notación (una entidad sin clave, un atributo suelto) se
 * corrigen antes de pedir retroalimentación: son rápidas de arreglar y no
 * justifican una consulta al modelo. Cada una lleva a su elemento en el lienzo.
 */
function NotacionPendiente({ observaciones, control }: { observaciones: readonly Observacion[]; control: RefObject<ControlDiagramador | null> }) {
  const resto = observaciones.length - MAX_NOTACION;
  const marcar = (ids: string[] | null) => control.current?.marcar(ids, "aviso");
  return (
    <div role="status" className="aparecer rounded-md bg-aviso-suave px-3 pb-2 pt-2.5">
      <p className="flex items-start gap-2 text-[12.5px] font-medium leading-snug text-aviso">
        <TriangleAlert aria-hidden="true" className="mt-[1px] h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        Corrige {observaciones.length === 1 ? "la observación" : `las ${observaciones.length} observaciones`} de notación para pedirla
      </p>
      <p className="mt-1 pl-[22px] text-[12px] leading-snug text-tinta-2">Son faltas que la plataforma ya detecta: así no gastas una consulta al modelo en ellas.</p>
      <ul aria-label="Observaciones de notación" className="mt-1.5">
        {observaciones.slice(0, MAX_NOTACION).map((o, i) => (
          <li key={`${o.codigo}-${o.elementos.join()}-${i}`}>
            <button
              type="button"
              onClick={() => control.current?.irA(o.elementos)}
              onMouseEnter={() => marcar(o.elementos)}
              onMouseLeave={() => marcar(null)}
              onFocus={() => marcar(o.elementos)}
              onBlur={() => marcar(null)}
              className="-mx-1.5 w-[calc(100%+12px)] rounded px-1.5 py-1 pl-[28px] text-left text-[12.5px] leading-snug text-tinta transition-colors hover:bg-superficie/70 focus-visible:bg-superficie/70 focus-visible:outline-none"
            >
              {o.mensaje}
            </button>
          </li>
        ))}
      </ul>
      {resto > 0 ? <p className="pb-0.5 pl-[22px] pt-1 text-[12px] text-tinta-3">{resto === 1 ? "Hay otra" : `Hay ${resto} más`} en el indicador de notación, abajo a la izquierda.</p> : null}
    </div>
  );
}

function Invitacion() {
  return (
    <div className="px-1 py-6 text-center">
      <svg viewBox="0 0 96 48" className="mx-auto h-12 w-24" fill="none" aria-hidden="true">
        <rect x="4" y="20" width="36" height="20" rx="1.5" strokeWidth={1.5} fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" pathLength={1} className="trazar" />
        <path d="M40 30h14" stroke="var(--color-linea-2)" strokeWidth={1.5} strokeLinecap="round" pathLength={1} className="trazar" style={{ animationDelay: "0.3s" }} />
        <path d="M68 18l12 12-12 12-12-12z" strokeWidth={1.5} strokeLinejoin="round" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" pathLength={1} className="trazar" style={{ animationDelay: "0.15s" }} />
        <path d="M86 4l1.8 4.6L92.4 10.4l-4.6 1.8L86 16.8l-1.8-4.6L79.6 10.4l4.6-1.8z" fill="var(--color-acento)" />
      </svg>
      <h3 className="mt-4 titular text-[17px] text-tinta">Pide pistas sobre tu diagrama</h3>
      <p className="mx-auto mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-tinta-2">
        El modelo compara tu solución con lo que pide el minimundo y te sugiere qué revisar, sin darte la respuesta. Puedes pedirla las veces que quieras mientras corriges.
      </p>
    </div>
  );
}

function SinAcceso({ ilegible }: { ilegible: boolean }) {
  return (
    <div className="px-5 py-8 text-center">
      <span aria-hidden="true" className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-acento-suave text-acento">
        <Sparkles className="h-5 w-5" strokeWidth={1.75} />
      </span>
      <h3 className="mt-4 titular text-[17px] text-tinta">{ilegible ? "Vuelve a registrar tu clave" : "Configura tu acceso a IA"}</h3>
      <p className="mx-auto mt-1.5 max-w-[270px] text-[13px] leading-relaxed text-tinta-2">
        {ilegible
          ? "Tu clave guardada ya no se puede leer. Regístrala de nuevo para recibir retroalimentación."
          : "Para recibir pistas sobre tu diagrama, conecta tu propia cuenta de un proveedor de modelos de lenguaje. Hay opciones gratuitas."}
      </p>
      <Link to="/acceso-ia" className={`${clasesBoton("primario")} mt-5`}>
        Ir a Acceso a IA
        <ArrowUpRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
      </Link>
    </div>
  );
}
