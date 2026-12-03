import type {ReactNode} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import RetoVideo from './RetoVideo'
import RetoRedes from '@/components/reto/RetoRedesDeferred'
import {clasesDesbloqueadasReto} from '@/lib/reto-class-sequence'
import {aliasCatalogoPersonal} from '@/lib/catalogo-personal'
import styles from './RetoClassroom.module.css'

export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean;tipo?:'bienvenida'|'clase';completada?:boolean}
export type OnboardingReto={estado:'sin_conectar'|'pendiente'|'verificando'|'activa'|'error';enlaceUrl?:string;catalogoUrl?:string;error?:string}
export type NegocioReto={facturacionUSD:number|null;comisionUSD:number|null;puntos:number|null}
export type FotoComunidadReto={src:string;alt:string}
export type RetoClassroomProps={
 clases:ClaseRetoPublica[]|null;error:boolean;mostrarUpgrade:boolean;exclusivo?:boolean;calendario?:ReactNode
 onboarding?:OnboardingReto;bienvenida?:ClaseRetoPublica|null;videoBienvenida?:ReactNode;negocio?:NegocioReto;ranking?:ReactNode
 comunidad?:{habilitada:boolean;fotos?:FotoComunidadReto[]};activos?:{portadaSrc?:string;florSrc?:string};brochureUrl?:string;registroProgreso?:boolean;secuencia?:boolean
}

