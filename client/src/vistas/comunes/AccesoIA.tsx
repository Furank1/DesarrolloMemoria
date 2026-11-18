import { Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Hueso } from "../../componentes/Esqueletos";
import { Aviso } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";
import { Asistente } from "../../ia/Asistente";
import { useAccesoIA } from "../../ia/estado";
import { EstadoDelAcceso } from "../../ia/EstadoDelAcceso";

type Edicion = null | "nuevo" | "modelo";

/**
 * HU-18. Cada usuario conecta su propia cuenta de un proveedor de modelos de
 * lenguaje. Sin acceso, muestra el asistente; con acceso, su estado y acciones.
 */
export function AccesoIA() {
  const rol = useSesion((s) => s.usuario!.rol);
  const { acceso, cargando, error, cargar } = useAccesoIA();
  const [edicion, setEdicion] = useState<Edicion>(null);

  useEffect(() => {
    void cargar(true);
  }, [cargar]);

  const configurado = acceso && acceso.estado !== "sin-configurar";
  return (
    <Pagina titulo="Acceso a IA" bajada={
        // Las vistas del docente van sin bajada.
        rol === "docente"
          ? undefined
          : "Las funciones con IA usan tu propia cuenta de un proveedor. Conéctala una vez y elige el modelo. Habilita la retroalimentación automática sobre tus soluciones a los ejercicios."
      }>
      <div className="max-w-[760px]">
        {error ? (
          <Aviso>
            {error}{" "}
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => void cargar(true)}>
              Reintentar
            </button>
          </Aviso>
        ) : null}

        {!acceso && cargando ? (
          <div role="status" aria-label="Cargando tu acceso a IA" className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Hueso key={i} className="h-[64px] rounded-md" />
            ))}
          </div>
        ) : null}

        {acceso?.porDefecto && !configurado ? (
          <Aviso tipo="info">
            Mientras no conectes una cuenta propia, las funciones con IA usan el modelo de la universidad (
            <span className="font-mono text-[13px]">{acceso.porDefecto.modelo}</span>), sin costo para ti.
            {acceso.porDefecto.disponible ? "" : " En este momento no está disponible."} Si conectas tu cuenta, se usará la tuya.
          </Aviso>
        ) : null}

        {acceso && configurado && !edicion ? (
          <EstadoDelAcceso acceso={acceso} onCambiarModelo={() => setEdicion("modelo")} onReemplazar={() => setEdicion("nuevo")} />
        ) : null}

        {acceso?.porDefecto && acceso.estado === "listo" && !edicion ? (
          <p className="mt-4 text-[14px] text-tinta-2">Si eliminas tu acceso, volverás a usar el modelo de la universidad.</p>
        ) : null}

        {acceso && (!configurado || edicion) ? (
          <section aria-label="Configurar el acceso a IA">
            <Asistente
              key={edicion ?? "inicial"}
              modo={edicion === "modelo" ? "modelo" : "nuevo"}
              acceso={edicion ? acceso : null}
              onTerminar={() => setEdicion(null)}
              onCancelar={edicion ? () => setEdicion(null) : undefined}
            />
          </section>
        ) : null}

        <p className="mt-8 flex gap-3.5 text-[14px] leading-relaxed text-tinta-2">
          <Lock aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-tinta-3" strokeWidth={1.5} />
          <span>
            La clave se guarda cifrada, es de uso exclusivo de tu cuenta y nunca vuelve a mostrarse. El navegador no se comunica con el proveedor: cada consulta pasa por el
            servidor de ERudito, con {rol === "docente" ? "la imagen que importes" : "el minimundo del ejercicio, su diagrama de referencia y tu solución"}, y se
            descuenta de la cuota o el saldo de tu cuenta. Los niveles gratuitos de algunos proveedores pueden usar lo que envías para entrenar sus modelos. Al
            eliminar el acceso se borra la clave; para invalidarla del todo, revócala también en la consola del proveedor.
          </span>
        </p>
      </div>
    </Pagina>
  );
}
