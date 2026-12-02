import Image from 'next/image'

type CatalogoNavidadHeroProps = {
  titleId: string
  eyebrow: string
  description: string
  collectionHref?: string
  actionLabel: string
}

// A gift editorial made with existing, verified catalogue photography.
// The festive ornament scene is purely decorative and never covers a product photo.
export default function CatalogoNavidadHero({ titleId, eyebrow, description, collectionHref, actionLabel }: CatalogoNavidadHeroProps) {
  return (
    <section aria-labelledby={titleId} className="sd-catalog-welcome">
      <div className="sd-catalog-welcome-copy">
        <p className="sd-catalog-welcome-kicker"><span aria-hidden="true">✦</span> {eyebrow}</p>
        <h1 id={titleId}>Bienvenida a nuestra <em>Navidad.</em></h1>
        <p className="sd-catalog-welcome-lead">{description}</p>
        {collectionHref && <a href={collectionHref} className="sd-catalog-welcome-action">{actionLabel}</a>}
        <p className="sd-catalog-welcome-signature">La guía de regalos <span aria-hidden="true">·</span> Diciembre 2026</p>
      </div>
      <figure className="sd-catalog-welcome-scene" aria-label="Selección de productos del catálogo de Navidad">
        <div className="sd-catalog-welcome-santa" aria-hidden="true" />
        <div className="sd-catalog-welcome-photos">
          <div className="sd-catalog-welcome-photo sd-catalog-welcome-photo-main">
            <Image src="/catalogo/mujerblack/400289522215-bebe-black-refinada.webp" alt="Cartera Bebe negra con cadena dorada" width={1254} height={1254} sizes="(max-width: 699px) 53vw, 32vw" priority />
          </div>
          <div className="sd-catalog-welcome-photo sd-catalog-welcome-photo-pink">
            <Image src="/catalogo/mujerblack/400281647404-pink-mujer-refinada.webp" alt="Billetera Tommy Hilfiger rosa" width={1254} height={1254} sizes="(max-width: 699px) 34vw, 18vw" loading="eager" />
          </div>
          <div className="sd-catalog-welcome-photo sd-catalog-welcome-photo-beauty">
            <Image src="/catalogo/mujerblack/400287345380-aceites-refinada.webp" alt="Set de aceites labiales" width={1254} height={1254} sizes="(max-width: 699px) 34vw, 18vw" loading="eager" />
          </div>
        </div>
        <figcaption className="sd-catalog-welcome-caption">Detalles para regalar y regalarte <span aria-hidden="true">✦</span></figcaption>
      </figure>
    </section>
  )
}
