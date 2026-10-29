import { PROVEEDORES } from "@der/shared";
import { KeyRound, LogOut, UserRound } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Suspense, useEffect } from "react";
import { m } from "motion/react";
import { Link, Outlet, useLocation, useMatch, useNavigate } from "react-router-dom";
import { useSesion } from "../estado/sesion";
import { useTema, type PreferenciaTema } from "../estado/tema";
import { useAccesoIA } from "../ia/estado";
import { ENTRADA, transicion } from "../movimiento";
import { inicioDe } from "../utilidades/rutas";
import { hayTransicionEnCurso } from "../utilidades/transiciones";
import { precargar } from "../vistasDiferidas";
import { EsqueletoPagina } from "./Esqueletos";
import { Marca } from "./Marca";
import { OPCIONES_TEMA } from "./SelectorTema";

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

/** Ítem de navegación. El activo lleva bajo su nombre un rombo pequeño en el acento: la figura de la relación. */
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
      className={`relative shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-[14px] font-[550] transition-colors ${activo ? "nav-actual text-tinta" : "text-tinta-2 hover:text-tinta"}`}
    >
      {item.texto}
    </Link>
  );
}

/** Iniciales en un círculo de tinta: el avatar de la cuenta. */
function Iniciales({ nombre, className = "" }: { nombre: string; className?: string }) {
  const letras = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-tinta text-[13px] font-bold tracking-[0.02em] text-fondo ${className}`}>
      {letras}
    </span>
  );
}

export const claseItemMenu =
  "block cursor-pointer select-none rounded-[9px] px-3 py-[9px] text-[14px] font-[550] text-tinta outline-none transition-colors data-[highlighted]:bg-superficie-2";

/** Ítem del menú de la cuenta: ícono gris a la izquierda y el texto, que puede llevar una segunda línea. */
const claseItemCuenta =
  "flex cursor-pointer select-none items-center gap-3 rounded-[9px] px-3 py-2 text-[14px] font-[550] text-tinta outline-none transition-colors data-[highlighted]:bg-superficie-2";
const claseIconoCuenta = "h-[17px] w-[17px] shrink-0 text-tinta-3";
const claseSeparador = "-mx-1.5 my-1.5 h-px bg-linea";

/** Estado del acceso a IA bajo su ítem del menú: si se puede pedir retroalimentación, sin abrir la vista. */
function EstadoIAMenu() {
  const acceso = useAccesoIA((s) => s.acceso);
  const cargar = useAccesoIA((s) => s.cargar);
  useEffect(() => {
    void cargar();
  }, [cargar]);
  if (!acceso) return null;
  const proveedor = acceso.estado === "listo" ? acceso.proveedor : null;
  return (
    <small className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-normal text-tinta-3">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${proveedor ? "bg-acento" : "bg-aviso"}`} />
      {proveedor ? `${PROVEEDORES[proveedor].nombre} conectado` : "Sin configurar"}
    </small>
  );
}

/**
 * Tema dentro del menú de la cuenta: las tres opciones en un control de
 * segmentos. Son ítems de radio del menú, para recorrerlos con las flechas, y
 * elegir uno no cierra el menú: así se ve el cambio antes de seguir.
 */
function TemaMenu() {
  const preferencia = useTema((s) => s.preferencia);
  const fijar = useTema((s) => s.fijar);
  return (
    <DropdownMenu.Group className="px-3 pb-2 pt-1">
      <DropdownMenu.Label className="mb-2 text-[12.5px] text-tinta-3">Tema</DropdownMenu.Label>
      <DropdownMenu.RadioGroup value={preferencia} onValueChange={(v) => fijar(v as PreferenciaTema)} className="grid grid-cols-3 gap-[3px] rounded-md bg-superficie-2 p-[3px]">
        {OPCIONES_TEMA.map(({ valor, texto, Icono }) => (
          <DropdownMenu.RadioItem
            key={valor}
            value={valor}
            onSelect={(e) => e.preventDefault()}
            className="flex cursor-pointer select-none items-center justify-center gap-1.5 rounded-[7px] py-[5px] text-[12.5px] font-medium text-tinta-3 outline-none transition-colors data-[highlighted]:text-tinta data-[state=checked]:bg-superficie data-[state=checked]:text-tinta data-[state=checked]:shadow-hoja data-[highlighted]:ring-2 data-[highlighted]:ring-acento-suave"
          >
            <Icono aria-hidden="true" className="h-[14px] w-[14px]" strokeWidth={1.75} />
            {texto}
          </DropdownMenu.RadioItem>
        ))}
      </DropdownMenu.RadioGroup>
    </DropdownMenu.Group>
  );
}

