import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { Boton } from "../componentes/Formulario";
import { ENTRADA, transicion } from "../movimiento";

const FRASES = [
  "Leyendo el minimundo…",
  "Recorriendo tus entidades y relaciones…",
  "Comparando el significado con lo que pide el ejercicio…",
  "Redactando pistas…",
];

/**
 * HU-22. Mientras se genera la retroalimentación: un DER que se dibuja en
 * ciclo, frases de avance, el tiempo transcurrido y la opción de cancelar.
 * La importación de imágenes (HU-23) lo usa con sus propias frases.
 */
export function Generando({
  desde,
  onCancelar,
  frases = FRASES,
  etiqueta = "Generando la retroalimentación",
}: {
  desde: number;
  onCancelar: () => void;
  frases?: readonly string[];
  etiqueta?: string;
}) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const segundos = Math.max(0, Math.floor((ahora - desde) / 1000));
  const frase = frases[Math.min(frases.length - 1, Math.floor(segundos / 4))]!;

  return (
    <div role="status" aria-label={etiqueta} className="flex flex-col items-center px-4 py-10 text-center">
      <svg viewBox="0 0 150 70" className="h-[70px] w-[150px]" fill="none" aria-hidden="true">
        <path d="M50 46h20M98 46h20" stroke="var(--color-linea-2)" strokeWidth={1.5} strokeLinecap="round" pathLength={1} className="trazar-ciclo" style={{ animationDelay: "0.35s" }} />
        <path d="M27 34V23" stroke="var(--color-linea-2)" strokeWidth={1.5} strokeLinecap="round" pathLength={1} className="trazar-ciclo" style={{ animationDelay: "0.5s" }} />
        <rect x="6" y="34" width="44" height="24" rx="1.5" strokeWidth={1.5} fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" pathLength={1} className="trazar-ciclo" />
        <path d="M84 32l14 14-14 14-14-14z" strokeWidth={1.5} strokeLinejoin="round" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" pathLength={1} className="trazar-ciclo" style={{ animationDelay: "0.15s" }} />
        <rect x="118" y="34" width="28" height="24" rx="1.5" strokeWidth={1.5} fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" pathLength={1} className="trazar-ciclo" style={{ animationDelay: "0.25s" }} />
        <ellipse cx="27" cy="15" rx="16" ry="7.5" strokeWidth={1.5} fill="var(--color-atributo-fondo)" stroke="var(--color-atributo)" pathLength={1} className="trazar-ciclo" style={{ animationDelay: "0.6s" }} />
        <path d="M118 8l2.2 5.8L126 16l-5.8 2.2L118 24l-2.2-5.8L110 16l5.8-2.2z" fill="var(--color-acento)" className="chispa" />
      </svg>
      <div className="mt-5 h-5" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <m.p key={frase} {...ENTRADA} transition={transicion("normal")} className="text-[13.5px] text-tinta-2">
            {frase}
          </m.p>
        </AnimatePresence>
      </div>
      <p className="mt-1.5 text-[12px] tabular-nums text-tinta-3">
        {segundos} s · puede tardar hasta un minuto y medio
      </p>
      <Boton variante="silencioso" className="mt-4" onClick={onCancelar}>
        Cancelar
      </Boton>
    </div>
  );
}
