import { Monitor, Moon, Sun } from "lucide-react";
import { m } from "motion/react";
import { useId } from "react";
import { useTema, type PreferenciaTema } from "../estado/tema";
import { RESORTE } from "../movimiento";

const OPCIONES: { valor: PreferenciaTema; texto: string; Icono: typeof Sun }[] = [
  { valor: "sistema", texto: "Sistema", Icono: Monitor },
  { valor: "claro", texto: "Claro", Icono: Sun },
  { valor: "oscuro", texto: "Oscuro", Icono: Moon },
];

/**
 * Selector de tema en tres posiciones. Compacto (solo íconos) en la barra
 * lateral; con texto en el perfil. El indicador se desliza entre opciones.
 */
export function SelectorTema({ conTexto = false, className = "" }: { conTexto?: boolean; className?: string }) {
  const preferencia = useTema((s) => s.preferencia);
  const fijar = useTema((s) => s.fijar);
  const grupo = useId();
  return (
    <div role="group" aria-label="Tema de la interfaz" className={`flex rounded-md bg-superficie-2 p-[3px] ${className}`}>
      {OPCIONES.map(({ valor, texto, Icono }) => {
        const activo = preferencia === valor;
        return (
          <button
            key={valor}
            type="button"
            aria-pressed={activo}
            aria-label={conTexto ? undefined : `Tema ${texto.toLowerCase()}`}
            title={conTexto ? undefined : texto}
            onClick={() => fijar(valor)}
            className={`relative flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] px-1.5 py-[5px] text-[12.5px] font-medium transition-colors ${
              activo ? "text-tinta" : "text-tinta-3 hover:text-tinta"
            }`}
          >
            {activo ? <m.span layoutId={`tema-${grupo}`} transition={RESORTE.firme} className="absolute inset-0 rounded-[7px] bg-superficie shadow-hoja" /> : null}
            <Icono aria-hidden="true" className="relative h-[15px] w-[15px]" strokeWidth={1.75} />
            {conTexto ? <span className="relative">{texto}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
