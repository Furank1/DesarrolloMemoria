import { Search } from "lucide-react";
import { Dialog } from "radix-ui";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Aviso, Boton, clasesCampo } from "./Formulario";

export interface OpcionSeleccion {
  id: number;
  titulo: string;
  /** Texto secundario a la derecha del título (un correo, los grupos de un estudiante). */
  detalle?: ReactNode;
  /** Lo que se compara con el filtro; las mayúsculas y las tildes no importan. */
  buscable: string;
}

export interface SeccionSeleccion {
  titulo: ReactNode;
  /** Nombre de la sección para los lectores de pantalla, si el título no es texto. */
  etiqueta: string;
  opciones: OpcionSeleccion[];
}

interface Props {
  titulo: string;
  /** Una línea bajo el título: qué se está eligiendo y para qué. */
  descripcion: ReactNode;
  etiquetaFiltro: string;
  secciones: SeccionSeleccion[];
  /** Qué mostrar cuando no queda nada por agregar. */
  vacio: ReactNode;
  /** Texto del botón de confirmar según cuántos se eligieron. */
  textoConfirmar: (cantidad: number) => string;
  /** Por qué la selección actual no se puede confirmar, o null si se puede. */
  bloqueo?: (ids: number[]) => string | null;
  /** Agrega los elegidos. Devuelve el mensaje de error, o null si salió bien y el panel puede cerrarse. */
  onConfirmar: (ids: number[]) => Promise<string | null>;
  onCerrar: () => void;
}

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * HU-14 y HU-15. Elegir varios elementos de una lista y agregarlos de una vez.
 * Todos los candidatos se ven desde el principio, agrupados en secciones; el
 * filtro solo acota. Los elegidos se envían en el orden en que aparecen, no en
 * el que se marcaron, para que el resultado sea predecible (en la ruta, ese es
 * el orden dentro de cada nivel).
 */
