/**
 * Isotipo (una entidad y una relación de Chen, en trazo de tinta) y nombre de
 * la plataforma. `compacta` deja solo el isotipo; `nombreEnEscritorio` oculta
 * el nombre en pantallas chicas, donde la barra lo necesita para la navegación.
 */
export function Marca({ className = "", compacta = false, nombreEnEscritorio = false }: { className?: string; compacta?: boolean; nombreEnEscritorio?: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 26 16" fill="none" className="h-4 w-[26px] shrink-0 text-tinta" aria-hidden="true">
        <rect x="0.75" y="3.75" width="11" height="8.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M19 1.5 L25 8 L19 14.5 L13 8 Z" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      {compacta ? null : <span className={`whitespace-nowrap text-[15px] font-semibold leading-none text-tinta ${nombreEnEscritorio ? "max-md:hidden" : ""}`}>Plataforma DER</span>}
    </div>
  );
}
