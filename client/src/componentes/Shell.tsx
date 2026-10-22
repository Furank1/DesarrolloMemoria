import { LogOut, Sparkles, UserRound } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Suspense } from "react";
import { m } from "motion/react";
import { Link, Outlet, useLocation, useMatch, useNavigate } from "react-router-dom";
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
  { a: "/docente/cuentas", texto: "Cuentas" },
];

/**
 * Vistas con diagramador: el lienzo ocupa toda la pantalla, sin la barra de
 * navegación. Su propia cabecera trae cómo volver.
 */
const VISTAS_EDITOR = [/^\/estudiante\/ejercicios\/[^/]+$/, /^\/estudiante\/practica\/[^/]+$/, /^\/docente\/ejercicios\/[^/]+$/, /^\/docente\/grupos\/[^/]+\/soluciones\//];

/**
 * Ítem de navegación. El activo va en negrita y con una regla gruesa de tinta
 * al pie, que se desliza de un ítem a otro al navegar (layoutId compartido).
 */
function Enlace({ item }: { item: Item }) {
  const { pathname } = useLocation();
  const coincide = useMatch({ path: item.a, end: item.exacto ?? false }) !== null;
  const activo = coincide || (item.tambien?.some((prefijo) => pathname.startsWith(prefijo)) ?? false);
  return (
    <Link
      to={item.a}
      aria-current={activo ? "page" : undefined}
      onMouseEnter={() => precargar(item.a)}
      onFocus={() => precargar(item.a)}
      className={`relative inline-flex shrink-0 items-center whitespace-nowrap text-[14px] transition-colors ${activo ? "font-semibold text-tinta" : "text-tinta-2 hover:text-tinta"}`}
    >
      {item.texto}
      {activo ? <m.span layoutId="regla-activa" transition={RESORTE.suave} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-tinta" /> : null}
    </Link>
  );
}

/** Iniciales en un cuadro: con trazo para el estudiante, relleno para el docente. */
function Iniciales({ nombre, relleno, className = "" }: { nombre: string; relleno: boolean; className?: string }) {
  const letras = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center font-mono text-[11px] font-medium ${relleno ? "bg-pizarra text-marfil" : "border-[1.5px] border-tinta text-tinta"} ${className}`}
    >
      {letras}
    </span>
  );
}

const claseItemMenu =
  "flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 text-[13.5px] text-tinta-2 outline-none transition-colors data-[highlighted]:bg-superficie-2 data-[highlighted]:text-tinta";

/** Menú de la cuenta, a la derecha de la barra: quién está conectado, acceso a IA, perfil, tema y salir. */
function MenuCuenta() {
  const usuario = useSesion((s) => s.usuario)!;
  const salir = useSesion((s) => s.salir);
  const navegar = useNavigate();
  const rotulo = usuario.rol === "docente" ? "Docente" : "Estudiante";
  // En la barra va el nombre y el primer apellido, con la inicial del segundo.
  const partes = usuario.nombre.split(/\s+/).filter(Boolean);
  const corto = partes.length > 2 ? `${partes.slice(0, 2).join(" ")} ${partes[2]![0]}.` : usuario.nombre;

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
          className="flex shrink-0 items-center gap-2.5 py-2.5 text-[14px] text-tinta outline-none focus-visible:outline-2 focus-visible:outline-tinta"
        >
          <Iniciales nombre={usuario.nombre} relleno={usuario.rol === "docente"} className="h-7 w-7" />
          <span aria-hidden="true" className="max-w-[220px] truncate max-sm:hidden">
            {corto}
          </span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} className="flotante z-40 w-[264px] rounded-sm border-[1.5px] bg-superficie p-1.5">
          <div className="px-2.5 pb-2 pt-1.5 leading-tight">
            <p className="truncate text-[13.5px] font-semibold text-tinta">{usuario.nombre}</p>
            <p className="rotulo mt-1">{rotulo}</p>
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

/** Barra superior: la marca, la navegación del rol y la cuenta, sobre una regla de tinta. */
function BarraSuperior() {
  const usuario = useSesion((s) => s.usuario)!;
  const menu = usuario.rol === "docente" ? menuDocente : menuEstudiante;
  return (
    <header className="sticky top-0 z-30 flex items-stretch justify-between gap-6 border-b-[1.5px] border-tinta bg-fondo px-4 sm:px-8">
      <div className="flex min-w-0 items-stretch gap-7">
        <Link to={inicioDe(usuario.rol)} aria-label="Plataforma DER, ir al inicio" className="flex shrink-0 items-center py-3.5">
          <Marca nombreEnEscritorio />
        </Link>
        <nav aria-label="Principal" className="flex min-w-0 items-stretch gap-7 overflow-x-auto">
          {menu.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
        </nav>
      </div>
      <MenuCuenta />
    </header>
  );
}

/** Armazón de la aplicación: la barra superior según el rol y el área de contenido. */
export function Shell() {
  const ubicacion = useLocation();
  const enEditor = VISTAS_EDITOR.some((r) => r.test(ubicacion.pathname));

  return (
    <div className={`flex flex-col bg-fondo ${enEditor ? "h-screen" : "min-h-full"}`}>
      {enEditor ? null : <BarraSuperior />}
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

/**
 * Cabecera de página: un rótulo opcional (dónde se está), el título y las
 * acciones a la derecha. El contenido va centrado en una columna de 1200 px.
 */
export function Pagina({
  titulo,
  rotulo,
  bajada,
  acciones,
  children,
  ancho = "normal",
}: {
  titulo: string;
  rotulo?: React.ReactNode;
  bajada?: React.ReactNode;
  acciones?: React.ReactNode;
  children?: React.ReactNode;
  ancho?: "normal" | "completo";
}) {
  return (
    <div className={`px-4 pb-16 pt-10 sm:px-8 ${ancho === "normal" ? "mx-auto max-w-[1264px]" : ""}`}>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          {rotulo ? <span className="rotulo">{rotulo}</span> : null}
          <h1 className="titular text-[32px] leading-[1.1] text-tinta">{titulo}</h1>
          {bajada ? <p className="mt-1 max-w-[68ch] text-[14.5px] leading-relaxed text-tinta-2">{bajada}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 items-center gap-3">{acciones}</div> : null}
      </header>
      {children}
    </div>
  );
}
