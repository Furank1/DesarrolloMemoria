import { Pagina, Pendiente } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";

export function Perfil() {
  const usuario = useSesion((s) => s.usuario)!;
  return (
    <Pagina titulo="Perfil" bajada="Tus datos de cuenta. El rol no se puede cambiar.">
      <div className="mb-4 max-w-[720px] rounded-lg border border-linea bg-superficie p-5">
        <dl className="grid grid-cols-[150px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt className="text-tinta-2">Nombre</dt>
          <dd className="m-0">{usuario.nombre}</dd>
          <dt className="text-tinta-2">Correo</dt>
          <dd className="m-0">{usuario.correo}</dd>
          <dt className="text-tinta-2">Rol</dt>
          <dd className="m-0">
            <span className="rounded-full bg-acento-suave px-2.5 py-0.5 text-xs font-semibold text-acento">{usuario.rol === "docente" ? "Docente" : "Estudiante"}</span>
            <span className="ml-2 text-tinta-3">Se define al crear la cuenta y no se puede cambiar.</span>
          </dd>
        </dl>
      </div>
      <div className="max-w-[720px]">
        <Pendiente iteracion={2} historias="HU-04 (edición de nombre, correo y contraseña)" />
      </div>
    </Pagina>
  );
}
