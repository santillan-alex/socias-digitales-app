"use client"

import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"

const PushNotifications = dynamic(() => import("./PushNotifications"), { ssr: false })
// Match the existing prompt's excluded surfaces; never load its auth/push bundle
// on the public catalogue or on authentication screens.
const PUBLIC_PATHS = ["/preview", "/propuesta/afiliadas-productos", "/catalogo", "/envio/confirmar", "/login", "/registro", "/auth", "/crear-contrasena", "/bienvenida"]

export default function DeferredPushNotifications() {
  const pathname = usePathname() ?? ""
  return !pathname || PUBLIC_PATHS.some(path => pathname.startsWith(path)) ? null : <PushNotifications />
}
