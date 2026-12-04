import LoginForm from './LoginForm'

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }

// Read the query during the server render instead of hiding the entire form
// behind useSearchParams/Suspense on a prerendered page. Keep the original
// URLSearchParams.get('next') rule: the first value wins when repeated.
export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams
  const destinoSolicitado = typeof next === 'string' ? next : Array.isArray(next) ? next[0] ?? null : null
  return <LoginForm destinoSolicitado={destinoSolicitado} />
}
