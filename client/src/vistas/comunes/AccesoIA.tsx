import { Pagina, Pendiente } from "../../componentes/Shell";

export function AccesoIA() {
  return (
    <Pagina titulo="Acceso a IA" bajada="La retroalimentación usa tu propio acceso a un servicio de modelos de lenguaje.">
      <div className="max-w-[720px]">
        <Pendiente iteracion={4} historias="HU-18" />
      </div>
    </Pagina>
  );
}
