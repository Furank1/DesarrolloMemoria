import { Pagina, Pendiente } from "../../componentes/Shell";

export function CuentasDocente() {
  return (
    <Pagina titulo="Cuentas de estudiante" bajada="Todas las cuentas se crean por registro propio. Desde aquí puedes desactivarlas o eliminarlas.">
      <Pendiente iteracion={2} historias="HU-05" />
    </Pagina>
  );
}
