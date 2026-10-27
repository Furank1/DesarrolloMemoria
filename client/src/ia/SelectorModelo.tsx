import type { ModeloIA } from "@der/shared";
import { Command } from "cmdk";
import { ImageIcon, Search, Sparkles } from "lucide-react";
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
    <Command label="Modelos del proveedor" loop>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.6} />
        <Command.Input
          placeholder={`Buscar entre ${modelos.length} modelos`}
          className="h-[38px] w-full rounded-md border border-linea-2 bg-superficie pl-9 pr-3 text-[14px] text-tinta outline-none transition placeholder:text-tinta-3 focus:border-acento focus:ring-[3px] focus:ring-acento-suave"
        />
      </div>
      {hayGratuitos || hayImagenes ? (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-[13px] text-tinta-3">Mostrar solo</span>
          {hayGratuitos ? <Ficha activa={filtros.has("gratuitos")} onClick={() => alternar("gratuitos")}>Gratuitos</Ficha> : null}
          {hayImagenes ? <Ficha activa={filtros.has("imagenes")} onClick={() => alternar("imagenes")}>Admiten imágenes</Ficha> : null}
          <span className="ml-auto text-[13px] tabular-nums text-tinta-3">{visibles.length}</span>
        </div>
      ) : null}
      <Command.List className="-mx-1 mt-3 max-h-[340px] overflow-y-auto overscroll-contain px-1 [&_[cmdk-list-sizer]]:grid [&_[cmdk-list-sizer]]:gap-2">
        <Command.Empty className="px-3 py-8 text-center text-[13px] text-tinta-3">Ningún modelo coincide con la búsqueda.</Command.Empty>
        {visibles.map((m) => {
          const elegido = m.id === valor;
          return (
            <Command.Item
              key={m.id}
              value={`${m.nombre} ${m.id}`}
              onSelect={() => onCambio(m.id)}
              className={`flex cursor-pointer items-center gap-3.5 rounded-[12px] border px-4 py-3.5 transition-colors ${
                elegido ? "border-acento bg-acento-suave" : "border-linea hover:border-linea-2 data-[selected=true]:border-linea-2"
              }`}
            >
              <span aria-hidden="true" className={`h-[18px] w-[18px] shrink-0 rounded-full transition-[border] ${elegido ? "border-[5px] border-acento" : "border-[1.5px] border-linea-2"}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-tinta">{m.nombre}</span>
                {m.nombre !== m.id ? <span className="block truncate text-[13px] text-tinta-3">{m.id}</span> : null}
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
      className={`h-6 rounded-full border px-2.5 text-[13px] font-medium transition-colors ${
        activa ? "border-transparent bg-acento-suave text-acento-tinta" : "border-linea bg-superficie-2 text-tinta-2 hover:border-linea-2"
      }`}
    >
      {children}
    </button>
  );
}
