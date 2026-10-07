import { Pista } from "../componentes/Pista";
import { IconoVariante } from "./Iconos";
import { VARIANTES, type Variante } from "./modelo";

export const TIPO_ARRASTRE = "application/x-der-elemento";

interface ItemPaleta {
  variante: Variante;
  texto: string;
}

const SECCIONES: { titulo: string; items: ItemPaleta[] }[] = [
  {
    titulo: "Entidades",
    items: [
      { variante: "entidad", texto: "Fuerte" },
      { variante: "entidad-debil", texto: "Débil" },
    ],
  },
  {
    titulo: "Relaciones",
    items: [
      { variante: "relacion", texto: "Simple" },
      { variante: "relacion-identificadora", texto: "Identificadora" },
    ],
  },
  {
    titulo: "Atributos",
    items: [
      { variante: "atributo", texto: "Simple" },
      { variante: "atributo-clave", texto: "Clave" },
      { variante: "atributo-parcial", texto: "Clave parcial" },
      { variante: "atributo-multivaluado", texto: "Multivaluado" },
      { variante: "atributo-derivado", texto: "Derivado" },
      { variante: "atributo-compuesto", texto: "Compuesto" },
    ],
  },
];

/**
 * Tarjeta de una figura: en grande, con su nombre, qué representa y cómo
 * agregarla. La usan la pista de la paleta y el menú rápido del lienzo.
 */
export function DetalleElemento({ variante, indicacion = "Clic para agregar, o arrástralo al lienzo." }: { variante: Variante; indicacion?: string }) {
  const def = VARIANTES[variante];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-14 shrink-0 place-items-center rounded-md bg-lienzo">
          <IconoVariante variante={variante} className="h-6 w-10" />
        </span>
        <div className="min-w-0">
          <p className="font-serif text-[16px] leading-tight text-tinta">{def.etiqueta}</p>
          {def.atajo ? (
            <p className="mt-0.5 text-[11.5px] text-tinta-3">
              Atajo <kbd className="rounded border border-linea bg-superficie-2 px-1 font-mono text-[10.5px] leading-4 text-tinta-2">{def.atajo}</kbd>
            </p>
          ) : null}
        </div>
      </div>
      <p className="text-[12.5px] leading-snug text-tinta-2">{def.descripcion}</p>
      <p className="text-[11.5px] text-tinta-3">{indicacion}</p>
    </div>
  );
}

/**
 * Elementos de la notación. Se agregan con un clic (al centro de la vista, o
 * conectados al elemento seleccionado) o arrastrándolos al lienzo.
 */
export function Paleta({ onAgregar }: { onAgregar: (variante: Variante) => void }) {
  return (
    <aside aria-label="Elementos" data-recorrido="paleta" className="flex w-[192px] shrink-0 flex-col overflow-y-auto border-r border-linea bg-fondo/60 px-2.5 py-4">
      {SECCIONES.map((s) => (
        <section key={s.titulo} className="mb-3">
          <h3 className="px-2 pb-1.5 text-[12px] font-medium text-tinta-3">{s.titulo}</h3>
          <ul className="flex flex-col gap-0.5">
            {s.items.map((it) => (
              <li key={it.variante}>
                <Pista lado="right" contenido={<DetalleElemento variante={it.variante} />}>
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(TIPO_ARRASTRE, it.variante);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => onAgregar(it.variante)}
                    aria-label={VARIANTES[it.variante].etiqueta}
                    className="group flex w-full cursor-grab items-center gap-2.5 rounded-md px-2 py-[7px] text-left text-[13px] text-tinta transition hover:bg-superficie-2/80 active:cursor-grabbing"
                  >
                    <IconoVariante variante={it.variante} className="h-4 w-[26px] transition-transform duration-200 group-hover:scale-110" />
                    <span className="flex-1">{it.texto}</span>
                  </button>
                </Pista>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-auto border-t border-linea px-2 pt-3 text-[12px] leading-snug text-tinta-3">
        Con un elemento seleccionado, lo que agregues se conecta a él.
      </p>
    </aside>
  );
}
