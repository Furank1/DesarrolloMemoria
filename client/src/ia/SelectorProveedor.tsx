import { ORDEN_PROVEEDORES, PROVEEDORES, type ProveedorIA } from "@der/shared";
import { Check } from "lucide-react";
import { RadioGroup } from "radix-ui";
import { Monograma } from "./Monograma";

/** Paso 1 del asistente: cuatro tarjetas, una por proveedor. Se recorren con las flechas del teclado. */
export function SelectorProveedor({ valor, onCambio }: { valor: ProveedorIA | null; onCambio: (p: ProveedorIA) => void }) {
  return (
    <RadioGroup.Root
      aria-label="Proveedor"
      value={valor ?? ""}
      onValueChange={(v) => onCambio(v as ProveedorIA)}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      {ORDEN_PROVEEDORES.map((id) => {
        const p = PROVEEDORES[id];
        const elegido = valor === id;
        return (
          <RadioGroup.Item
            key={id}
            value={id}
            className={`group relative flex min-h-[132px] flex-col items-start gap-3 rounded-lg border bg-superficie p-4 text-left outline-none transition-[border-color,box-shadow,background-color] duration-150 focus-visible:ring-[3px] focus-visible:ring-acento-suave ${
              elegido ? "border-acento shadow-hoja ring-[3px] ring-acento-suave" : "border-linea hover:border-linea-2 hover:bg-superficie-2/40"
            }`}
          >
            <span className="flex w-full items-center gap-3">
              <Monograma proveedor={id} />
              <span className="min-w-0 flex-1 text-[15px] font-medium text-tinta">{p.nombre}</span>
              <span
                aria-hidden="true"
                className={`grid h-5 w-5 place-items-center rounded-full border transition-colors ${
                  elegido ? "border-acento bg-acento text-sobre-intenso" : "border-linea-2 text-transparent"
                }`}
              >
                <Check className="h-3 w-3" strokeWidth={2.5} />
              </span>
            </span>
            <span className="text-[13px] leading-snug text-tinta-2">{p.descripcion}</span>
            <span className="mt-auto flex flex-wrap gap-1.5">
              {p.etiquetas.map((e) => (
                <span key={e} className="rounded-full bg-superficie-2 px-2 py-[2px] text-[11.5px] font-medium text-tinta-2">
                  {e}
                </span>
              ))}
            </span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
