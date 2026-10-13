import type { Cardinalidad, Participacion, TipoClave } from "@der/shared";
import { useReactFlow } from "@xyflow/react";
import { Check } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { Checkbox } from "radix-ui";
import { useId, useMemo, useRef, type ReactNode } from "react";
import { useShallow } from "zustand/shallow";
import { Pista } from "../componentes/Pista";
import { RESORTE, VENTANA } from "../movimiento";
import { useDiagrama } from "./contexto";
import { Icono } from "./Iconos";
import { decorarAristas, type AristaDER, type NodoAtributoRF, type NodoDER, type NodoEntidadRF, type NodoRelacionRF } from "./modelo";

/*
 * Propiedades del elemento seleccionado. Todo lo que se puede decidir sobre un
 * elemento se decide aquí, sin tener que recordar gestos: el tipo, la
 * participación, la cardinalidad y los roles.
 */

/** Dónde flota el panel: distancia al borde derecho y al borde superior del lienzo. */
export type PosicionPanel = { derecha: number; arriba: number };

export function Inspector({ posicion = { derecha: 16, arriba: 16 } }: { posicion?: PosicionPanel }) {
  const nodosSel = useDiagrama(useShallow((s) => s.nodos.filter((n) => n.selected)));
  const aristasSel = useDiagrama(useShallow((s) => s.aristas.filter((a) => a.selected)));
  const hay = nodosSel.length + aristasSel.length > 0;
  // Al quitar la selección, el panel se repliega mostrando todavía lo último que tenía.
  return <AnimatePresence>{hay ? <Panel key="propiedades" posicion={posicion} nodosSel={nodosSel} aristasSel={aristasSel} /> : null}</AnimatePresence>;
}

function Panel({ posicion, nodosSel, aristasSel }: { posicion: PosicionPanel; nodosSel: NodoDER[]; aristasSel: AristaDER[] }) {
  const seleccionar = useDiagrama((s) => s.seleccionar);
  const { deleteElements } = useReactFlow<NodoDER, AristaDER>();

  const total = nodosSel.length + aristasSel.length;

  const eliminar = () => void deleteElements({ nodes: nodosSel, edges: aristasSel });
  const nodo = total === 1 ? nodosSel[0] : undefined;
  const arista = total === 1 ? aristasSel[0] : undefined;
  let titulo = `${total} elementos seleccionados`;
  let cuerpo: ReactNode = null;
  let textoEliminar = "Eliminar selección";
  if (nodo) {
    textoEliminar = "Eliminar";
    titulo = nodo.type === "entidad" ? "Entidad" : nodo.type === "relacion" ? "Relación" : "Atributo";
    cuerpo = nodo.type === "entidad" ? <PanelEntidad nodo={nodo} /> : nodo.type === "relacion" ? <PanelRelacion nodo={nodo} /> : <PanelAtributo nodo={nodo} />;
  } else if (arista) {
    titulo = "Conexión";
    textoEliminar = "Eliminar conexión";
    cuerpo = <PanelArista arista={arista} />;
  }

  return (
    <m.aside
      aria-label="Propiedades"
      initial={VENTANA.initial}
      animate={VENTANA.animate}
      exit={VENTANA.exit}
      // Deja libre la barra inferior, sea cual sea su altura de partida.
      style={{ ...VENTANA.style, right: posicion.derecha, top: posicion.arriba, maxHeight: `calc(100% - ${posicion.arriba + 88}px)` }}
      className="nodrag nopan nowheel absolute z-10 flex w-[276px] flex-col overflow-hidden rounded-xl border border-linea bg-superficie shadow-suave transition-[right,top] duration-300 ease-[var(--curva)]"
    >
      <header className="flex items-center justify-between border-b border-linea px-4 py-2.5">
        <h2 className="text-[12.5px] font-medium text-tinta-2">{titulo}</h2>
        <button type="button" onClick={() => seleccionar([])} aria-label="Cerrar propiedades" className="-mr-1.5 rounded p-1 text-tinta-3 hover:bg-superficie-2 hover:text-tinta">
          <Icono nombre="cerrar" className="h-3.5 w-3.5" />
        </button>
      </header>
      {cuerpo ? (
        // La clave reinicia los campos al cambiar de elemento seleccionado.
        <div key={nodosSel[0]?.id ?? aristasSel[0]?.id} className="flex flex-col gap-4 overflow-y-auto px-4 py-3.5">
          {cuerpo}
        </div>
      ) : null}
      <footer className="border-t border-linea px-2.5 py-2">
        <button
          type="button"
          onClick={eliminar}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] font-medium text-error transition hover:bg-error-suave"
        >
          <Icono nombre="papelera" className="h-4 w-4" />
          <span className="flex-1 text-left">{textoEliminar}</span>
          <kbd className="font-mono text-[10.5px] text-tinta-3">Supr</kbd>
        </button>
      </footer>
    </m.aside>
  );
}

