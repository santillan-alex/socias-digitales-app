'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import NavigationIcon from './NavigationIcon'
import { activoSeccionEstudiante, seccionesMovilesEstudiante, type StudentNavigationData, type StudentNavigationItem } from '@/lib/student-navigation'

export const MOBILE_SECTIONS = [
  { id: 'inicio', href: '/inicio', nombre: 'Inicio', icono: 'inicio', rutas: ['/inicio'] },
  { id: 'programa', href: '/clases', nombre: 'Clases', icono: 'clases', rutas: ['/clases', '/classroom'] },
  { id: 'notificaciones', href: '/notificaciones', nombre: 'Avisos', icono: 'notificaciones', rutas: ['/notificaciones'] },
  { id: 'perfil', href: '/perfil', nombre: 'Perfil', icono: 'perfil', rutas: ['/perfil', '/cuenta'] },
] as const

// The lower navigation should not cover a focused field while a phone's
// on-screen keyboard reduces the visible viewport. Pinch zoom is not a keyboard.
export function tecladoVisualVisible(enEdicion: boolean, alturaDisponible: number, alturaVisible: number, escala: number) {
  return enEdicion && escala <= 1.05 && alturaDisponible - alturaVisible >= 96
}

function useTecladoVisual() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    let alturaSinTeclado = Math.max(window.innerHeight, viewport.height)
    let frame = 0
    const movil = window.matchMedia('(max-width: 1023px)')
    const actualizar = () => {
      const foco = document.activeElement
      const enEdicion = foco instanceof HTMLElement && foco.matches(
        'textarea:not([readonly]):not([disabled]), select:not([disabled]), input:not([readonly]):not([disabled]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="hidden"]):not([type="range"]):not([type="color"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]), [contenteditable="true"]'
      )
      if (viewport.scale > 1.05 || !movil.matches) { setVisible(false); return }
      if (!enEdicion) alturaSinTeclado = Math.max(window.innerHeight, viewport.height)
      setVisible(tecladoVisualVisible(enEdicion, Math.max(alturaSinTeclado, window.innerHeight), viewport.height, viewport.scale))
    }
    const programar = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(actualizar) }
    viewport.addEventListener('resize', programar)
    window.addEventListener('resize', programar)
    document.addEventListener('focusin', programar)
    document.addEventListener('focusout', programar)
    movil.addEventListener('change', programar)
    programar()
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', programar)
      window.removeEventListener('resize', programar)
      document.removeEventListener('focusin', programar)
      document.removeEventListener('focusout', programar)
      movil.removeEventListener('change', programar)
    }
  }, [])
  return visible
}

function NavigationItems({ items, pathname, search = '' }: { items: readonly StudentNavigationItem[]; pathname: string; search?: string }) {
  const teclado = useTecladoVisual()
  return <nav className="sd-mobile-navigation" data-teclado={teclado ? "visible" : undefined} aria-label="Navegación móvil" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
    {items.map(s => {
      const activo = activoSeccionEstudiante(pathname, s, search)
      const nombre = s.id === 'farmasi' ? 'Farmasi' : s.id === 'programa' ? 'Clases' : s.id === 'notificaciones' ? 'Avisos' : s.id === 'perfil' ? 'Perfil' : s.id === 'conocer-socias' ? 'Socias' : s.nombre
      return <Link key={s.href} href={s.href} prefetch={false} aria-current={activo ? 'page' : undefined} aria-label={s.nombre} className={`sd-mobile-navigation__item ${activo ? 'sd-mobile-navigation__item--active' : ''}`}>
        <span className="sd-mobile-navigation__icon"><NavigationIcon name={s.icono} /></span>
        <span className="max-w-full break-words text-center leading-tight">{nombre}</span>
      </Link>
    })}
  </nav>
}

function NavigationConDatos({ datos }: { datos: StudentNavigationData }) {
  return <NavigationItems items={seccionesMovilesEstudiante(datos)} pathname={usePathname() ?? ''} search={useSearchParams()?.toString() ?? ''} />
}

function NavigationBase() {
  return <NavigationItems items={MOBILE_SECTIONS} pathname={usePathname() ?? ''} />
}

export default function MobileNavigation({ datos }: { datos?: StudentNavigationData } = {}) {
  return datos ? <Suspense fallback={<NavigationItems items={seccionesMovilesEstudiante(datos)} pathname="" />}><NavigationConDatos datos={datos} /></Suspense> : <NavigationBase />
}
