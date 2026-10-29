/**
 * Isotipo (una entidad unida a una relación de Chen, con el rombo relleno en
 * el acento) y nombre de la plataforma: "ER" en negrita, por entidad-relación.
 * `compacta` deja solo el isotipo; `nombreEnEscritorio` oculta el nombre en
 * pantallas chicas, donde la barra lo necesita para la navegación.
 */
export function Marca({ className = "", compacta = false, nombreEnEscritorio = false }: { className?: string; compacta?: boolean; nombreEnEscritorio?: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 30 22" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[30px] shrink-0 text-acento" aria-hidden="true">
        <rect x="1" y="6" width="12" height="10" rx="1.5" />
        <path d="M13 11h4" />
        <path d="M23 5l6 6-6 6-6-6z" fill="currentColor" />
      </svg>
      {compacta ? null : (
        <span className={`titular whitespace-nowrap text-[21.6px] leading-none text-tinta ${nombreEnEscritorio ? "max-md:hidden" : ""}`}>
          <b className="font-bold">ER</b>
          <span className="font-normal">udito</span>
        </span>
      )}
    </div>
  );
}
