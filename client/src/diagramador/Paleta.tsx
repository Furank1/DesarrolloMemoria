import { IconoVariante } from "./Iconos";
import { VARIANTES, type Variante } from "./modelo";

export const TIPO_ARRASTRE = "application/x-der-elemento";

const SECCIONES: { titulo: string; items: { variante: Variante; texto: string; atajo?: string }[] }[] = [
  {
    titulo: "Entidades",
    items: [
      { variante: "entidad", texto: "Fuerte", atajo: "E" },
      { variante: "entidad-debil", texto: "Débil" },
    ],
  },
  {
    titulo: "Relaciones",
    items: [
      { variante: "relacion", texto: "Simple", atajo: "R" },
      { variante: "relacion-identificadora", texto: "Identificadora" },
    ],
  },
  {
    titulo: "Atributos",
    items: [
      { variante: "atributo", texto: "Simple", atajo: "A" },
      { variante: "atributo-clave", texto: "Clave", atajo: "K" },
      { variante: "atributo-parcial", texto: "Clave parcial" },
      { variante: "atributo-multivaluado", texto: "Multivaluado" },
      { variante: "atributo-derivado", texto: "Derivado" },
      { variante: "atributo-compuesto", texto: "Compuesto" },
    ],
  },
];

/**
 * Elementos de la notación. Se agregan con un clic (al centro de la vista, o
 * conectados al elemento seleccionado) o arrastrándolos al lienzo.
 */
export function Paleta({ onAgregar }: { onAgregar: (variante: Variante) => void }) {
  return (
    <aside aria-label="Elementos" className="flex w-[184px] shrink-0 flex-col overflow-y-auto border-r border-linea bg-superficie px-2.5 py-3">
      {SECCIONES.map((s) => (
        <section key={s.titulo} className="mb-3">
          <h3 className="px-2 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-tinta-3">{s.titulo}</h3>
          <ul className="flex flex-col gap-0.5">
            {s.items.map((it) => (
              <li key={it.variante}>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(TIPO_ARRASTRE, it.variante);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onAgregar(it.variante)}
                  aria-label={VARIANTES[it.variante].etiqueta}
                  title={`${VARIANTES[it.variante].etiqueta}${it.atajo ? ` (${it.atajo})` : ""}. Clic para agregar, o arrástralo al lienzo.`}
                  className="group flex w-full cursor-grab items-center gap-2.5 rounded-md px-2 py-[7px] text-left text-[13px] text-tinta transition hover:bg-superficie-2 active:cursor-grabbing"
                >
                  <IconoVariante variante={it.variante} />
                  <span className="flex-1">{it.texto}</span>
                  {it.atajo ? (
                    <kbd className="rounded border border-linea bg-superficie px-1 font-mono text-[10px] leading-4 text-tinta-3 opacity-0 transition group-hover:opacity-100">
                      {it.atajo}
                    </kbd>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-auto rounded-md bg-superficie-2 px-2.5 py-2 text-[11.5px] leading-snug text-tinta-2">
        Con un elemento seleccionado, lo que agregues se conecta a él.
      </p>
    </aside>
  );
}
