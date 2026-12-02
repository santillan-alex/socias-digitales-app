import type {ReactNode} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import RetoVideo from './RetoVideo'
import styles from './RetoClassroom.module.css'

export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean;tipo?:'bienvenida'|'clase';completada?:boolean}
export type OnboardingReto={estado:'sin_conectar'|'pendiente'|'verificando'|'activa'|'error';enlaceUrl?:string;catalogoUrl?:string;error?:string}
export type NegocioReto={facturacionUSD:number|null;comisionUSD:number|null;puntos:number|null}
export type FotoComunidadReto={src:string;alt:string}
export type RetoClassroomProps={
 clases:ClaseRetoPublica[]|null;error:boolean;mostrarUpgrade:boolean;exclusivo?:boolean;calendario?:ReactNode
 onboarding?:OnboardingReto;bienvenida?:ClaseRetoPublica|null;videoBienvenida?:ReactNode;negocio?:NegocioReto;ranking?:ReactNode
 comunidad?:{habilitada:boolean;fotos?:FotoComunidadReto[]};activos?:{portadaSrc?:string;florSrc?:string};brochureUrl?:string;registroProgreso?:boolean
}

function IconoReto({tipo,className=''}:{tipo:'play'|'bolso'|'meta'|'flecha'|'check'|'personas'|'grafico'|'estrella';className?:string}){
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{tipo==='play'?<><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 8 6 4-6 4z"/></>:tipo==='bolso'?<><path d="M4 8h16l1 13H3L4 8z"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></>:tipo==='meta'?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>:tipo==='check'?<path d="m5 12 4 4L19 6"/>:tipo==='personas'?<><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/></>:tipo==='grafico'?<><path d="M4 3v17h17M8 15l4-5 4 2 5-7"/></>:tipo==='estrella'?<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>:<path d="M5 12h14m-6-6 6 6-6 6"/>}</svg>
}

function numero(value:number|null|undefined){return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null}
function moneda(value:number|null|undefined){const n=numero(value);return n===null?'—':new Intl.NumberFormat('es-AR',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',maximumFractionDigits:2}).format(n)}
function puntosTexto(value:number|null|undefined){const n=numero(value);return n===null?'—':new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(n)}
function enlaceSeguro(value:string|undefined,fallback:string){
 if(!value)return fallback
 if(/^\/[A-Za-z0-9/_-]*$/.test(value))return value
 try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}
 return fallback
}

const fotosReales:FotoComunidadReto[]=[
 {src:'/reto-diciembre/flor-encuentro.webp',alt:'Flor compartiendo una charla en un encuentro de Socias Digitales'},
 {src:'/reto-diciembre/comunidad-encuentro.webp',alt:'Un encuentro presencial de la comunidad Socias Digitales'},
 {src:'/reto-diciembre/comunidad-socias.webp',alt:'Socias conversando durante uno de los encuentros'},
]

export default function RetoClassroom({clases,error,mostrarUpgrade,exclusivo=false,calendario,onboarding={estado:'sin_conectar'},bienvenida=null,videoBienvenida,negocio,ranking,comunidad,activos,brochureUrl,registroProgreso=false}:RetoClassroomProps){
 const conectada=onboarding.estado==='activa',puntos=conectada?numero(negocio?.puntos):null
 const portada=activos?.portadaSrc,flor=activos?.florSrc??'/reto-diciembre/flor-bienvenida.webp'
 const fotos=(comunidad?.fotos??fotosReales).slice(0,3)
 const vincular=enlaceSeguro(onboarding.enlaceUrl,'/afiliadas/catalogo-personal'),catalogo=enlaceSeguro(onboarding.catalogoUrl,'/afiliadas/catalogo-personal')
 const mensaje=onboarding.estado==='activa'?'Tu afiliación está conectada.':onboarding.estado==='pendiente'?'Tu afiliación está pendiente en Whop.':onboarding.estado==='verificando'?'Estamos comprobando tu afiliación.':onboarding.estado==='error'?'No pudimos comprobar tu afiliación.':'Activá tu espacio de ventas.'
 const video=videoBienvenida??(bienvenida?<RetoVideo id={bienvenida.id} registro={registroProgreso} completada={bienvenida.completada===true}/>:null)
 const clasesDelReto=(clases??[]).filter(c=>c.activo&&c.id!==bienvenida?.id)

 return <main data-platform-role="member" className={styles.dashboard}>
  <div className={styles.container}>
   <nav aria-label="Tu espacio del Reto" className={styles.topNav}>
    <Link href={exclusivo?'/perfil':'/inicio'} className={styles.back}>← {exclusivo?'Mi perfil':'Mi inicio'}</Link>
    <span className={styles.edition}>The Revolution Argentina <span aria-hidden="true">✳</span> Diciembre</span>
   </nav>

   <header className={styles.hero}>
    {portada&&<div className={styles.cover}><Image src={portada} width={1600} height={750} priority sizes="(max-width: 1100px) 100vw, 1120px" alt="The Revolution Argentina · Reto Diciembre"/></div>}
    <div className={styles.heroBottom}><div><p className={styles.eyebrow}>Tu próximo capítulo</p><h1 className={styles.heroTitle}>¡Bienvenida al<br/><em>Reto Diciembre!</em></h1></div><Link href="#bienvenida-reto" className={styles.heroCta}>Empezar con Flor <IconoReto tipo="flecha"/></Link></div>
   </header>

   <nav aria-label="Secciones del Reto" className={styles.sectionNav}>
    <a href="#bienvenida-reto">01 · Empezá acá</a><a href="#clases-reto">Mis clases</a><a href="#mi-negocio-reto">Mi negocio</a><a href="#comunidad-reto">La comunidad</a>
   </nav>

   <section id="bienvenida-reto" aria-labelledby="bienvenida-titulo" className={styles.welcome}>
    <div className={styles.welcomeCopy}><p className={styles.step}>01 <span>Tu primer paso</span></p><h2 id="bienvenida-titulo">Primero, <em>conocé a Flor.</em></h2><p>Antes de empezar, mirá tu bienvenida y conocé cómo vamos a vivir este reto juntas.</p><figure className={styles.florPortrait}><Image src={flor} width={1000} height={1333} sizes="(max-width: 640px) 96px, 160px" alt="Flor trabajando con su computadora"/><figcaption>Flor Schauman<span>Socias Digitales</span></figcaption></figure></div>
    <div className={styles.welcomeVideo}>{video?<><p className={styles.videoEyebrow}><IconoReto tipo="play"/> Tu bienvenida con Flor</p><div className={styles.player}>{video}</div></>:<div className={styles.videoUnavailable}><IconoReto tipo="play"/><p>Tu bienvenida con Flor</p><span>El video todavía no está disponible.</span></div>}</div>
   </section>

   <section aria-labelledby="afiliacion-reto" className={`${styles.affiliation} ${conectada?styles.affiliationReady:''}`}>
    <div className={styles.affiliationIntro}><span className={styles.stepCircle}>{conectada?<IconoReto tipo="check"/>:'02'}</span><div><p className={styles.eyebrow}>Tu enlace, tu negocio</p><h2 id="afiliacion-reto">{mensaje}</h2><p>{conectada?'Ya podés entrar a tus clases y compartir tu catálogo.':onboarding.estado==='error'?(onboarding.error??'Volvé a intentarlo para conocer el estado de tu cuenta.'):onboarding.estado==='pendiente'?'Cuando Whop la active, comprobá tu vinculación para continuar.':'Vinculá un enlace de un producto de MujerBlack para continuar.'}</p></div></div>
    <Link href={conectada?catalogo:vincular} className={conectada?styles.darkButton:styles.lightButton}>{conectada?'Abrir mi catálogo':onboarding.estado==='verificando'?'Ver mi vinculación':onboarding.estado==='pendiente'||onboarding.estado==='error'?'Comprobar vinculación':'Vincular mi cuenta'}<IconoReto tipo="flecha"/></Link>
   </section>

   <section id="clases-reto" aria-labelledby="clases-titulo" className={styles.classes}>
    <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Aprender. Aplicar. Avanzar.</p><h2 id="clases-titulo">Tus clases del Reto.</h2></div><span className={styles.smallStatus}>{conectada?'Tu aula está activa':'Se habilitan con tu afiliación'}</span></div>
    {!conectada&&<p className={styles.mutedIntro}>Conectá tu afiliación para entrar a las clases de esta edición.</p>}
    {error?<p role="alert" className={styles.notice}>No pudimos cargar las clases. <Link href="/reto-diciembre">Volver a intentar</Link></p>:!clasesDelReto.length?<p role="status" className={styles.notice}>Todavía no hay clases publicadas para esta edición.</p>:<div className={styles.lessonGrid}>{clasesDelReto.map((clase,index)=><article key={clase.id} className={`${styles.lesson} ${!conectada?styles.lessonInactive:''}`}>
     <div className={styles.lessonTop}><span className={styles.lessonNumber}>{String(index+1).padStart(2,'0')}</span><IconoReto tipo="play"/></div><p className={styles.lessonLabel}>Reto Diciembre · Clase {index+1}{conectada&&registroProgreso&&typeof clase.completada==='boolean'&&<span> · {clase.completada?'Completada':'Por ver'}</span>}</p><h3>{clase.titulo}</h3>{clase.descripcion&&<p className={styles.lessonDescription}>{clase.descripcion}</p>}<div className={styles.lessonAction}>{conectada?<RetoVideo id={clase.id} registro={registroProgreso} completada={clase.completada===true}/>:<span aria-disabled="true">Disponible al vincular tu cuenta</span>}</div>
    </article>)}</div>}
   </section>

   <section id="mi-negocio-reto" aria-labelledby="negocio-titulo" className={styles.business}>
    <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Lo que estás construyendo</p><h2 id="negocio-titulo">Mi negocio.</h2></div>{conectada?<Link href={catalogo} className={styles.textLink}>Mi catálogo <IconoReto tipo="flecha"/></Link>:<span className={styles.smallStatus}>Después de vincular tu cuenta</span>}</div>
    <div className={`${styles.businessOverview} ${!conectada?styles.businessInactive:''}`}>
     <div className={styles.salesTotal}><span className={styles.metricLabel}>Mi facturación</span><p>{moneda(conectada?negocio?.facturacionUSD:null)} <small>USD</small></p><span>Valor total de tus ventas</span><IconoReto tipo="grafico"/></div>
     <div className={styles.commissionTotal}><span className={styles.metricLabel}>Mi comisión</span><p>{moneda(conectada?negocio?.comisionUSD:null)} <small>USD</small></p><span>Lo que te corresponde por vender</span></div>
     <div className={styles.pointsTotal}><span className={styles.metricLabel}>Mis puntos</span><p>{puntosTexto(puntos)} <small>pts</small></p><span>1 USD facturado = 1 punto</span></div>
    </div>
    {conectada&&numero(negocio?.facturacionUSD)===null&&<p className={styles.dataNote}>Tus importes aparecerán cuando haya ventas verificadas disponibles.</p>}
    <div className={styles.goalsHeading}><IconoReto tipo="meta"/><h3>Vamos por tu próxima meta.</h3><span>USD 1 = ARS 1.700</span></div>
    <div className={styles.goals}>{[{puntos:300,premio:'Premio por definir',pesos:'510.000'},{puntos:1000,premio:'Zapatillas GirlBlack',pesos:'1.700.000'}].map((meta,index)=>{const alcanzada=puntos!==null&&puntos>=meta.puntos;return <article key={meta.puntos} className={`${styles.goal} ${alcanzada?styles.goalReached:''}`}>
     <div className={styles.goalTop}><span>Meta {String(index+1).padStart(2,'0')}</span><IconoReto tipo={alcanzada?'check':'estrella'}/></div><p className={styles.goalNumber}>{puntosTexto(meta.puntos)} <span>puntos</span></p><h4>{meta.premio}</h4><p className={styles.goalEquivalent}>ARS {meta.pesos} de facturación</p>{puntos===null?<div aria-label="Avance todavía no disponible" className={styles.progressUnavailable}/>:<progress aria-label={'Avance hacia '+meta.puntos+' puntos'} max={meta.puntos} value={Math.min(puntos,meta.puntos)}/>}<p className={styles.goalProgress}>{alcanzada?'¡Meta alcanzada!':puntos===null?'Tu avance se actualizará con tus ventas.':puntosTexto(puntos)+' de '+puntosTexto(meta.puntos)+' puntos'}</p>
    </article>})}</div>
    {conectada&&(ranking??<div className={styles.rankingPending}><IconoReto tipo="meta"/><div><h3>Tu lugar en el ranking.</h3><p>La clasificación aparecerá cuando esté disponible. Tus puntos se calculan sobre la facturación verificada.</p></div></div>)}
   </section>

   {calendario&&<div className={styles.calendar}>{calendario}</div>}

   <section id="comunidad-reto" aria-labelledby="comunidad-titulo" className={styles.community}>
    <div className={styles.communityHeading}><div><p className={styles.eyebrow}>Acá se crece acompañada</p><h2 id="comunidad-titulo">Hay algo mejor que hacerlo.<br/><em>Hacerlo juntas.</em></h2></div><IconoReto tipo="personas"/></div>
    {fotos.length>0&&<div className={styles.communityPhotos}>{fotos.map((foto,index)=><figure key={foto.src} className={index===1?styles.communityPhotoMiddle:undefined}><Image src={foto.src} alt={foto.alt} width={1000} height={1500} sizes="(max-width: 640px) 45vw, 33vw"/></figure>)}</div>}
    <div className={styles.communityBottom}><p>Compartí tus avances, conocé a otras socias y encontrá nuevas ideas para tu negocio.</p>{comunidad?.habilitada?<Link href="/comunidad" className={styles.darkButton}>Entrar a la comunidad <IconoReto tipo="flecha"/></Link>:<span className={styles.communityStatus}>Tu acceso a Comunidad todavía no está habilitado.</span>}</div>
   </section>

   {mostrarUpgrade&&<section aria-labelledby="socias-siguiente" className={styles.upgrade}>
    <div className={styles.upgradePhoto}><Image src="/reto-diciembre/flor-proximo-paso.webp" alt="Flor disfrutando de un viaje" width={1000} height={1250} sizes="(max-width: 640px) 100vw, 40vw"/></div>
    <div className={styles.upgradeCopy}><p className={styles.eyebrow}>Socias Digitales Academy</p><h2 id="socias-siguiente">Tu siguiente paso<br/>también puede ser <em>en grande.</em></h2><p>Formación, comunidad y seis meses de acompañamiento para seguir construyendo tu negocio digital.</p><ul><li>Clases y recursos</li><li>Comunidad de socias</li><li>Acompañamiento</li></ul><a href={enlaceSeguro(brochureUrl,'/socias')} className={styles.pinkButton}>{brochureUrl?'Ver el programa completo':'Conocer Socias Digitales'}<IconoReto tipo="flecha"/></a></div>
   </section>}
  </div>
 </main>
}