function IconoReto({tipo,className=''}:{tipo:'play'|'bolso'|'meta'|'flecha'|'check'|'personas'|'grafico'|'estrella'|'envio'|'candado';className?:string}){
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{tipo==='play'?<><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 8 6 4-6 4z"/></>:tipo==='bolso'?<><path d="M4 8h16l1 13H3L4 8z"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></>:tipo==='meta'?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>:tipo==='check'?<path d="m5 12 4 4L19 6"/>:tipo==='personas'?<><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/></>:tipo==='grafico'?<><path d="M4 3v17h17M8 15l4-5 4 2 5-7"/></>:tipo==='envio'?<><path d="M2 6h13v11H2zM15 9h4l3 4v4h-7"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></>:tipo==='candado'?<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>:tipo==='estrella'?<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>:<path d="M5 12h14m-6-6 6 6-6 6"/>}</svg>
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
 {src:'/reto-diciembre/flor-rutina.webp',alt:'Flor trabajando en su computadora mientras prepara un mate'},
 {src:'/reto-diciembre/flor-evento-hotmart.webp',alt:'Flor junto a otras emprendedoras en un evento de Hotmart'},
 {src:'/reto-diciembre/flor-viaje-mar.webp',alt:'Flor disfrutando de un viaje junto al mar'},
 {src:'/reto-diciembre/flor-viaje-india.webp',alt:'Flor visitando el Taj Mahal durante un viaje'},
]

export default function RetoClassroom({clases,error,mostrarUpgrade,exclusivo=false,calendario,onboarding={estado:'sin_conectar'},bienvenida=null,videoBienvenida,negocio,ranking,comunidad,activos,brochureUrl,registroProgreso=false,secuencia=false}:RetoClassroomProps){
 const conectada=onboarding.estado==='activa',puntos=conectada?numero(negocio?.puntos):null
 const portada=activos?.portadaSrc,flor=activos?.florSrc??'/reto-diciembre/flor-bienvenida.webp'
 const fotos=(comunidad?.fotos??fotosReales).slice(0,7)
 const vincular=enlaceSeguro(onboarding.enlaceUrl,'/afiliadas/catalogo-personal')
 const catalogoPublico=conectada&&typeof onboarding.catalogoUrl==='string'&&onboarding.catalogoUrl.startsWith('/catalogo/')&&aliasCatalogoPersonal(onboarding.catalogoUrl.slice('/catalogo/'.length))
 const catalogo=catalogoPublico?onboarding.catalogoUrl!:'/afiliadas/catalogo-personal'
 const catalogoDestino=catalogoPublico?{target:'_blank',rel:'noopener noreferrer'}:{}
 const mensaje=onboarding.estado==='activa'?'Tu afiliación está conectada.':onboarding.estado==='pendiente'?'Completá tu vinculación.':onboarding.estado==='verificando'?'Estamos comprobando tu afiliación.':onboarding.estado==='error'?'No pudimos comprobar tu afiliación.':'Activá tu espacio de ventas.'
 const video=videoBienvenida??(bienvenida?<RetoVideo id={bienvenida.id} registro={registroProgreso&&typeof bienvenida.completada==='boolean'} completada={registroProgreso&&bienvenida.completada===true} bienvenida/>:null)
 const clasesDelReto=(clases??[]).filter(c=>c.activo&&c.id!==bienvenida?.id).slice().sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id))
 const progresoBienvenidaDisponible=registroProgreso&&typeof bienvenida?.completada==='boolean'
 const bienvenidaVista=progresoBienvenidaDisponible&&bienvenida?.completada===true
 const faltaBienvenida=!conectada&&Boolean(bienvenida)&&(secuencia||registroProgreso)&&!bienvenidaVista
 const topNav=<nav aria-label="Tu espacio del Reto" className={styles.topNav}>
  <Link href={exclusivo?'/perfil':'/inicio'} className={styles.back}>← {exclusivo?'Mi perfil':'Mi inicio'}</Link>
  <span className={styles.edition}>The Revolution Argentina <span aria-hidden="true">✳</span> Diciembre</span>
 </nav>
 // Render only the current step before verification. A published welcome with
 // unavailable progress remains pending; an unpublished welcome does not
 // invent completion and must not stop an otherwise eligible enrollment.
 if(!conectada){
  const welcomeStep=Boolean(video)&&!bienvenidaVista
  return <main data-platform-role="member" className={styles.dashboard}>
   <div className={styles.onboardingShell}>
    {topNav}
    {welcomeStep?<section id="bienvenida-reto" aria-labelledby="bienvenida-titulo" className={styles.onboardingWelcome}>
     <header className={styles.onboardingHeading}><span className={styles.onboardingStep}>01 · Bienvenida</span><h1 id="bienvenida-titulo">¡Bienvenida al <em>Reto Diciembre!</em></h1><p>Mirá este video de Flor para comenzar.</p></header>
     <div className={styles.onboardingPlayer} aria-label="Video de bienvenida">{video}</div>
     {faltaBienvenida?<div className={styles.onboardingFoot}>
      {progresoBienvenidaDisponible?<p role="status">Cuando termine el video, pasarás automáticamente al siguiente paso.</p>:<p role="alert">No pudimos comprobar tu avance en la bienvenida. <Link href="/reto-diciembre">Volver a intentar</Link></p>}
     </div>:<div className={styles.onboardingFoot}><Link href={vincular} className={styles.darkButton}>Continuar a la afiliación <IconoReto tipo="flecha"/></Link></div>}
    </section>:error?<section id="bienvenida-reto" aria-labelledby="bienvenida-titulo" className={styles.onboardingWelcome}>
     <header className={styles.onboardingHeading}><span className={styles.onboardingStep}>01 · Bienvenida</span><h1 id="bienvenida-titulo">¡Bienvenida al <em>Reto Diciembre!</em></h1><p role="alert">No pudimos comprobar tu video de bienvenida. Volvé a intentar.</p></header>
     <div className={styles.onboardingFoot}><Link href="/reto-diciembre" className={styles.darkButton}>Volver a intentar <IconoReto tipo="flecha"/></Link></div>
    </section>:<section id="afiliacion-paso" aria-labelledby="afiliacion-reto" className={styles.onboardingAffiliate}>
     <header className={styles.onboardingHeading}><span className={styles.onboardingStep}>02 · Tu afiliación</span><h1 id="afiliacion-reto">{mensaje}</h1><p>{onboarding.estado==='error'?(onboarding.error??'Volvé a intentarlo para conocer el estado de tu cuenta.'):onboarding.estado==='pendiente'?'Completá la vinculación con Whop para continuar.':onboarding.estado==='verificando'?'Consultá el estado de tu vinculación.':'Conectá tu cuenta personal de Whop para afiliarte a MujerBlack.'}</p></header>
     {!bienvenida?<p className={styles.onboardingNotice} role="status">El video de bienvenida todavía no está disponible. Ya podés continuar con tu afiliación.</p>:bienvenidaVista?<p className={styles.onboardingNotice} role="status"><IconoReto tipo="check"/> Bienvenida completada</p>:null}
     <div className={styles.onboardingFoot}><Link href={vincular} className={styles.darkButton}>{onboarding.estado==='verificando'?'Ver mi vinculación':onboarding.estado==='pendiente'||onboarding.estado==='error'?'Comprobar vinculación':'Vincular mi cuenta'} <IconoReto tipo="flecha"/></Link></div>
    </section>}
   </div>
  </main>
 }
 const progresoClasesDisponible=registroProgreso&&clasesDelReto.every(c=>typeof c.completada==='boolean')
 const aulaBloqueadaProgreso=conectada&&secuencia&&!progresoClasesDisponible&&clasesDelReto.length>0
 const idsCompletadas=new Set(conectada&&progresoClasesDisponible?clasesDelReto.filter(c=>c.completada===true).map(c=>c.id):[])
 const completadas=idsCompletadas.size
 const desbloqueadas=clasesDesbloqueadasReto(clasesDelReto,idsCompletadas,conectada&&(!secuencia||progresoClasesDisponible),secuencia)
 const pasoActual=faltaBienvenida?0:!conectada?1:clasesDelReto.length>completadas||error?2:3
 const ruta=[
  {numero:'01',titulo:'Bienvenida',detalle:bienvenidaVista?'Completada':bienvenida?'Mirá el video':'Próximamente',href:'#bienvenida-reto',completado:bienvenidaVista},
  {numero:'02',titulo:'Tu afiliación',detalle:conectada?'Conectada':faltaBienvenida?'Siguiente paso':'Vinculá tu cuenta',href:'#afiliacion-paso',completado:conectada},
  {numero:'03',titulo:'Tus clases',detalle:conectada?(clasesDelReto.length?progresoClasesDisponible?`${completadas} de ${clasesDelReto.length} completadas`:secuencia?'Avance por comprobar':'Disponibles':'Próximamente'):'Por desbloquear',href:'#clases-reto',completado:conectada&&progresoClasesDisponible&&clasesDelReto.length>0&&completadas===clasesDelReto.length},
  {numero:'04',titulo:'Mi negocio',detalle:conectada?(catalogoPublico?'Listo para vender':'Tu espacio está activo'):'Por desbloquear',href:'#mi-negocio-reto',completado:conectada},
 ]

 return <main data-platform-role="member" className={styles.dashboard}>
  <div className={styles.container}>
   {topNav}

   <header className={styles.hero}>
    {portada&&<div className={styles.cover}><Image src={portada} width={1600} height={750} priority sizes="(max-width: 1100px) 100vw, 1120px" alt="The Revolution Argentina · Reto Diciembre"/></div>}
    <div className={styles.heroBottom}><div><p className={styles.eyebrow}>Tu próximo capítulo</p><h1 className={styles.heroTitle}>¡Bienvenida al<br/><em>Reto Diciembre!</em></h1></div><a href={ruta[pasoActual].href} className={styles.heroCta}>{pasoActual===0?'Empezar con Flor':pasoActual===1?'Continuar mi recorrido':pasoActual===2?'Continuar mis clases':'Ir a mi negocio'} <IconoReto tipo="flecha"/></a></div>
   </header>

   <nav aria-label="Tu recorrido del Reto" className={styles.journey}>
    <div className={styles.journeyHeading}><div><p className={styles.eyebrow}>Tu ruta de diciembre</p><h2>Un paso a la vez.</h2></div><span>Estás en el paso {pasoActual+1} de 4</span></div>
    <ol className={styles.journeySteps}>{ruta.map((paso,index)=><li key={paso.numero}><a href={paso.href} aria-current={pasoActual===index?'step':undefined} className={`${styles.journeyStep} ${pasoActual===index?styles.journeyCurrent:''} ${paso.completado?styles.journeyDone:''}`}><span className={styles.journeyNumber}>{paso.completado?<IconoReto tipo="check"/>:paso.numero}</span><span><strong>{paso.titulo}</strong><small>{paso.detalle}</small></span>{pasoActual===index&&<IconoReto tipo="flecha" className={styles.journeyArrow}/>}</a></li>)}</ol>
   </nav>

   <section id="bienvenida-reto" aria-labelledby="bienvenida-titulo" className={styles.welcome}>
    <div className={styles.welcomeCopy}><p className={styles.step}>01 <span>Tu primer paso</span></p><h2 id="bienvenida-titulo">Primero, <em>conocé a Flor.</em></h2><p>Mirá el video de Flor para empezar.</p><figure className={styles.florPortrait}><Image src={flor} width={1000} height={1333} sizes="(max-width: 640px) 96px, 160px" alt="Flor trabajando con su computadora"/><figcaption>Flor Schauman<span>Socias Digitales</span></figcaption></figure></div>
    <div className={styles.welcomeVideo}>{video?<><p className={styles.videoEyebrow}><IconoReto tipo="play"/> Tu bienvenida con Flor</p><div className={styles.player}>{video}</div></>:<div className={styles.videoUnavailable}><IconoReto tipo="play"/><p>Tu bienvenida con Flor</p><span>El video todavía no está disponible.</span></div>}</div>
     {faltaBienvenida&&secuencia&&!progresoBienvenidaDisponible&&<p role="alert" className={styles.welcomeRetry}>No pudimos comprobar tu avance en la bienvenida. <Link href="/reto-diciembre">Volver a intentar</Link></p>}
   </section>

   <section id="afiliacion-paso" aria-labelledby="afiliacion-reto" className={`${styles.affiliation} ${conectada?styles.affiliationReady:''}`}>
    <div className={styles.affiliationIntro}><span className={styles.stepCircle}>{conectada?<IconoReto tipo="check"/>:'02'}</span><div><h2 id="afiliacion-reto">{mensaje}</h2><p>{conectada?(aulaBloqueadaProgreso?'Tu afiliación está conectada. Tu espacio de negocio sigue disponible.':'Ya podés entrar a tus clases y compartir tu catálogo.'):onboarding.estado==='error'?(onboarding.error??'Volvé a intentarlo para conocer el estado de tu cuenta.'):onboarding.estado==='pendiente'?'Conectá tu cuenta Whop y comprobá tu afiliación para continuar.':'Conectá tu cuenta Whop para vincular tu afiliación a MujerBlack.'}</p></div></div>
    {faltaBienvenida?<a href="#bienvenida-reto" className={styles.lightButton}>Mirá la bienvenida primero <IconoReto tipo="play"/></a>:conectada?<a href={catalogo} {...catalogoDestino} className={styles.darkButton}>{catalogoPublico?'Abrir mi catálogo':'Gestionar mi catálogo'} <IconoReto tipo="flecha"/></a>:<Link href={vincular} className={styles.lightButton}>{onboarding.estado==='verificando'?'Ver mi vinculación':onboarding.estado==='pendiente'||onboarding.estado==='error'?'Comprobar vinculación':'Vincular mi cuenta'}<IconoReto tipo="flecha"/></Link>}
   </section>

   <section id="clases-reto" aria-labelledby="clases-titulo" className={styles.classes}>
    <div className={styles.sectionHeading}><div><h2 id="clases-titulo">Tus clases del Reto.</h2></div><span className={styles.smallStatus}>{conectada?(aulaBloqueadaProgreso?'Avance por comprobar':clasesDelReto.length&&progresoClasesDisponible?`${completadas} de ${clasesDelReto.length} completadas`:'Tu aula está activa'):'Se habilitan con tu afiliación'}</span></div>
    {!conectada?null:aulaBloqueadaProgreso&&!error?<p role="alert" className={styles.notice}>No pudimos comprobar tu avance. Volvé a intentar para continuar con tus clases. <Link href="/reto-diciembre">Volver a intentar</Link></p>:secuencia&&progresoClasesDisponible&&clasesDelReto.length>0?<><p className={styles.mutedIntro}>Completá cada clase para desbloquear la siguiente.</p><progress className={styles.lessonProgress} aria-label="Progreso de tus clases" max={clasesDelReto.length} value={completadas}/></>:null}
    {error?<p role="alert" className={styles.notice}>No pudimos cargar las clases. <Link href="/reto-diciembre">Volver a intentar</Link></p>:!clasesDelReto.length?<p role="status" className={styles.notice}>Todavía no hay clases publicadas para esta edición.</p>:<div className={styles.lessonGrid}>{clasesDelReto.map((clase,index)=>{const disponible=desbloqueadas.has(clase.id),completada=idsCompletadas.has(clase.id);return <article key={clase.id} className={`${styles.lesson} ${!disponible?styles.lessonInactive:completada?styles.lessonComplete:styles.lessonCurrent}`}>
     <div className={styles.lessonTop}><span className={styles.lessonNumber}>{String(index+1).padStart(2,'0')}</span><IconoReto tipo={completada?'check':disponible?'play':'candado'}/></div><p className={styles.lessonLabel}>Reto Diciembre · Clase {index+1}{conectada&&progresoClasesDisponible&&<span> · {completada?'Completada':disponible?'Disponible':'Por desbloquear'}</span>}</p><h3>{clase.titulo}</h3>{clase.descripcion&&<p className={styles.lessonDescription}>{clase.descripcion}</p>}<div className={styles.lessonAction}>{disponible?<RetoVideo id={clase.id} registro={progresoClasesDisponible} completada={completada}/>:<span aria-disabled="true">{conectada?(aulaBloqueadaProgreso?'Avance por comprobar':'Completá la clase anterior para seguir'):'Disponible al vincular tu cuenta'}</span>}</div>
    </article>})}</div>}
   </section>

   <section id="mi-negocio-reto" aria-labelledby="negocio-titulo" className={styles.business}>
    <div className={styles.sectionHeading}><div><h2 id="negocio-titulo">Mi negocio.</h2></div>{conectada?<a href={catalogo} {...catalogoDestino} className={styles.textLink}>Mi catálogo <IconoReto tipo="flecha"/></a>:<span className={styles.smallStatus}>Después de vincular tu cuenta</span>}</div>
    {conectada&&<div className={styles.businessTools}><a href={catalogo} {...catalogoDestino} className={styles.toolCard}><IconoReto tipo="bolso"/><span><strong>Tu catálogo personal</strong><small>{catalogoPublico?'Compartí tu enlace con tus clientas':'Gestioná tu catálogo'}</small></span><IconoReto tipo="flecha"/></a><a href="https://www.andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className={styles.toolCard}><IconoReto tipo="envio"/><span><strong>Cotizar envío</strong><small>Calculá el costo en Andreani</small></span><IconoReto tipo="flecha"/></a><a href="#para-redes-reto" className={styles.toolCard}><IconoReto tipo="grafico"/><span><strong>Para redes</strong><small>Creá tu historia y etiquetá a Flor</small></span><IconoReto tipo="flecha"/></a></div>}
    <div className={`${styles.businessOverview} ${!conectada?styles.businessInactive:''}`}>
     <div className={styles.salesTotal}><span className={styles.metricLabel}>Mi facturación</span><p>{moneda(conectada?negocio?.facturacionUSD:null)} <small>USD</small></p><IconoReto tipo="grafico"/></div>
     <div className={styles.commissionTotal}><span className={styles.metricLabel}>Mi comisión</span><p>{moneda(conectada?negocio?.comisionUSD:null)} <small>USD</small></p></div>
     <div className={styles.pointsTotal}><span className={styles.metricLabel}>Mis puntos</span><p>{puntosTexto(puntos)} <small>pts</small></p><span>1 USD facturado = 1 punto</span></div>
    </div>
    {conectada&&numero(negocio?.facturacionUSD)===null&&<p className={styles.dataNote}>Tus importes aparecerán cuando haya ventas verificadas disponibles.</p>}
    <div className={styles.goalsHeading}><IconoReto tipo="meta"/><h3>Vamos por tu próxima meta.</h3><span>USD 1 = ARS 1.700</span></div>
    <div className={styles.goals}>{[{puntos:300,premio:'Kit de cocina',pesos:'510.000'},{puntos:1000,premio:'Zapatillas GirlBlack',pesos:'1.700.000'},{puntos:1500,premio:'$50.000 ARS',pesos:'2.550.000'}].map((meta,index)=>{const alcanzada=puntos!==null&&puntos>=meta.puntos;return <article key={meta.puntos} className={`${styles.goal} ${alcanzada?styles.goalReached:''}`}>
     <div className={styles.goalTop}><span>Meta {String(index+1).padStart(2,'0')}</span><IconoReto tipo={alcanzada?'check':'estrella'}/></div><p className={styles.goalNumber}>{puntosTexto(meta.puntos)} <span>puntos</span></p><h4>{meta.premio}</h4><p className={styles.goalEquivalent}>ARS {meta.pesos} de facturación</p>{puntos===null?<div aria-label="Avance todavía no disponible" className={styles.progressUnavailable}/>:<progress aria-label={'Avance hacia '+meta.puntos+' puntos'} max={meta.puntos} value={Math.min(puntos,meta.puntos)}/>}<p className={styles.goalProgress}>{alcanzada?'¡Meta alcanzada!':puntos===null?'Tu avance se actualizará con tus ventas.':puntosTexto(puntos)+' de '+puntosTexto(meta.puntos)+' puntos'}</p>
    </article>})}</div>
    {conectada&&(ranking??<div className={styles.rankingPending}><IconoReto tipo="meta"/><div><h3>Tu lugar en el ranking.</h3><p>La clasificación aparecerá cuando esté disponible. Tus puntos se calculan sobre la facturación verificada.</p></div></div>)}
    {conectada&&<RetoRedes/>}
   </section>

   {calendario&&<div className={styles.calendar}>{calendario}</div>}

   <section id="comunidad-reto" aria-labelledby="comunidad-titulo" className={styles.community}>
    <div className={styles.communityHeading}><div><p className={styles.eyebrow}>Acá se crece acompañada</p><h2 id="comunidad-titulo">Hay algo mejor que hacerlo.<br/><em>Hacerlo juntas.</em></h2><p className={styles.communityLead}>Detrás de cada venta hay una mujer construyendo algo propio. Conocé un poquito más del mundo de Flor y de las Socias.</p></div><IconoReto tipo="personas"/></div>
    {fotos.length>0&&<div className={styles.communityPhotos}>{fotos.map((foto,index)=><figure key={foto.src} className={index===0||index===4?styles.communityPhotoFeature:undefined}><Image src={foto.src} alt={foto.alt} width={1000} height={1500} loading="lazy" sizes="(max-width: 640px) 45vw, 30vw"/></figure>)}</div>}
    <div className={styles.communityBottom}><p>Compartí tus avances, conocé a otras socias y encontrá nuevas ideas para tu negocio.</p>{comunidad?.habilitada?<Link href="/comunidad" className={styles.darkButton}>Entrar a la comunidad <IconoReto tipo="flecha"/></Link>:<span className={styles.communityStatus}>Tu acceso a Comunidad todavía no está habilitado.</span>}</div>
   </section>

   {mostrarUpgrade&&<section aria-labelledby="socias-siguiente" className={styles.upgrade}>
    <div className={styles.upgradePhoto}><Image src="/reto-diciembre/flor-proximo-paso.webp" alt="Flor disfrutando de un viaje" width={1000} height={1250} sizes="(max-width: 640px) 100vw, 40vw"/></div>
    <div className={styles.upgradeCopy}><p className={styles.eyebrow}>Socias Digitales Academy</p><h2 id="socias-siguiente">Tu siguiente paso<br/>también puede ser <em>en grande.</em></h2><p>El Reto es el comienzo. En Socias Digitales seguís construyendo tu negocio con Flor, una comunidad de mujeres y seis meses de acompañamiento. Tené a mano formación, herramientas y un plan para pasar de la idea a la acción.</p><ul><li>Formación y práctica</li><li>Comunidad de socias</li><li>6 meses de acompañamiento</li></ul><a href={enlaceSeguro(brochureUrl,'/socias')} className={styles.pinkButton}>{brochureUrl?'Quiero conocer el programa':'Conocer Socias Digitales'}<IconoReto tipo="flecha"/></a></div>
   </section>}
  </div>
 </main>
}