/** Menú de la cuenta, en el avatar: quién está conectado, acceso a IA, perfil, tema y salir. */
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
        <button type="button" aria-label={`Menú de la cuenta: ${usuario.nombre} · ${rotulo}`} className="shrink-0 rounded-full">
          <Iniciales nombre={usuario.nombre} className="h-[34px] w-[34px]" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={10} collisionPadding={12} className="flotante z-40 w-[296px] rounded-xl border border-linea bg-superficie p-1.5 shadow-suave">
          <div className="flex items-center gap-3 px-3 pb-3 pt-2.5">
            <Iniciales nombre={usuario.nombre} className="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate font-[650] leading-tight text-tinta">{usuario.nombre}</p>
              <p className="mt-0.5 truncate text-[13px] text-tinta-3">{usuario.correo}</p>
            </div>
          </div>
          <DropdownMenu.Separator className={claseSeparador} />
          <DropdownMenu.Item asChild className={claseItemCuenta}>
            <Link to="/acceso-ia" onMouseEnter={() => precargar("/acceso-ia")}>
              <KeyRound aria-hidden="true" className={claseIconoCuenta} strokeWidth={1.6} />
              <span className="min-w-0">
                Acceso a IA
                <EstadoIAMenu />
              </span>
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={claseItemCuenta}>
            <Link to="/perfil" onMouseEnter={() => precargar("/perfil")}>
              <UserRound aria-hidden="true" className={claseIconoCuenta} strokeWidth={1.6} />
              Perfil
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className={claseSeparador} />
          <TemaMenu />
          <DropdownMenu.Separator className={claseSeparador} />
          <DropdownMenu.Item className={claseItemCuenta} onSelect={() => void cerrarSesion()}>
            <LogOut aria-hidden="true" className={claseIconoCuenta} strokeWidth={1.6} />
            Cerrar sesión
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Barra superior: la marca, la navegación del rol y la cuenta, sobre el papel translúcido. */
function BarraSuperior() {
  const usuario = useSesion((s) => s.usuario)!;
  const menu = usuario.rol === "docente" ? menuDocente : menuEstudiante;
  return (
    <header className="sticky top-0 z-30 bg-fondo/85 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-[1264px] items-center gap-4 px-4 sm:gap-10 sm:px-8">
        <Link to={inicioDe(usuario.rol)} aria-label="ERudito, ir al inicio" className="shrink-0 rounded-md">
          <Marca nombreEnEscritorio />
        </Link>
        <nav aria-label="Principal" className="flex min-w-0 flex-1 gap-1 overflow-x-auto overflow-y-hidden py-1">
          {menu.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
        </nav>
        <MenuCuenta />
      </div>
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
 * Cabecera de página: las migas opcionales (dónde se está), el título en Times
 * y las acciones a la derecha. El contenido va centrado en una columna de 1200 px.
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
    <div className={`px-4 pb-24 pt-10 sm:px-8 ${ancho === "normal" ? "mx-auto max-w-[1264px]" : ""}`}>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          {rotulo ? <div className="mb-3.5 flex flex-wrap gap-2 text-[14px] text-tinta-3">{rotulo}</div> : null}
          <h1 className="titular text-[37px] font-normal leading-[1.05] text-tinta sm:text-[49.6px]">{titulo}</h1>
          {bajada ? <p className="mt-3 max-w-[60ch] text-[17px] leading-[1.45] text-tinta-2 sm:text-[19px]">{bajada}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 items-center gap-3">{acciones}</div> : null}
      </header>
      {children}
    </div>
  );
}
