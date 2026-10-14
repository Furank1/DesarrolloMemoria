import { useLayoutEffect, useRef, useState } from "react";
import { useDiagrama } from "../contexto";

/**
 * Nombre de un elemento, editable en el mismo lienzo (doble clic, Enter o F2).
 * Enter confirma, Esc deshace, y un nombre vacío vuelve al que tenía. El campo
 * crece con el texto gracias a una copia invisible que fija su tamaño.
 */
export function NombreEditable({ id, nombre, className = "" }: { id: string; nombre: string; className?: string }) {
  const editando = useDiagrama((s) => s.editandoId === id);
  const editar = useDiagrama((s) => s.editar);
  const renombrar = useDiagrama((s) => s.renombrar);
  const [valor, setValor] = useState(nombre);
  const campo = useRef<HTMLInputElement>(null);
  const original = useRef(nombre);
  const terminado = useRef(false);

  // Efecto de diseño: el foco se toma apenas se dibuja el campo, antes de que
  // llegue la siguiente tecla; si no, las primeras letras del nombre se
  // pierden o disparan atajos del lienzo.
  useLayoutEffect(() => {
    if (!editando) return;
    original.current = nombre;
    terminado.current = false;
    setValor(nombre);
    // Si el nodo todavía está oculto (React Flow no lo ha medido), el campo no
    // acepta el foco: se reintenta en los cuadros siguientes.
    let intentos = 0;
    let marco = 0;
    const enfocar = () => {
      const el = campo.current;
      if (!el) return;
      el.focus();
      if (document.activeElement === el) el.select();
      else if (++intentos < 30) marco = requestAnimationFrame(enfocar);
    };
    enfocar();
    return () => cancelAnimationFrame(marco);
    // Depende solo de `editando`: el nombre cambia mientras se escribe y no debe reiniciar el campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando]);

  if (!editando) {
    return <span className={`whitespace-pre ${className}`}>{nombre || " "}</span>;
  }

  function terminar(confirmar: boolean) {
    if (terminado.current) return;
    terminado.current = true;
    const limpio = valor.trim();
    renombrar(id, confirmar && limpio ? limpio : original.current);
    editar(null);
  }

  // El campo y su copia invisible ocupan la misma celda de la grilla: la copia
  // fija el tamaño y el campo la cubre exacto, sin el ancho ni el alto propios
  // de un <input> (que agrandaban la figura y bajaban el texto).
  return (
    <span className="relative inline-grid">
      <span aria-hidden="true" className={`invisible col-start-1 row-start-1 whitespace-pre pr-[2px] ${className}`}>
        {valor || " "}
      </span>
      <input
        ref={campo}
        value={valor}
        size={1}
        maxLength={80}
        spellCheck={false}
        aria-label="Nombre del elemento"
        onChange={(e) => {
          setValor(e.target.value);
          renombrar(id, e.target.value);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            terminar(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            terminar(false);
          }
        }}
        onBlur={() => terminar(true)}
        className={`nodrag nopan col-start-1 row-start-1 h-full w-full min-w-0 border-0 bg-transparent p-0 text-center outline-none ${className}`}
      />
    </span>
  );
}
