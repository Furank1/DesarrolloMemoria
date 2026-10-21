/**
 * Isotipo (las tres figuras de Chen, cada una en su lápiz) y nombre de la
 * plataforma. `compacta` deja solo el isotipo: el margen angosto del
 * diagramador. `nombreEnEscritorio` oculta el nombre en pantallas chicas,
 * donde la barra superior lo necesita para la navegación.
 */
export function Marca({ className = "", compacta = false, nombreEnEscritorio = false }: { className?: string; compacta?: boolean; nombreEnEscritorio?: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 30 30" fill="none" className="h-[30px] w-[30px] shrink-0" aria-hidden="true">
        <rect x="2" y="3" width="15" height="10" rx="1" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.8" />
        <path d="M22 9.5l6 4.5-6 4.5-6-4.5z" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth="1.8" strokeLinejoin="round" />
        <ellipse cx="10" cy="23" rx="7" ry="4" fill="var(--color-atributo-fondo)" stroke="var(--color-atributo)" strokeWidth="1.8" />
      </svg>
      {compacta ? null : <span className={`titular whitespace-nowrap text-[17px] leading-none text-tinta ${nombreEnEscritorio ? "max-md:hidden" : ""}`}>Plataforma DER</span>}
    </div>
  );
}
