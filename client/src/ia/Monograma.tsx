import { PROVEEDORES, type ProveedorIA } from "@der/shared";

/**
 * Inicial del proveedor en una placa con los tonos de la notación de Chen.
 * No se usan logotipos de las marcas: solo su nombre.
 */
const TONO: Record<ProveedorIA, string> = {
  openrouter: "bg-relacion-fondo text-relacion border-relacion/30",
  gemini: "bg-atributo-fondo text-atributo border-atributo/30",
  openai: "bg-entidad-fondo text-entidad border-entidad/30",
  anthropic: "bg-acento-suave text-acento border-acento-linea",
};

export function Monograma({ proveedor, tamano = "normal" }: { proveedor: ProveedorIA; tamano?: "normal" | "grande" }) {
  const medidas = tamano === "grande" ? "h-11 w-11 text-[19px]" : "h-9 w-9 text-[16px]";
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-[10px] border font-semibold leading-none ${medidas} ${TONO[proveedor]}`}
    >
      {PROVEEDORES[proveedor].nombre.replace(/^Google /, "").charAt(0)}
    </span>
  );
}