export function SeleccionMultiple({ titulo, descripcion, etiquetaFiltro, secciones, vacio, textoConfirmar, bloqueo, onConfirmar, onCerrar }: Props) {
  const [filtro, setFiltro] = useState("");
  const [elegidos, setElegidos] = useState<Set<number>>(() => new Set());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idBase = useId();
  const idDescripcion = `${idBase}-descripcion`;

  const visibles = useMemo(() => {
    const texto = normalizar(filtro.trim());
    return secciones
      .map((s) => ({ ...s, opciones: texto ? s.opciones.filter((o) => normalizar(o.buscable).includes(texto)) : s.opciones }))
      .filter((s) => s.opciones.length > 0);
  }, [filtro, secciones]);

  const total = secciones.reduce((n, s) => n + s.opciones.length, 0);
  const idsVisibles = visibles.flatMap((s) => s.opciones.map((o) => o.id));
  const todosVisiblesElegidos = idsVisibles.length > 0 && idsVisibles.every((id) => elegidos.has(id));
  const algunoVisibleElegido = idsVisibles.some((id) => elegidos.has(id));

  // En el orden de la lista; los elegidos que el filtro oculta siguen contando.
  const ordenados = secciones.flatMap((s) => s.opciones.map((o) => o.id)).filter((id) => elegidos.has(id));
  const motivo = ordenados.length ? (bloqueo?.(ordenados) ?? null) : null;

  function alternar(id: number) {
    setError(null);
    setElegidos((previos) => {
      const nuevos = new Set(previos);
      if (nuevos.has(id)) nuevos.delete(id);
      else nuevos.add(id);
      return nuevos;
    });
  }

  function alternarVisibles() {
    setError(null);
    setElegidos((previos) => {
      const nuevos = new Set(previos);
      for (const id of idsVisibles) {
        if (todosVisiblesElegidos) nuevos.delete(id);
        else nuevos.add(id);
      }
      return nuevos;
    });
  }

  async function confirmar() {
    if (!ordenados.length || motivo || enviando) return;
    setEnviando(true);
    const fallo = await onConfirmar(ordenados);
    setEnviando(false);
    if (fallo) setError(fallo);
  }

  return (
    <Dialog.Root open onOpenChange={(abierto) => !abierto && !enviando && onCerrar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="velo fixed inset-0 z-50 bg-velo backdrop-blur-[2px]" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <Dialog.Content
            aria-describedby={idDescripcion}
            className="emerger pointer-events-auto flex max-h-full w-full max-w-[560px] flex-col rounded-xl border border-linea bg-superficie shadow-[var(--sombra-dialogo)] focus:outline-none"
          >
            <div className="border-b border-linea px-6 pb-4 pt-6">
              <Dialog.Title className="mb-1 text-[22px] font-semibold leading-tight tracking-[-0.01em] text-tinta">{titulo}</Dialog.Title>
              <p id={idDescripcion} className="mb-4 text-[14px] leading-relaxed text-tinta-2">
                {descripcion}
              </p>
              {total > 0 ? (
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" strokeWidth={1.6} />
                  <input
                    type="search"
                    aria-label={etiquetaFiltro}
                    placeholder={etiquetaFiltro}
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value)}
                    className={`${clasesCampo()} !h-[38px] !pl-9 !text-[14px]`}
                  />
                </div>
              ) : null}
            </div>

            {total === 0 ? (
              <p className="px-6 py-10 text-center text-[14px] text-tinta-3">{vacio}</p>
            ) : (
              <>
                <label className="flex cursor-pointer items-center gap-3 border-b border-linea bg-superficie-2 px-6 py-2.5 text-[13px] text-tinta-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 cursor-pointer accent-acento"
                    checked={todosVisiblesElegidos}
                    ref={(el) => {
                      if (el) el.indeterminate = algunoVisibleElegido && !todosVisiblesElegidos;
                    }}
                    disabled={idsVisibles.length === 0}
                    onChange={alternarVisibles}
                  />
                  {filtro.trim() ? `Elegir los ${idsVisibles.length} que coinciden` : `Elegir todos (${idsVisibles.length})`}
                </label>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain sm:max-h-[min(52vh,440px)]">
                  {visibles.length === 0 ? (
                    <p className="px-6 py-8 text-center text-[14px] text-tinta-3">Nada coincide con «{filtro.trim()}».</p>
                  ) : (
                    visibles.map((s) => (
                      <section key={s.etiqueta} aria-label={s.etiqueta}>
                        <h3 className="sticky top-0 z-[1] border-b border-linea bg-superficie px-6 pb-1.5 pt-3 text-[12.5px] font-semibold text-tinta-3">
                          {s.titulo}
                        </h3>
                        <ul>
                          {s.opciones.map((o) => (
                            <li key={o.id} className="border-b border-linea-suave last:border-b-0">
                              <label className="flex cursor-pointer items-center gap-3 px-6 py-2.5 text-[14px] transition-colors hover:bg-superficie-2">
                                {/* El nombre de la casilla es solo el título; el detalle la describe. */}
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 shrink-0 cursor-pointer accent-acento"
                                  checked={elegidos.has(o.id)}
                                  onChange={() => alternar(o.id)}
                                  aria-labelledby={`${idBase}-${o.id}`}
                                  aria-describedby={o.detalle ? `${idBase}-${o.id}-detalle` : undefined}
                                />
                                {/* En el teléfono el detalle baja bajo el título para no recortar el nombre. */}
                                <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-3">
                                  <span id={`${idBase}-${o.id}`} className="min-w-0 truncate font-medium text-tinta sm:flex-1">
                                    {o.titulo}
                                  </span>
                                  {o.detalle ? (
                                    <span
                                      id={`${idBase}-${o.id}-detalle`}
                                      title={typeof o.detalle === "string" ? o.detalle : undefined}
                                      className="min-w-0 truncate text-[13px] text-tinta-3 sm:max-w-[45%] sm:shrink-0 sm:text-right"
                                    >
                                      {o.detalle}
                                    </span>
                                  ) : null}
                                </span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))
                  )}
                </div>
              </>
            )}

            <div className="border-t border-linea px-6 py-4">
              {error ? <Aviso>{error}</Aviso> : motivo ? <Aviso tipo="info">{motivo}</Aviso> : null}
              <div className="flex items-center justify-end gap-2.5">
                <Boton variante="normal" onClick={onCerrar} disabled={enviando}>
                  Cancelar
                </Boton>
                <Boton onClick={() => void confirmar()} disabled={!ordenados.length || !!motivo || enviando}>
                  {enviando ? "Agregando…" : textoConfirmar(ordenados.length)}
                </Boton>
              </div>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
