import { ChevronDown } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { Pista } from "../componentes/Pista";
import { atajoDe } from "./atajos";
import { IconoVariante } from "./Iconos";
import { VARIANTES, type Variante } from "./modelo";

export const TIPO_ARRASTRE = "application/x-der-elemento";

interface Grupo {
  /** Nombre del grupo en plural, para el botón que despliega sus variantes. */
  titulo: string;
  /** La variante que agrega el botón principal del grupo. */
  principal: Variante;
  variantes: { variante: Variante; texto: string }[];
}

/** Nombre visible de cada grupo en la barra. */
const NOMBRE_GRUPO: Partial<Record<Variante, string>> = { entidad: "Entidad", relacion: "Relación", atributo: "Atributo" };

export const GRUPOS_PALETA: Grupo[] = [
  {
    titulo: "entidades",
    principal: "entidad",
    variantes: [
      { variante: "entidad", texto: "Fuerte" },
      { variante: "entidad-debil", texto: "Débil" },
    ],
  },
  {
    titulo: "relaciones",
    principal: "relacion",
    variantes: [
      { variante: "relacion", texto: "Simple" },
      { variante: "relacion-identificadora", texto: "Identificadora" },
    ],
  },
  {
    titulo: "atributos",
    principal: "atributo",
    variantes: [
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
          <p className="titular text-[15px] leading-tight text-tinta">{def.etiqueta}</p>
          {atajoDe(variante) ? (
            <p className="mt-0.5 text-[11.5px] text-tinta-3">
              Atajo <kbd className="rounded border border-linea bg-superficie-2 px-1 font-mono text-[10.5px] leading-4 text-tinta-2">{atajoDe(variante)}</kbd>
            </p>
          ) : null}
        </div>
      </div>
      <p className="text-[12.5px] leading-snug text-tinta-2">{def.descripcion}</p>
      <p className="text-[11.5px] text-tinta-3">{indicacion}</p>
    </div>
  );
}

function alArrastrar(variante: Variante) {
  return (e: React.DragEvent) => {
    e.dataTransfer.setData(TIPO_ARRASTRE, variante);
    e.dataTransfer.effectAllowed = "copy";
  };
}

/**
 * Un grupo de la notación en la barra inferior: el botón principal agrega la
 * figura más común (o se arrastra al lienzo) y la flecha despliega todas sus
 * variantes.
 */
function GrupoPaleta({ grupo, onAgregar }: { grupo: Grupo; onAgregar: (variante: Variante) => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Popover.Root open={abierto} onOpenChange={setAbierto}>
      <div className={`flex items-center rounded-sm transition-colors ${abierto ? "bg-superficie-3" : "hover:bg-superficie-2"}`}>
        <Pista lado="top" contenido={<DetalleElemento variante={grupo.principal} />}>
          <button
            type="button"
            draggable
            onDragStart={alArrastrar(grupo.principal)}
            onClick={() => onAgregar(grupo.principal)}
            aria-label={VARIANTES[grupo.principal].etiqueta}
            className="flex h-10 cursor-grab items-center gap-2 rounded-l-sm px-2.5 text-[13px] text-tinta active:cursor-grabbing"
          >
            <IconoVariante variante={grupo.principal} className="h-[14px] w-[22px]" />
            {/* El nombre de la figura y su atajo, como en una lámina: se lee sin pasar el cursor. */}
            <span aria-hidden="true" className="@max-3xl:hidden">
              {NOMBRE_GRUPO[grupo.principal]}
            </span>
            {atajoDe(grupo.principal) ? (
              <kbd aria-hidden="true" className="font-mono text-[11px] text-tinta-3 @max-3xl:hidden">
                {atajoDe(grupo.principal)}
              </kbd>
            ) : null}
          </button>
        </Pista>
        <Popover.Trigger asChild>
          <button type="button" aria-label={`Más ${grupo.titulo}`} className="grid h-10 w-5 place-items-center rounded-r-sm text-tinta-3 hover:text-tinta">
            <ChevronDown aria-hidden="true" className={`h-3 w-3 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} strokeWidth={2.25} />
          </button>
        </Popover.Trigger>
      </div>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={12}
          collisionPadding={12}
          aria-label={`Variantes de ${grupo.titulo}`}
          className="flotante z-40 w-[232px] rounded-sm border-[1.5px] bg-superficie p-1.5 focus:outline-none"
        >
          <ul className="flex flex-col">
            {grupo.variantes.map((v) => {
              const def = VARIANTES[v.variante];
              return (
                <li key={v.variante}>
                  <button
                    type="button"
                    draggable
                    onDragStart={alArrastrar(v.variante)}
                    onClick={() => {
                      onAgregar(v.variante);
                      setAbierto(false);
                    }}
                    aria-label={def.etiqueta}
                    className="group flex h-10 w-full cursor-grab items-center gap-2.5 rounded-md px-2.5 text-left text-[13.5px] text-tinta transition-colors hover:bg-superficie-2 focus-visible:bg-superficie-2 focus-visible:outline-none active:cursor-grabbing"
                  >
                    <IconoVariante variante={v.variante} className="h-4 w-[26px] transition-transform duration-200 group-hover:scale-110" />
                    <span className="flex-1">{v.texto}</span>
                    {atajoDe(v.variante) ? <kbd className="font-mono text-[11px] text-tinta-3">{atajoDe(v.variante)}</kbd> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Elementos de la notación, al inicio de la barra inferior. Se agregan con un
 * clic (al centro de la vista, o conectados al elemento seleccionado) o
 * arrastrándolos al lienzo.
 */
export function Paleta({ onAgregar }: { onAgregar: (variante: Variante) => void }) {
  return (
    <div role="group" aria-label="Elementos" data-recorrido="paleta" className="flex items-center gap-0.5">
      {GRUPOS_PALETA.map((g) => (
        <GrupoPaleta key={g.titulo} grupo={g} onAgregar={onAgregar} />
      ))}
    </div>
  );
}
