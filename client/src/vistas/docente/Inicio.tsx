import { Link } from "react-router-dom";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";

export function InicioDocente() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const accesos = [
    { a: "/docente/ejercicios", t: "Ejercicios", d: "Crear, publicar y despublicar el material del curso." },
    { a: "/docente/grupos", t: "Grupos", d: "Integrantes y ruta de aprendizaje de cada grupo." },
    { a: "/docente/cuentas", t: "Cuentas de estudiante", d: "Desactivar, reactivar y eliminar cuentas." },
  ];
  return (
    <Pagina titulo={`Buenas, ${nombre}`}>
      <div className="grid grid-cols-3 gap-4">
        {accesos.map((x) => (
          <Link key={x.a} to={x.a} className="rounded-lg border border-linea bg-superficie p-5 transition hover:border-acento-linea">
            <h2 className="font-semibold">{x.t}</h2>
            <p className="mt-1 text-[13px] text-tinta-2">{x.d}</p>
          </Link>
        ))}
      </div>
    </Pagina>
  );
}
