import { RadioGroup } from "radix-ui";
import { claseSegmento, claseSegmentos, FondoSegmento } from "./Pestanas";

/**
 * Elegir una entre pocas opciones a la vista (por ejemplo, el orden de una
 * tabla). Es un grupo de radios: las flechas cambian la opción.
 */
export function Segmentos<T extends string>({
  etiqueta,
  opciones,
  valor,
  onCambio,
  id,
}: {
  etiqueta: string;
  opciones: { valor: T; texto: string }[];
  valor: T;
  onCambio: (valor: T) => void;
  /** Distingue el fondo deslizante si hay más de un control en la vista. */
  id: string;
}) {
  return (
    <RadioGroup.Root aria-label={etiqueta} value={valor} onValueChange={(v) => onCambio(v as T)} orientation="horizontal" className={`${claseSegmentos} isolate`}>
      {opciones.map((o) => (
        <RadioGroup.Item key={o.valor} value={o.valor} className={claseSegmento}>
          {o.texto}
          {o.valor === valor ? <FondoSegmento id={id} /> : null}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
