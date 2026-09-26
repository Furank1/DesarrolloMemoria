import { Link } from "react-router-dom";
import { Diagramador } from "../../diagramador/Diagramador";

/** Práctica libre: diagrama nuevo sin ejercicio (HU-06; el guardado llega con HU-09). */
export function NuevoDiagrama() {
  return (
    <div className="flex h-screen flex-col px-7 pb-6 pt-5">
      <header className="mb-3.5 flex items-end justify-between gap-4">
        <div>
          <nav aria-label="Migas" className="text-[12.5px] text-tinta-3">
            <Link to="/estudiante/practica" className="hover:text-acento hover:underline">
              Práctica libre
            </Link>
            <span className="mx-1.5">/</span>
            <span>Nuevo diagrama</span>
          </nav>
          <h1 className="text-[20px] font-semibold leading-tight tracking-tight">Nuevo diagrama</h1>
        </div>
        <span className="text-[12.5px] text-tinta-3">Por ahora los diagramas no se guardan.</span>
      </header>
      <div className="min-h-0 flex-1">
        <Diagramador titulo="Diagrama sin título" />
      </div>
    </div>
  );
}
