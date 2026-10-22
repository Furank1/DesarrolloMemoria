/**
 * Isotipo (las tres figuras de Chen) y nombre de la plataforma. `sobreOscuro`
 * lo adapta al panel pizarra; `compacta` es la versión de la barra superior,
 * con un isotipo más pequeño.
 */
export function Marca({ className = "", sobreOscuro = false, compacta = false }: { className?: string; sobreOscuro?: boolean; compacta?: boolean }) {
  return (
    <div className={`flex items-center ${compacta ? "gap-2" : "gap-2.5"} ${className}`}>
      <svg viewBox="0 0 28 28" fill="none" className={`${compacta ? "h-6 w-6" : "h-7 w-7"} shrink-0`} aria-hidden="true">
        <rect x="1.5" y="6.5" width="12" height="8.5" rx="1" stroke={sobreOscuro ? "var(--color-arcilla)" : "var(--color-entidad)"} strokeWidth="1.7" />
        <path d="M20.5 6.5l5.5 4.25-5.5 4.25-5.5-4.25z" stroke={sobreOscuro ? "#9DB8A1" : "var(--color-relacion)"} strokeWidth="1.7" strokeLinejoin="round" />
        <ellipse cx="10" cy="22" rx="6.5" ry="3.4" stroke={sobreOscuro ? "#9DB1CB" : "var(--color-atributo)"} strokeWidth="1.7" />
      </svg>
      {compacta ? (
        <span className="text-[17px] font-semibold leading-none tracking-[-0.01em] text-tinta">Plataforma DER</span>
      ) : (
        <span className={`text-[17px] font-semibold leading-none tracking-[-0.01em] ${sobreOscuro ? "text-sobre-panel" : "text-tinta"}`}>Plataforma DER</span>
      )}
    </div>
  );
}
