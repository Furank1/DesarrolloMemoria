import { Accesos } from "../../componentes/Accesos";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";

export function InicioDocente() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  return (
    <Pagina titulo={`Buenas, ${nombre}`}>
      <Accesos
        accesos={[
          { a: "/docente/ejercicios", titulo: "Ejercicios", descripcion: "Crear, publicar y despublicar el material del curso.", figura: "entidad" },
          { a: "/docente/grupos", titulo: "Grupos", descripcion: "Integrantes y ruta de aprendizaje de cada grupo.", figura: "relacion" },
          { a: "/docente/cuentas", titulo: "Cuentas de estudiante", descripcion: "Desactivar, reactivar y eliminar cuentas.", figura: "atributo" },
        ]}
      />
    </Pagina>
  );
}
