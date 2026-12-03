import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' } as const

// The bare catalogue URL is not published. Personal alias routes remain independent.
export default function CatalogoIndexPage() {
  notFound()
}
