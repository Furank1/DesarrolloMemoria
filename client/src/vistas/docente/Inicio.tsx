import { Link } from "react-router-dom";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";

export function InicioDocente() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const accesos = [
    { a: "/docente/ejercicios", t: "Ejercicios", d: "Crear, publicar y despublicar. Iteración 3." },
    { a: "/docente/grupos", t: "Grupos", d: "Integrantes y ruta de aprendizaje. Iteraciones 3 y 4." },
    { a: "/docente/cuentas", t: "Cuentas de estudiante", d: "Desactivar, reactivar y eliminar. Iteración 2." },
  ];
  return (
    <Pagina titulo={`Buenas, ${nombre}`} bajada="Tu punto de partida. Desde aquí administras ejercicios, grupos y cuentas.">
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
