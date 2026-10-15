import { ChevronDown, LogOut, Sparkles, UserRound } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Suspense } from "react";
import { m } from "motion/react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useSesion } from "../estado/sesion";
import { ENTRADA, RESORTE, transicion } from "../movimiento";
import { inicioDe } from "../utilidades/rutas";
import { hayTransicionEnCurso } from "../utilidades/transiciones";
import { precargar } from "../vistasDiferidas";
import { EsqueletoPagina } from "./Esqueletos";
import { Marca } from "./Marca";
import { SelectorTema } from "./SelectorTema";

interface Item {
  a: string;
  texto: string;
  exacto?: boolean;
  /** Otras direcciones (por prefijo) en que el ítem también se marca como activo. */
  tambien?: string[];
}

const menuEstudiante: Item[] = [
  { a: "/estudiante", texto: "Inicio", exacto: true },
  // Los ejercicios se abren desde la ruta de un grupo (HU-16).
  { a: "/estudiante/grupos", texto: "Mis grupos", tambien: ["/estudiante/ejercicios/"] },
  { a: "/estudiante/practica", texto: "Práctica libre" },
];

const menuDocente: Item[] = [
  { a: "/docente", texto: "Inicio", exacto: true },
  { a: "/docente/ejercicios", texto: "Ejercicios" },
  { a: "/docente/grupos", texto: "Grupos" },
  { a: "/docente/cuentas", texto: "Cuentas de estudiante" },
];

/** Vistas con diagramador: el lienzo ocupa todo el alto que queda, sin desplazar la página. */
const VISTAS_EDITOR = [/^\/estudiante\/ejercicios\/[^/]+$/, /^\/estudiante\/practica\/[^/]+$/, /^\/docente\/ejercicios\/[^/]+$/, /^\/docente\/grupos\/[^/]+\/soluciones\//];

/**
 * Ítem de navegación. El activo se marca con una "hoja" que se desliza de un
 * ítem a otro al navegar (layoutId compartido).
 */
function Enlace({ item }: { item: Item }) {
  const { pathname } = useLocation();
  const tambien = item.tambien?.some((prefijo) => pathname.startsWith(prefijo)) ?? false;
  return (
    <NavLink
      to={item.a}
      end={item.exacto}
      onMouseEnter={() => precargar(item.a)}
      onFocus={() => precargar(item.a)}
      className={({ isActive }) =>
        `relative inline-flex h-10 items-center rounded-md px-3 text-[14px] transition-colors ${isActive || tambien ? "font-medium text-tinta" : "text-tinta-2 hover:bg-superficie-2/80 hover:text-tinta"}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive || tambien ? <m.span layoutId="hoja-activa" transition={RESORTE.suave} aria-hidden="true" className="absolute inset-0 rounded-md bg-superficie-2" /> : null}
          <span className="relative">{item.texto}</span>
        </>
      )}
    </NavLink>
  );
}

function Iniciales({ nombre, className = "" }: { nombre: string; className?: string }) {
  const letras = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-pizarra font-serif text-sobre-intenso ${className}`}>
      {letras}
    </span>
  );
}

const claseItemMenu =
  "flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-tinta-2 outline-none transition-colors data-[highlighted]:bg-superficie-2 data-[highlighted]:text-tinta";

/** Menú de la cuenta: quién está conectado, acceso a IA, perfil, tema y salir. */
function MenuCuenta() {
  const usuario = useSesion((s) => s.usuario)!;
  const salir = useSesion((s) => s.salir);
  const navegar = useNavigate();
  const rotulo = usuario.rol === "docente" ? "Docente" : "Estudiante";

  async function cerrarSesion() {
    await salir();
    navegar("/login", { replace: true });
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Menú de la cuenta: ${usuario.nombre} · ${rotulo}`}
          className="flex h-10 items-center gap-2 rounded-full pl-1 pr-2.5 text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta data-[state=open]:bg-superficie-2"
        >
          <Iniciales nombre={usuario.nombre} className="h-8 w-8 text-[12.5px]" />
          <span aria-hidden="true" className="max-w-[200px] truncate text-[13.5px] font-medium text-tinta">
            {usuario.nombre}
          </span>
          <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} className="flotante z-40 w-[280px] rounded-xl border border-linea bg-superficie p-1.5 shadow-suave">
          <div className="flex items-center gap-2.5 px-2.5 pb-2.5 pt-2">
            <Iniciales nombre={usuario.nombre} className="h-9 w-9 text-[13px]" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[13.5px] font-medium text-tinta">{usuario.nombre}</p>
              <p className="text-[12px] text-tinta-3">{rotulo}</p>
            </div>
          </div>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-linea" />
          <DropdownMenu.Item asChild className={claseItemMenu}>
            <Link to="/acceso-ia" onMouseEnter={() => precargar("/acceso-ia")}>
              <Sparkles aria-hidden="true" className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />
              Acceso a IA
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={claseItemMenu}>
            <Link to="/perfil" onMouseEnter={() => precargar("/perfil")}>
              <UserRound aria-hidden="true" className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />
              Perfil
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-linea" />
          <div className="px-1.5 py-1.5">
            <SelectorTema conTexto />
          </div>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-linea" />
          <DropdownMenu.Item className={claseItemMenu} onSelect={() => void cerrarSesion()}>
            <LogOut aria-hidden="true" className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />
            Cerrar sesión
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Barra superior: marca, navegación del rol y menú de la cuenta. */
function BarraSuperior() {
  const usuario = useSesion((s) => s.usuario)!;
  const menu = usuario.rol === "docente" ? menuDocente : menuEstudiante;
  return (
    <header className="sticky top-0 z-30 border-b border-linea bg-superficie/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-7 gap-y-2 px-4 py-2.5">
        <Link to={inicioDe(usuario.rol)} aria-label="Plataforma DER, ir al inicio" className="rounded-md">
          <Marca compacta />
        </Link>
        <nav aria-label="Principal" className="flex flex-auto flex-wrap gap-0.5">
          {menu.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
        </nav>
        <MenuCuenta />
      </div>
    </header>
  );
}

/** Armazón de la aplicación: barra superior según el rol y área de contenido. */
export function Shell() {
  const ubicacion = useLocation();
  const enEditor = VISTAS_EDITOR.some((r) => r.test(ubicacion.pathname));

  return (
    <div className={`flex flex-col bg-fondo ${enEditor ? "h-screen" : "min-h-full"}`}>
        <BarraSuperior />
        <main className={`min-w-0 flex-1 ${enEditor ? "min-h-0" : ""}`}>
          {/* Cada vista entra con un fundido breve; si llega por una transición de vista, esa ya la anima. */}
          <m.div
            key={ubicacion.pathname}
            initial={hayTransicionEnCurso() ? false : ENTRADA.initial}
            animate={ENTRADA.animate}
            transition={transicion("normal")}
            className={enEditor ? "h-full" : "min-h-full"}
          >
            {/* Las vistas diferidas muestran un esqueleto mientras llegan. */}
            <Suspense fallback={<EsqueletoPagina texto="Cargando la vista…" />}>
              <Outlet />
            </Suspense>
          </m.div>
        </main>
      </div>
  );
}

/** Cabecera de página con título y acciones a la derecha. */
export function Pagina({ titulo, bajada, acciones, children, ancho = "normal" }: { titulo: string; bajada?: React.ReactNode; acciones?: React.ReactNode; children?: React.ReactNode; ancho?: "normal" | "completo" }) {
  return (
    <div className={`px-8 pb-16 pt-10 ${ancho === "normal" ? "mx-auto max-w-[1240px]" : ""}`}>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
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
