import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' } as const

// Reuse the same general public view. Personal alias routes remain independent.
export default function CatalogoIndexPage() {
  redirect('/catalogo-flor')
}
