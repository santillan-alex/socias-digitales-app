import Image from 'next/image'

type CatalogoNavidadHeroProps = {
  titleId: string
  eyebrow: string
  description: string
  collectionHref?: string
  actionLabel: string
}

// The gift scene is editorial ambience, not a replacement for the actual product
// photographs shown in the catalogue below. The festive crossing stays outside it.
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
      <figure className="sd-catalog-welcome-scene">
        <div className="sd-catalog-welcome-scene-image">
          <Image src="/art/catalogo-navidad-escena-editorial-v2.webp" alt="Ambientación navideña editorial con una selección de regalos" width={1400} height={1050} sizes="(max-width: 699px) calc(100vw - 32px), (max-width: 1050px) calc(100vw - 56px), (max-width: 1199px) calc(100vw - 88px), (max-width: 1408px) calc((100vw - 88px) / 2), 660px" priority />
        </div>
      </figure>
      <div className="sd-catalog-santa-lane" aria-hidden="true">
        <div className="sd-catalog-welcome-santa" />
      </div>
    </section>
  )
}
