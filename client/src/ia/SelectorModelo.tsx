import type { ModeloIA } from "@der/shared";
import { Command } from "cmdk";
import { Check, ImageIcon, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

type Filtro = "gratuitos" | "imagenes";

/** Sugerido primero, luego los gratuitos, luego por nombre. */
function ordenar(modelos: ModeloIA[]): ModeloIA[] {
  return [...modelos].sort(
    (a, b) => Number(b.sugerido) - Number(a.sugerido) || Number(b.gratuito === true) - Number(a.gratuito === true) || a.nombre.localeCompare(b.nombre),
  );
}

/**
 * Paso 3 del asistente: la lista de modelos que ofrece el proveedor, con
 * búsqueda y filtros. Algunos proveedores tienen cientos, por eso la búsqueda.
 */
export function SelectorModelo({ modelos, valor, onCambio }: { modelos: ModeloIA[]; valor: string | null; onCambio: (id: string) => void }) {
  const [filtros, setFiltros] = useState<Set<Filtro>>(new Set());
  const hayGratuitos = modelos.some((m) => m.gratuito === true);
  const hayImagenes = modelos.some((m) => m.imagenes === true);

  const visibles = useMemo(
    () =>
      ordenar(modelos).filter(
        (m) => (!filtros.has("gratuitos") || m.gratuito === true) && (!filtros.has("imagenes") || m.imagenes === true),
      ),
    [modelos, filtros],
  );

  function alternar(f: Filtro) {
    setFiltros((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(f)) nuevo.delete(f);
      else nuevo.add(f);
      return nuevo;
    });
  }

  return (
    <Command label="Modelos del proveedor" className="overflow-hidden rounded-lg border border-linea bg-superficie" loop>
      <div className="flex items-center gap-2.5 border-b border-linea px-3.5">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-tinta-3" strokeWidth={1.75} />
        <Command.Input placeholder={`Buscar entre ${modelos.length} modelos…`} className="h-11 w-full bg-transparent text-[14px] text-tinta outline-none placeholder:text-tinta-3" />
      </div>
      {hayGratuitos || hayImagenes ? (
        <div className="flex items-center gap-2 border-b border-linea bg-fondo/50 px-3.5 py-2">
          <span className="text-[12px] text-tinta-3">Mostrar solo</span>
          {hayGratuitos ? <Ficha activa={filtros.has("gratuitos")} onClick={() => alternar("gratuitos")}>Gratuitos</Ficha> : null}
          {hayImagenes ? <Ficha activa={filtros.has("imagenes")} onClick={() => alternar("imagenes")}>Admiten imágenes</Ficha> : null}
          <span className="ml-auto text-[12px] tabular-nums text-tinta-3">{visibles.length}</span>
        </div>
      ) : null}
      <Command.List className="max-h-[300px] overflow-y-auto overscroll-contain p-1.5">
        <Command.Empty className="px-3 py-8 text-center text-[13px] text-tinta-3">Ningún modelo coincide con la búsqueda.</Command.Empty>
        {visibles.map((m) => {
          const elegido = m.id === valor;
          return (
            <Command.Item
              key={m.id}
              value={`${m.nombre} ${m.id}`}
              onSelect={() => onCambio(m.id)}
              className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 transition-colors data-[selected=true]:bg-superficie-2 ${elegido ? "bg-acento-suave/60" : ""}`}
            >
              <span
                aria-hidden="true"
                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition-colors ${
                  elegido ? "border-acento bg-acento text-sobre-intenso" : "border-linea-2 text-transparent"
                }`}
              >
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] text-tinta">{m.nombre}</span>
                {m.nombre !== m.id ? <span className="block truncate font-mono text-[11.5px] text-tinta-3">{m.id}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {m.sugerido ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-acento-suave px-2 py-[2px] text-[11px] font-medium text-acento">
                    <Sparkles aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
                    Sugerido
                  </span>
                ) : null}
                {m.gratuito ? <span className="rounded-full bg-ok-suave px-2 py-[2px] text-[11px] font-medium text-ok">Gratis</span> : null}
                {m.imagenes ? (
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-superficie-2 text-tinta-3">
                    <ImageIcon aria-label="Admite imágenes" className="h-3 w-3" strokeWidth={2} />
                  </span>
                ) : null}
              </span>
            </Command.Item>
          );
        })}
      </Command.List>
    </Command>
  );
}

function Ficha({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={`rounded-full border px-2.5 py-[3px] text-[12px] font-medium transition-colors ${
        activa ? "border-pizarra bg-pizarra text-marfil" : "border-linea-2 bg-superficie text-tinta-2 hover:border-tinta-3/50"
      }`}
    >
      {children}
    </button>
  );
}