/* ---------- Controles ---------- */

function Etiqueta({ children }: { children: ReactNode }) {
  return <div className="mb-1.5 text-[12.5px] font-medium text-tinta-2">{children}</div>;
}

function Ayuda({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 text-[11.5px] leading-snug text-tinta-3">{children}</p>;
}

interface Opcion<T extends string> {
  valor: T;
  texto: string;
  /** Si está, la opción no se puede elegir y este es el motivo. */
  bloqueo?: string;
}

function Segmentado<T extends string>({ etiqueta, valor, opciones, onCambio, compacto }: { etiqueta: string; valor: T; opciones: Opcion<T>[]; onCambio: (v: T) => void; compacto?: boolean }) {
  // El indicador se desliza entre opciones; cada grupo tiene el suyo.
  const grupo = useId();
  return (
    <div>
      {compacto ? null : <Etiqueta>{etiqueta}</Etiqueta>}
      <div role="group" aria-label={etiqueta} className="flex rounded-md bg-superficie-2 p-[3px]">
        {opciones.map((o) => {
          const activo = o.valor === valor;
          const boton = (
            <button
              key={o.valor}
              type="button"
              aria-pressed={activo}
              disabled={!!o.bloqueo && !activo}
              onClick={() => onCambio(o.valor)}
              className={`relative flex-1 rounded-[7px] px-2 py-[5px] text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                activo ? "text-tinta" : "text-tinta-2 hover:text-tinta"
              }`}
            >
              {activo ? <m.span layoutId={`segmento-${grupo}`} transition={RESORTE.firme} className="absolute inset-0 rounded-[7px] bg-superficie shadow-hoja" /> : null}
              <span className="relative">{o.texto}</span>
            </button>
          );
          return o.bloqueo && !activo ? (
            <Pista key={o.valor} texto={o.bloqueo}>
              {/* Un botón deshabilitado no recibe el puntero: la pista se ancla a su contenedor. */}
              <span className="flex flex-1">{boton}</span>
            </Pista>
          ) : (
            boton
          );
        })}
      </div>
    </div>
  );
}

function Casilla({ etiqueta, marcado, onCambio, bloqueo }: { etiqueta: string; marcado: boolean; onCambio: (v: boolean) => void; bloqueo?: string }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5 py-1 text-[13px]">
      <Checkbox.Root
        id={id}
        checked={marcado}
        disabled={!!bloqueo}
        onCheckedChange={(v) => onCambio(v === true)}
        className="mt-[2px] grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border border-linea-2 bg-superficie transition-colors hover:border-tinta-3 disabled:cursor-not-allowed disabled:opacity-40 data-[state=checked]:border-pizarra data-[state=checked]:bg-pizarra"
      >
        <Checkbox.Indicator asChild>
          <m.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={RESORTE.firme} className="grid place-items-center text-marfil">
            <Check aria-hidden="true" className="h-3 w-3" strokeWidth={3} />
          </m.span>
        </Checkbox.Indicator>
      </Checkbox.Root>
      <label htmlFor={id} className={bloqueo ? "cursor-not-allowed text-tinta-3" : "cursor-pointer text-tinta"}>
        {etiqueta}
        {bloqueo ? <span className="block text-[11.5px] leading-snug text-tinta-3">{bloqueo}</span> : null}
      </label>
    </div>
  );
}

