import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";

/**
 * Proveedores de presentación comunes a toda la aplicación. Motion respeta la
 * preferencia de movimiento reducido del sistema y carga solo las funciones
 * que se usan; las pistas (tooltips) comparten su espera, así que al pasar de
 * un botón a otro la siguiente aparece sin demora.
 */
export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <Tooltip.Provider delayDuration={450} skipDelayDuration={250}>
          {children}
        </Tooltip.Provider>
      </MotionConfig>
    </LazyMotion>
  );
}
