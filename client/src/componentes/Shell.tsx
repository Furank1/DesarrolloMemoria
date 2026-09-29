import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useSesion } from "../estado/sesion";
import { Marca } from "./Marca";
import { SelectorTema } from "./SelectorTema";

interface Item {
  a: string;
  texto: string;
  icono: React.ReactNode;
  /** Prefijo de ruta que marca el ítem como activo; por defecto, la propia ruta. */
  coincide?: string;
  exacto?: boolean;
}

const I = {
  inicio: <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />,
  grupos: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0113 0" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M15.5 14.5a5 5 0 016 5" />
    </>
  ),
  practica: (
    <>
      <rect x="3" y="5" width="8" height="6" rx="1" />
      <path d="M17 12l4 4-4 4-4-4z" />
      <ellipse cx="7" cy="18" rx="4" ry="2.3" />
      <path d="M11 8h6M17 12v-4" />
    </>
  ),
  ejercicios: (
    <>
      <path d="M5 4h10l4 4v12a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z" />
      <path d="M15 4v4h4M8 13h8M8 17h5" />
    </>
  ),
  cuentas: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0116 0" />
    </>
  ),
  ia: (
    <>
      <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z" />
      <path d="M5 17l.9 2.1L8 20l-2.1.9L5 23l-.9-2.1L2 20l2.1-.9z" />
    </>
  ),
  perfil: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
  salir: <path d="M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5M15 16l4-4-4-4M19 12H9" />,
};

const menuEstudiante: Item[] = [
  { a: "/estudiante", texto: "Inicio", icono: I.inicio, exacto: true },
  { a: "/estudiante/grupos", texto: "Mis grupos", icono: I.grupos },
  { a: "/estudiante/practica", texto: "Práctica libre", icono: I.practica },
];

const menuDocente: Item[] = [
  { a: "/docente", texto: "Inicio", icono: I.inicio, exacto: true },
  { a: "/docente/ejercicios", texto: "Ejercicios", icono: I.ejercicios },
  { a: "/docente/grupos", texto: "Grupos", icono: I.grupos },
  { a: "/docente/cuentas", texto: "Cuentas de estudiante", icono: I.cuentas },
];

const menuCuenta: Item[] = [
  { a: "/acceso-ia", texto: "Acceso a IA", icono: I.ia },
  { a: "/perfil", texto: "Perfil", icono: I.perfil },
];

function Enlace({ item }: { item: Item }) {
  return (
    <NavLink
      to={item.a}
      end={item.exacto}
      className={({ isActive }) =>
        `group flex items-center gap-2.5 rounded-md border px-2.5 py-[7px] text-[13.5px] transition ${
          isActive
            ? "border-linea bg-superficie font-medium text-tinta shadow-hoja"
            : "border-transparent text-tinta-2 hover:bg-superficie-2/80 hover:text-tinta"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <svg
            viewBox="0 0 24 24"
            className={`h-[17px] w-[17px] shrink-0 transition ${isActive ? "text-acento" : "text-tinta-3 group-hover:text-tinta-2"}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {item.icono}
          </svg>
          {item.texto}
        </>
      )}
    </NavLink>
  );
}

function Iniciales({ nombre }: { nombre: string }) {
  const letras = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-acento-suave font-serif text-[14px] text-acento">
      {letras}
    </span>
  );
}

/** Armazón de la aplicación: barra lateral según el rol y área de contenido. */
export function Shell() {
  const usuario = useSesion((s) => s.usuario)!;
  const salir = useSesion((s) => s.salir);
  const navegar = useNavigate();
  const menu = usuario.rol === "docente" ? menuDocente : menuEstudiante;
  const rotulo = usuario.rol === "docente" ? "Docente" : "Estudiante";

  async function cerrarSesion() {
    await salir();
    navegar("/login", { replace: true });
  }

  return (
    <div className="grid min-h-full grid-cols-[248px_1fr] bg-fondo">
      <aside className="sticky top-0 flex h-screen flex-col gap-1 border-r border-linea bg-fondo px-3.5 pb-4 pt-6">
        <Marca className="px-2 pb-7" />
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {menu.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
        </nav>
        <div className="flex-1" />
        <div className="px-2.5 pb-1.5 pt-4 text-[12px] font-medium text-tinta-3">Cuenta</div>
        <nav aria-label="Cuenta" className="flex flex-col gap-1">
          {menuCuenta.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            className="group flex items-center gap-2.5 rounded-md border border-transparent px-2.5 py-[7px] text-left text-[13.5px] text-tinta-2 transition hover:bg-superficie-2/80 hover:text-tinta"
          >
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0 text-tinta-3 transition group-hover:text-tinta-2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {I.salir}
            </svg>
            Cerrar sesión
          </button>
        </nav>
        <div className="mt-3 flex items-center gap-2.5 border-t border-linea px-1.5 pt-4">
          <Iniciales nombre={usuario.nombre} />
          <div className="min-w-0 leading-tight">
            {/* Se ve en dos líneas; los lectores de pantalla lo leen como una sola. */}
            <span className="sr-only">
              {usuario.nombre} · {rotulo}
            </span>
            <p aria-hidden="true" className="truncate text-[13px] font-medium text-tinta">
              {usuario.nombre}
            </p>
            <p aria-hidden="true" className="text-[12px] text-tinta-3">
              {rotulo}
            </p>
          </div>
        </div>
        <SelectorTema className="mx-1.5 mt-3" />
      </aside>
      <main className="min-w-0 bg-superficie/60">
        <Outlet />
      </main>
    </div>
  );
}

/** Cabecera de página con título y acciones a la derecha. */
export function Pagina({ titulo, bajada, acciones, children, ancho = "normal" }: { titulo: string; bajada?: React.ReactNode; acciones?: React.ReactNode; children?: React.ReactNode; ancho?: "normal" | "completo" }) {
  return (
    <div className={`entrar px-12 pb-16 pt-11 ${ancho === "normal" ? "max-w-[1180px]" : ""}`}>
      <header className="mb-8 flex items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="font-serif text-[34px] font-normal leading-[1.1] tracking-[-0.02em] text-tinta">{titulo}</h1>
          {bajada ? <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-tinta-2">{bajada}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 items-center gap-2.5">{acciones}</div> : null}
      </header>
      {children}
    </div>
  );
}
