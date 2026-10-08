import { Accesos } from "../../componentes/Accesos";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";

export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  return (
    <Pagina titulo={`Hola, ${nombre}`}>
      <Accesos
        accesos={[
          { a: "/estudiante/ejercicios", titulo: "Ejercicios", descripcion: "Resuelve los ejercicios del docente y pide retroalimentación sobre tu solución.", figura: "entidad" },
          { a: "/estudiante/grupos", titulo: "Mis grupos", descripcion: "Los ejercicios que te asignó el docente, ordenados por nivel.", figura: "atributo" },
          { a: "/estudiante/practica", titulo: "Práctica libre", descripcion: "Diagramas propios, sin ejercicio ni retroalimentación.", figura: "relacion" },
        ]}
      />
    </Pagina>
  );
}
