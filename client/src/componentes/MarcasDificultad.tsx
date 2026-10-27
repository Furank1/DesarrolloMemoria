import { Dificultad, ETIQUETA_DIFICULTAD } from "@der/shared";

/** El nivel de un ejercicio: rombos llenos hasta su dificultad, la misma figura de la navegación. */
export function MarcasDificultad({ nivel }: { nivel: Dificultad }) {
  const hasta = Dificultad.options.indexOf(nivel);
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="inline-flex gap-[5px]">
        {Dificultad.options.map((n, i) => (
          <i key={n} className={`h-[7px] w-[7px] rotate-45 ${i <= hasta ? "bg-acento" : "bg-linea-2"}`} />
        ))}
      </span>
      {ETIQUETA_DIFICULTAD[nivel]}
    </span>
  );
}
