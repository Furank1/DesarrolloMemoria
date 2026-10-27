import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { toast, Toaster } from "sonner";
import { useTema } from "../estado/tema";

/*
 * Avisos pasajeros (Sonner): confirman una acción sin ocupar la página y se
 * apilan si llegan varios. Los errores que hay que leer con calma siguen como
 * <Aviso> dentro de la vista.
 */

export function Avisos() {
  const tema = useTema((s) => s.tema);
  return (
    <Toaster
      theme={tema === "oscuro" ? "dark" : "light"}
      position="bottom-right"
      gap={10}
      visibleToasts={4}
      icons={{
        success: <CircleCheck aria-hidden="true" className="h-[18px] w-[18px] text-ok" strokeWidth={1.75} />,
        error: <TriangleAlert aria-hidden="true" className="h-[18px] w-[18px] text-error" strokeWidth={1.75} />,
        info: <Info aria-hidden="true" className="h-[18px] w-[18px] text-tinta-3" strokeWidth={1.75} />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "flex w-[360px] items-center gap-3 rounded-xl border border-linea bg-superficie px-4 py-3 text-[13.5px] text-tinta shadow-suave",
          title: "font-medium leading-snug",
          description: "mt-0.5 text-[12.5px] leading-snug text-tinta-2",
          icon: "shrink-0 self-start mt-px",
          actionButton: "ml-auto shrink-0 rounded-md bg-pizarra px-2.5 py-1 text-[12.5px] font-medium text-marfil transition-colors hover:bg-pizarra-hover",
        },
      }}
    />
  );
}

/** Atajos para mostrar un aviso con el estilo de la plataforma. */
export const avisar = {
  exito: (titulo: string, descripcion?: string) => toast.success(titulo, { description: descripcion }),
  error: (titulo: string, descripcion?: string) => toast.error(titulo, { description: descripcion }),
  /** Aviso con una acción, como "Deshacer". */
  conAccion: (titulo: string, accion: { etiqueta: string; alElegir: () => void }, duracion = 6000) =>
    toast(titulo, { action: { label: accion.etiqueta, onClick: accion.alElegir }, duration: duracion }),
};
