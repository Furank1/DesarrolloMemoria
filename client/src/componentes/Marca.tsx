export function Marca({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 font-bold text-[15px] tracking-tight ${className}`}>
      <svg viewBox="0 0 26 26" fill="none" className="h-[26px] w-[26px] shrink-0" aria-hidden="true">
        <rect x="1.5" y="6" width="11" height="8" rx="1" stroke="var(--color-entidad)" strokeWidth="1.8" />
        <path d="M19 6.5l5 4.5-5 4.5-5-4.5z" stroke="var(--color-relacion)" strokeWidth="1.8" />
        <ellipse cx="9" cy="21" rx="6" ry="3.2" stroke="var(--color-atributo)" strokeWidth="1.8" />
      </svg>
      Plataforma DER
    </div>
  );
}
