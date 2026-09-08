import { Link } from "react-router-dom";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";

export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  return (
    <Pagina titulo={`Hola, ${nombre}`} bajada="Tu punto de partida. Desde aquí llegas a tus grupos y a la práctica libre.">
      <div className="grid grid-cols-2 gap-4">
        <Link to="/estudiante/grupos" className="rounded-lg border border-linea bg-superficie p-5 transition hover:border-acento-linea">
          <h2 className="font-semibold">Mis grupos</h2>
          <p className="mt-1 text-[13px] text-tinta-2">Los ejercicios que te asignó el docente, ordenados por nivel. Llega en la iteración 4.</p>
        </Link>
        <Link to="/estudiante/practica" className="rounded-lg border border-linea bg-superficie p-5 transition hover:border-acento-linea">
          <h2 className="font-semibold">Práctica libre</h2>
          <p className="mt-1 text-[13px] text-tinta-2">Diagramas propios, sin ejercicio. Por ahora abre la prueba de concepto del diagramador.</p>
        </Link>
      </div>
    </Pagina>
  );
}
