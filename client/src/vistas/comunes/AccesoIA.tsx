import { EyeOff, Lock, Send, Wallet } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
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
  const habilita =
    rol === "docente"
      ? "Habilita la importación de diagramas desde imágenes en el editor de ejercicios."
      : "Habilita la retroalimentación automática sobre tus soluciones a los ejercicios.";

  return (
    <Pagina titulo="Acceso a IA" bajada={`Conecta tu propia cuenta de un proveedor de modelos de lenguaje. ${habilita}`}>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {error ? (
            <Aviso>
              {error}{" "}
              <button type="button" className="font-medium underline underline-offset-2" onClick={() => void cargar(true)}>
                Reintentar
              </button>
            </Aviso>
          ) : null}

          {!acceso && cargando ? (
            <div role="status" aria-label="Cargando tu acceso a IA" className="rounded-lg border border-linea bg-superficie p-6 shadow-hoja">
              <div className="mb-5 flex items-center gap-4">
                <Hueso className="h-11 w-11 rounded-[10px]" />
                <div className="flex-1 space-y-2">
                  <Hueso className="h-4 w-40 rounded" />
                  <Hueso className="h-3 w-56 rounded" />
                </div>
              </div>
              <Hueso className="h-16 rounded-md" />
            </div>
          ) : null}

          {acceso && configurado && !edicion ? (
            <EstadoDelAcceso acceso={acceso} onCambiarModelo={() => setEdicion("modelo")} onReemplazar={() => setEdicion("nuevo")} />
          ) : null}

          {acceso && (!configurado || edicion) ? (
            <section aria-label="Configurar el acceso a IA" className="rounded-lg border border-linea bg-superficie p-6 shadow-hoja sm:p-7">
              {!configurado && !edicion ? <Bienvenida /> : null}
              <Asistente
                key={edicion ?? "inicial"}
                modo={edicion === "modelo" ? "modelo" : "nuevo"}
                acceso={edicion ? acceso : null}
                onTerminar={() => setEdicion(null)}
                onCancelar={edicion ? () => setEdicion(null) : undefined}
              />
            </section>
          ) : null}
        </div>

        <aside aria-label="Cómo se usa tu clave" className="rounded-lg border border-linea bg-superficie-2/50 p-5">
          <h2 className="mb-4 font-serif text-[17px] font-normal tracking-[-0.01em] text-tinta">{configurado ? "Cómo se usa tu clave" : "Antes de conectar"}</h2>
          <ul className="space-y-4">
            <Nota icono={<Lock className="h-4 w-4" strokeWidth={1.75} />} titulo="Tu clave queda cifrada">
              No se vuelve a mostrar completa y es de uso exclusivo de tu cuenta: nadie más en la plataforma puede verla ni usarla.
            </Nota>
            <Nota icono={<Wallet className="h-4 w-4" strokeWidth={1.75} />} titulo="El uso se cobra a tu cuenta">
              Cada consulta se descuenta de la cuota o el saldo de tu cuenta del proveedor. La plataforma no cubre costos ni fija límites de gasto: revisa los de tu plan.
            </Nota>
            <Nota icono={<Send className="h-4 w-4" strokeWidth={1.75} />} titulo="Qué se envía al proveedor">
              {rol === "docente"
                ? "La imagen que importes y las instrucciones para convertirla."
                : "El minimundo del ejercicio, su diagrama de referencia y tu solución."}{" "}
              Aplican las condiciones de uso del proveedor; en los niveles gratuitos, puede usar esos datos para mejorar sus modelos.
            </Nota>
            <Nota icono={<EyeOff className="h-4 w-4" strokeWidth={1.75} />} titulo="Puedes quitarla cuando quieras">
              Al eliminar el acceso se borra la clave guardada. Para invalidarla del todo, revócala también en la consola del proveedor.
            </Nota>
          </ul>
        </aside>
      </div>
    </Pagina>
  );
}

function Bienvenida() {
  return (
    <div className="mb-6 flex items-start gap-4 rounded-md bg-acento-suave/50 px-4 py-3.5">
      <svg viewBox="0 0 64 40" className="h-10 w-16 shrink-0" fill="none" aria-hidden="true">
        <rect x="2" y="12" width="26" height="16" rx="1.5" strokeWidth={1.5} fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" pathLength={1} className="trazar" />
        <path d="M28 20h10" stroke="var(--color-linea-2)" strokeWidth={1.5} strokeLinecap="round" pathLength={1} className="trazar" style={{ animationDelay: "0.3s" }} />
        <path
          d="M51 8l11 12-11 12-11-12z"
          strokeWidth={1.5}
          strokeLinejoin="round"
          fill="var(--color-acento-suave)"
          stroke="var(--color-acento)"
          pathLength={1}
          className="trazar"
          style={{ animationDelay: "0.15s" }}
        />
        <path d="M51 15v10M46 20h10" stroke="var(--color-acento)" strokeWidth={1.5} strokeLinecap="round" pathLength={1} className="trazar" style={{ animationDelay: "0.6s" }} />
      </svg>
      <p className="text-[13.5px] leading-relaxed text-tinta-2">
        Aún no conectas un proveedor. Toma un par de minutos: eliges el servicio, pegas la clave que te entrega y escoges el modelo.
      </p>
    </div>
  );
}

function Nota({ icono, titulo, children }: { icono: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-superficie text-tinta-2 shadow-hoja">
        {icono}
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-tinta">{titulo}</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-tinta-2">{children}</p>
      </div>
    </li>
  );
}
