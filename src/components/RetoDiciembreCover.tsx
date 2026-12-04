import Image from 'next/image'
import styles from './RetoDiciembreCover.module.css'

type RetoDiciembreCoverProps = {
  className?: string
  priority?: boolean
  sizes?: string
}

export default function RetoDiciembreCover({
  className,
  priority = false,
  sizes = "(max-width: 639px) 100vw, (max-width: 1440px) 96vw, 1360px",
}: RetoDiciembreCoverProps) {
  return (
    <picture className={[styles.cover, className].filter(Boolean).join(' ')}>
      <source
        media="(max-width: 639px)"
        srcSet="/art/reto-diciembre-portada-mobile.webp"
        width={900}
        height={900}
      />
      <Image
        src="/art/reto-diciembre-portada-desktop.webp"
        alt="Team Socias × The Revolution Argentina. Who’s next? Te estamos buscando a vos. Reto Diciembre."
        width={1600}
        height={750}
        sizes={sizes}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        className={styles.image}
      />
    </picture>
  )
}