/** Nombre del elemento. Cambia en el lienzo mientras se escribe; si queda vacío, vuelve al anterior. */
function CampoNombre({ id, nombre }: { id: string; nombre: string }) {
  const renombrar = useDiagrama((s) => s.renombrar);
  const anterior = useRef(nombre);
  return (
    <div>
      <label htmlFor={`nombre-${id}`} className="mb-1.5 block text-[12.5px] font-medium text-tinta-2">
        Nombre
      </label>
      <input
        id={`nombre-${id}`}
        value={nombre}
        maxLength={80}
        spellCheck={false}
        onFocus={() => (anterior.current = nombre)}
        onChange={(e) => renombrar(id, e.target.value)}
        onBlur={(e) => renombrar(id, e.target.value.trim() || anterior.current)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="w-full rounded-md border border-linea-2 bg-superficie px-2.5 py-[7px] text-[13px] text-tinta outline-none transition focus:border-acento focus:ring-[3px] focus:ring-acento-suave"
      />
    </div>
  );
}

const OPCIONES_PARTICIPACION: Opcion<Participacion>[] = [
  { valor: "parcial", texto: "Parcial" },
  { valor: "total", texto: "Total" },
];
const OPCIONES_CARDINALIDAD: Opcion<Cardinalidad>[] = [
  { valor: "1", texto: "Uno (1)" },
  { valor: "N", texto: "Muchos (N)" },
];

/** Participación, cardinalidad y rol de una entidad en una relación. */
function ControlesParticipacion({ arista, conRol }: { arista: AristaDER; conRol: boolean }) {
  const actualizar = useDiagrama((s) => s.actualizarArista);
  if (arista.data?.tipo !== "participacion") return null;
  const d = arista.data;
  return (
    <div className="flex flex-col gap-2">
      <Segmentado etiqueta="Participación" valor={d.participacion} opciones={OPCIONES_PARTICIPACION} onCambio={(v) => actualizar(arista.id, { participacion: v })} />
      <Segmentado etiqueta="Cardinalidad" valor={d.cardinalidad} opciones={OPCIONES_CARDINALIDAD} onCambio={(v) => actualizar(arista.id, { cardinalidad: v })} />
      {conRol ? (
        <div>
          <Etiqueta>Rol</Etiqueta>
          <input
            value={d.rol ?? ""}
            maxLength={40}
            placeholder="Por ejemplo: supervisor"
            aria-label="Rol"
            onChange={(e) => actualizar(arista.id, { rol: e.target.value })}
            className="w-full rounded-md border border-linea-2 bg-superficie px-2.5 py-[6px] text-[12.5px] outline-none transition focus:border-acento focus:ring-[3px] focus:ring-acento-suave"
          />
        </div>
      ) : null}
    </div>
  );
}

/** Nombres en lista legible: "A", "A y B", "A, B y C". */
function enLista(nombres: string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? "";
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

function useVecinos(id: string) {
  const nodos = useDiagrama((s) => s.nodos);
  const aristas = useDiagrama((s) => s.aristas);
  return useMemo(() => {
    const porId = new Map(nodos.map((n) => [n.id, n]));
    return { porId, aristas: aristas.filter((a) => a.source === id || a.target === id), todas: aristas };
  }, [nodos, aristas, id]);
}

/* ---------- Paneles ---------- */

function PanelEntidad({ nodo }: { nodo: NodoEntidadRF }) {
  const actualizar = useDiagrama((s) => s.actualizarNodo);
  const { porId, aristas } = useVecinos(nodo.id);
  const atributos = aristas.filter((a) => a.data?.tipo === "pertenencia" && a.source === nodo.id).map((a) => porId.get(a.target)?.data.nombre ?? "");
  const relaciones = [...new Set(aristas.filter((a) => a.data?.tipo === "participacion").map((a) => porId.get(a.source)?.data.nombre ?? ""))];
  return (
    <>
      <CampoNombre id={nodo.id} nombre={nodo.data.nombre} />
      <div>
        <Segmentado
          etiqueta="Tipo"
          valor={nodo.data.debil ? "debil" : "fuerte"}
          opciones={[
            { valor: "fuerte", texto: "Fuerte" },
            { valor: "debil", texto: "Débil" },
          ]}
          onCambio={(v) => actualizar(nodo.id, { debil: v === "debil" })}
        />
        <Ayuda>
          {nodo.data.debil
            ? "Se identifica a través de una relación identificadora con su entidad dueña, junto con una clave parcial."
            : "Tiene su propio atributo clave, que identifica a cada instancia."}
        </Ayuda>
      </div>
      <Resumen filas={[["Atributos", atributos.length ? enLista(atributos) : "Ninguno todavía"], ["Participa en", relaciones.length ? enLista(relaciones) : "Ninguna relación"]]} />
    </>
  );
}

function PanelRelacion({ nodo }: { nodo: NodoRelacionRF }) {
  const actualizar = useDiagrama((s) => s.actualizarNodo);
  const { porId, aristas, todas } = useVecinos(nodo.id);
  const letras = useMemo(() => new Map(decorarAristas(todas).map((a) => [a.id, a.data?.letra])), [todas]);
  const participaciones = aristas.filter((a) => a.data?.tipo === "participacion" && a.source === nodo.id);
  const entidades = participaciones.map((a) => porId.get(a.target)?.data.nombre ?? "");
  const distintas = [...new Set(participaciones.map((a) => a.target))];
  const repetidas = new Set(participaciones.map((a) => a.target).filter((t, i, arr) => arr.indexOf(t) !== i));

  let grado: string;
  if (participaciones.length === 0) grado = "Aún no conecta entidades.";
  else if (participaciones.length === 1) grado = `Conecta solo a ${entidades[0]}: falta al menos otra participación.`;
  else if (participaciones.length === 2 && distintas.length === 1) grado = `Unaria (recursiva) · ${entidades[0]}`;
  else if (participaciones.length === 2) grado = `Binaria · ${enLista(entidades)}`;
  else if (participaciones.length === 3) grado = `Ternaria · ${enLista(entidades)}`;
  else grado = `De grado ${participaciones.length} · ${enLista(entidades)}`;

  return (
    <>
      <CampoNombre id={nodo.id} nombre={nodo.data.nombre} />
      <div>
        <Segmentado
          etiqueta="Tipo"
          valor={nodo.data.identificadora ? "identificadora" : "simple"}
          opciones={[
            { valor: "simple", texto: "Simple" },
            { valor: "identificadora", texto: "Identificadora" },
          ]}
          onCambio={(v) => actualizar(nodo.id, { identificadora: v === "identificadora" })}
        />
        {nodo.data.identificadora ? <Ayuda>Identifica a una entidad débil a través de su entidad dueña.</Ayuda> : null}
      </div>
      <div>
        <Etiqueta>Grado</Etiqueta>
        <p className="text-[13px] text-tinta">{grado}</p>
        {participaciones.length < 2 ? (
          <Ayuda>Haz clic en una de sus flechas para crear una entidad conectada, arrastra desde ellas hasta una entidad existente, o agrega una desde la paleta con la relación seleccionada.</Ayuda>
        ) : null}
      </div>
      {participaciones.map((a) => (
        <section key={a.id} className="rounded-md border border-linea bg-fondo/40 p-3">
          <header className="mb-2.5 flex items-center justify-between gap-2">
            <span className="truncate text-[13px] font-medium text-tinta">{porId.get(a.target)?.data.nombre}</span>
            <span className="rounded bg-superficie-2 px-1.5 font-mono text-[12.5px] font-medium text-tinta-2" title="Cardinalidad en el diagrama">
              {letras.get(a.id)}
            </span>
          </header>
          <ControlesParticipacion arista={a} conRol={repetidas.has(a.target)} />
        </section>
      ))}
    </>
  );
}

function PanelAtributo({ nodo }: { nodo: NodoAtributoRF }) {
  const actualizar = useDiagrama((s) => s.actualizarNodo);
  const { porId, aristas } = useVecinos(nodo.id);
  const d = nodo.data;
  const aDuenio = aristas.find((a) => a.data?.tipo === "pertenencia" && a.target === nodo.id);
  const duenio = aDuenio ? porId.get(aDuenio.source) : undefined;
  const subatributos = aristas.filter((a) => a.data?.tipo === "pertenencia" && a.source === nodo.id).map((a) => porId.get(a.target)?.data.nombre ?? "");
  const esClave = d.clave !== "ninguna";
  const bloqueoClave = d.multivaluado ? "Un atributo multivaluado no puede ser clave." : d.derivado ? "Un atributo derivado no puede ser clave." : undefined;

  const opcionesClave: Opcion<TipoClave>[] = [
    { valor: "ninguna", texto: "No" },
    { valor: "clave", texto: "Clave", bloqueo: bloqueoClave },
    { valor: "parcial", texto: "Parcial", bloqueo: bloqueoClave },
  ];

  return (
    <>
      <CampoNombre id={nodo.id} nombre={d.nombre} />
      <div>
        <Segmentado etiqueta="Identificación" valor={d.clave} opciones={opcionesClave} onCambio={(v) => actualizar(nodo.id, { clave: v })} />
        {d.clave === "clave" ? <Ayuda>Identifica a cada instancia. Se muestra subrayado.</Ayuda> : null}
        {d.clave === "parcial" ? <Ayuda>Clave parcial de una entidad débil: la identifica junto con su entidad dueña. Se muestra con subrayado discontinuo.</Ayuda> : null}
      </div>
      <div>
        <Etiqueta>Características</Etiqueta>
        <Casilla etiqueta="Multivaluado" marcado={d.multivaluado} onCambio={(v) => actualizar(nodo.id, { multivaluado: v })} bloqueo={esClave ? "No disponible en un atributo clave." : undefined} />
        <Casilla etiqueta="Derivado" marcado={d.derivado} onCambio={(v) => actualizar(nodo.id, { derivado: v })} bloqueo={esClave ? "No disponible en un atributo clave." : undefined} />
        <Casilla
          etiqueta="Compuesto"
          marcado={d.compuesto}
          onCambio={(v) => actualizar(nodo.id, { compuesto: v })}
          bloqueo={d.compuesto && subatributos.length ? `Tiene ${subatributos.length === 1 ? "un subatributo" : `${subatributos.length} subatributos`}: desconéctalos primero.` : undefined}
        />
      </div>
      <Resumen
        filas={[
          ["Pertenece a", duenio ? duenio.data.nombre : "Sin conectar"],
          ...(d.compuesto ? ([["Subatributos", subatributos.length ? enLista(subatributos) : "Ninguno todavía"]] as [string, string][]) : []),
        ]}
      />
      {d.compuesto && !subatributos.length ? <Ayuda>Con este atributo seleccionado, agrega atributos desde la paleta para crear sus subatributos.</Ayuda> : null}
      {!duenio ? <Ayuda>Arrastra desde una de sus flechas o cruces hasta la entidad o relación a la que pertenece.</Ayuda> : null}
    </>
  );
}

function PanelArista({ arista }: { arista: AristaDER }) {
  const { porId, todas } = useVecinos(arista.source);
  const origen = porId.get(arista.source)?.data.nombre ?? "";
  const destino = porId.get(arista.target)?.data.nombre ?? "";
  if (arista.data?.tipo === "pertenencia") {
    return <p className="text-[13px] text-tinta">«{destino}» pertenece a «{origen}».</p>;
  }
  const repetida = todas.filter((a) => a.source === arista.source && a.target === arista.target).length > 1;
  return (
    <>
      <p className="text-[13px] text-tinta">
        Participación de «{destino}» en «{origen}».
      </p>
      <ControlesParticipacion arista={arista} conRol={repetida} />
    </>
  );
}

function Resumen({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-md bg-superficie-2 px-3 py-2.5 text-[12.5px]">
      {filas.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-tinta-3">{k}</dt>
          <dd className="m-0 text-tinta">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
