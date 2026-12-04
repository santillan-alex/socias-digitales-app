import type {ReactNode} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import RetoVideo from './RetoVideo'
import RetoClassroomTabs,{RetoTabButton} from './RetoClassroomTabs'
import RetoRedes from '@/components/reto/RetoRedesDeferred'
import RetoNegocioDashboard,{RetoCopiarCatalogo} from '@/components/reto/RetoNegocioDashboard'
import RetoMensajeDiarioRefresh from '@/components/reto/RetoMensajeDiarioRefresh'
import RetoAvatarNegocio from '@/components/reto/RetoAvatarNegocio'
import type {AgendaNegocioReto} from '@/components/reto/RetoCalendarioNegocio'
import type {ModuloReto} from '@/lib/reto-modulos'
import {clasesDesbloqueadasReto} from '@/lib/reto-class-sequence'
import {aliasCatalogoPersonal} from '@/lib/catalogo-personal'
import {grupoWhatsAppRetoValido} from '@/lib/reto-whatsapp-group-server'
import styles from './RetoClassroom.module.css'

export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean;tipo?:'bienvenida'|'clase';completada?:boolean;moduloId?:string|null;moduloAcceso?:'secuencial'|'libre'}
export type OnboardingReto={estado:'sin_conectar'|'pendiente'|'verificando'|'activa'|'error';enlaceUrl?:string;catalogoUrl?:string;error?:string}
export type NegocioReto={facturacionUSD:number|null;comisionUSD:number|null;puntos:number|null}
export type FotoComunidadReto={src:string;alt:string}
export type RetoClassroomProps={
 clases:ClaseRetoPublica[]|null;modulos?:ModuloReto[]|null;pasoInicial?:string;error:boolean;mostrarUpgrade:boolean;exclusivo?:boolean;calendario?:ReactNode;agendaNegocio?:AgendaNegocioReto;nombre?:string;avatar?:string|null;mensajeDiario?:{fecha:string;saludo:string;mensaje:string;accion:'agenda'|'tareas'|'clases'|null}
 onboarding?:OnboardingReto;bienvenida?:ClaseRetoPublica|null;videoBienvenida?:ReactNode;negocio?:NegocioReto;ranking?:ReactNode;ventas?:ReactNode;premios?:ReactNode;pedidos?:ReactNode
 comunidad?:{habilitada:boolean;fotos?:FotoComunidadReto[]};activos?:{portadaSrc?:string;florSrc?:string};brochureUrl?:string;registroProgreso?:boolean;secuencia?:boolean;ayudaHabilitada?:boolean;grupoWhatsAppUrl?:string|null
}

function IconoReto({tipo,className=''}:{tipo:'play'|'bolso'|'meta'|'flecha'|'check'|'personas'|'grafico'|'estrella'|'envio'|'candado';className?:string}){
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{tipo==='play'?<><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 8 6 4-6 4z"/></>:tipo==='bolso'?<><path d="M4 8h16l1 13H3L4 8z"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></>:tipo==='meta'?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>:tipo==='check'?<path d="m5 12 4 4L19 6"/>:tipo==='personas'?<><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/></>:tipo==='grafico'?<><path d="M4 3v17h17M8 15l4-5 4 2 5-7"/></>:tipo==='envio'?<><path d="M2 6h13v11H2zM15 9h4l3 4v4h-7"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></>:tipo==='candado'?<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>:tipo==='estrella'?<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>:<path d="M5 12h14m-6-6 6 6-6 6"/>}</svg>
}

export function saludoNegocioReto(ahora=new Date()){
 const hora=Number(new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Cordoba',hour:'2-digit',hourCycle:'h23'}).format(ahora))
 return hora>=6&&hora<12?'Buenos días':hora>=12&&hora<20?'Buenas tardes':'Buenas noches'
}
function numero(value:number|null|undefined){return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null}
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

export default function RetoClassroom({clases,modulos,pasoInicial,error,mostrarUpgrade,exclusivo=false,calendario,agendaNegocio,nombre,avatar,mensajeDiario,onboarding={estado:'sin_conectar'},bienvenida=null,videoBienvenida,negocio,ranking,ventas,premios,pedidos,comunidad,activos,brochureUrl,registroProgreso=false,secuencia=false,ayudaHabilitada=false,grupoWhatsAppUrl=null}:RetoClassroomProps){
 const grupo=grupoWhatsAppRetoValido(grupoWhatsAppUrl)
 const nombrePropio=typeof nombre==='string'&&nombre.trim()&&!/[\u0000-\u001f\u007f-\u009f]/.test(nombre)?nombre.trim().split(/\s+/)[0].slice(0,48):'Socia'
 const conectada=onboarding.estado==='activa',puntos=conectada?numero(negocio?.puntos):null
 const portada=activos?.portadaSrc,flor=activos?.florSrc??'/reto-diciembre/bienvenida-video.webp'
 const fotos=(comunidad?.fotos??fotosReales).slice(0,7)
 const fechaPortada=mensajeDiario?.fecha??new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const rutina=Number(fechaPortada.slice(-2))%2===1
 const fotoPortada=rutina?{src:'/reto-diciembre/flor-rutina.webp',alt:'Flor trabajando y preparando un mate',width:623,height:1100}:{src:'/reto-diciembre/flor-encuentro.webp',alt:'Flor dando una charla a la comunidad Socias Digitales',width:1000,height:1500}
 const segundaFoto=rutina?{src:'/reto-diciembre/flor-encuentro.webp',alt:'Flor en un encuentro de Socias Digitales',width:1000,height:1500}:{src:'/reto-diciembre/flor-rutina.webp',alt:'Flor trabajando en su computadora',width:623,height:1100}
 const vincular=enlaceSeguro(onboarding.enlaceUrl,'/afiliadas/catalogo-personal')
 const catalogoPublico=conectada&&typeof onboarding.catalogoUrl==='string'&&onboarding.catalogoUrl.startsWith('/catalogo/')&&aliasCatalogoPersonal(onboarding.catalogoUrl.slice('/catalogo/'.length))
 const catalogo=catalogoPublico?onboarding.catalogoUrl!:'/afiliadas/catalogo-personal'
 const catalogoDestino=catalogoPublico?{target:'_blank',rel:'noopener noreferrer'}:{}
 const mensaje=onboarding.estado==='activa'?'Tu afiliación está conectada.':onboarding.estado==='pendiente'?'Afiliación pendiente.':onboarding.estado==='verificando'?'Estamos comprobando tu afiliación.':onboarding.estado==='error'?'No pudimos comprobar tu afiliación.':'Activá tu espacio de ventas.'
 const video=videoBienvenida??(bienvenida?<RetoVideo id={bienvenida.id} registro={registroProgreso&&typeof bienvenida.completada==='boolean'} completada={registroProgreso&&bienvenida.completada===true} bienvenida/>:null)
 const modulosConfigurados=modulos!==undefined
 const modulosOrdenados=(modulos??[]).slice().sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id))
 const porModulo=new Map(modulosOrdenados.map(m=>[m.id,m]))
 const clasesPublicadas=(clases??[]).filter(c=>c.activo&&c.tipo!=='bienvenida'&&c.id!==bienvenida?.id).slice().sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id))
 const clasesDelReto=modulosConfigurados?clasesPublicadas.filter(c=>{const grupo=porModulo.get(c.moduloId??'');return !!grupo&&grupo.acceso===c.moduloAcceso}):clasesPublicadas
 const clasesSinModulo=modulosConfigurados&&modulos!==null&&clasesPublicadas.length!==clasesDelReto.length
 const errorModulos=modulosConfigurados&&(modulos===null||clases===null||error)
 const progresoBienvenidaDisponible=registroProgreso&&typeof bienvenida?.completada==='boolean'
 const bienvenidaVista=progresoBienvenidaDisponible&&bienvenida?.completada===true
 const topNav=<nav aria-label="Tu espacio del Reto" className={styles.topNav}>
  <div className={styles.topNavLinks}><Link href={exclusivo?'/perfil':'/inicio'} className={styles.back}>← {exclusivo?'Mi perfil':'Mi inicio'}</Link>{ayudaHabilitada?<Link href="/reto-diciembre/ayuda" prefetch={false} className={styles.helpLink}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 9h8M8 12h5"/></svg>Ayuda</Link>:null}</div>
  <span className={styles.edition}>The Revolution Argentina <span aria-hidden="true">✳</span> Diciembre</span>
 </nav>
 const progresoClasesDisponible=registroProgreso&&clasesDelReto.every(c=>typeof c.completada==='boolean')
 const aulaBloqueadaProgreso=conectada&&secuencia&&!progresoClasesDisponible&&clasesDelReto.length>0
 const idsCompletadas=new Set(conectada&&progresoClasesDisponible?clasesDelReto.filter(c=>c.completada===true).map(c=>c.id):[])
 const completadas=idsCompletadas.size
 const desbloqueadas=modulosConfigurados
  ?clasesDesbloqueadasReto(clasesDelReto,idsCompletadas,conectada&&!errorModulos,secuencia,progresoClasesDisponible)
  :clasesDesbloqueadasReto(clasesDelReto,idsCompletadas,conectada&&(!secuencia||progresoClasesDisponible),secuencia)
 const ruta=[
  {numero:'01',titulo:'Bienvenida',detalle:bienvenidaVista?'Completada':video?'Mirá el video':'Próximamente',completado:bienvenidaVista},
  {numero:'02',titulo:'Tu afiliación',detalle:conectada?'Conectada':'Vinculá tu cuenta',completado:conectada},
  {numero:'03',titulo:'Grupo de WhatsApp',detalle:grupo?'Informativo':'Próximamente',completado:false},
  {numero:'04',titulo:'Tus clases',detalle:conectada?(errorModulos||clasesSinModulo?'Por comprobar':clasesDelReto.length?progresoClasesDisponible?`${completadas} de ${clasesDelReto.length} completadas`:secuencia?'Avance por comprobar':'Disponibles':'Próximamente'):'Por desbloquear',completado:conectada&&!errorModulos&&!clasesSinModulo&&progresoClasesDisponible&&clasesDelReto.length>0&&completadas===clasesDelReto.length},
  {numero:'05',titulo:'Mi negocio',detalle:conectada?(catalogoPublico?'Listo para vender':'Tu espacio está activo'):'Por desbloquear',completado:conectada},
 ] as const

 const bienvenidaPanel=<section id="bienvenida-reto" aria-labelledby="bienvenida-titulo" className={styles.onboardingWelcome}>
  <h2 id="bienvenida-titulo" className={styles.srOnly}>01 · ¡Bienvenida al Reto Diciembre! · Inscripción confirmada</h2>
  {video?<div className={styles.onboardingPlayer} aria-label="Video de bienvenida">{video}</div>:<div className={styles.welcomeUnavailable} style={{backgroundImage:`linear-gradient(0deg,#211c19bd,#211c1945),url("${flor}")`}}>
   <div>{error?<p role="alert">No pudimos comprobar tu video de bienvenida. <Link href="/reto-diciembre">Volver a intentar</Link></p>:<p role="status">El video de bienvenida todavía no está disponible.</p>}</div>
  </div>}
  {bienvenida&&secuencia&&!progresoBienvenidaDisponible?<p role="alert" className={styles.welcomeNotice}>No pudimos comprobar tu avance en la bienvenida. <Link href="/reto-diciembre">Volver a intentar</Link></p>:null}
  <div className={styles.welcomeGreeting} aria-hidden="true"><span className={styles.welcomeGreetingStar}>✳</span><p>¡Bienvenidas!</p><span className={styles.welcomeGreetingLabel}>Reto Diciembre · 2026</span></div>
 </section>
 const afiliacionPanel=<section id="afiliacion-paso" aria-labelledby="afiliacion-reto" className={`${styles.affiliation} ${conectada?styles.affiliationReady:''}`}>
    <div className={styles.affiliationIntro}><span className={styles.stepCircle}>{conectada?<IconoReto tipo="check"/>:'02'}</span><div><h2 id="afiliacion-reto">{mensaje}</h2><p>{conectada?'Tu cuenta de Whop está vinculada a MujerBlack.':onboarding.estado==='error'?(onboarding.error??'Volvé a intentarlo para conocer el estado de tu cuenta.'):onboarding.estado==='pendiente'?'Completá la vinculación de tu cuenta personal de Whop.':onboarding.estado==='verificando'?'Consultá el estado de tu vinculación.':'Conectá tu cuenta personal de Whop para afiliarte a MujerBlack.'}</p></div></div>
    <Link href={vincular} className={conectada?styles.darkButton:styles.lightButton}>{conectada?'Gestionar vinculación':onboarding.estado==='verificando'?'Ver mi vinculación':onboarding.estado==='pendiente'||onboarding.estado==='error'?'Comprobar vinculación':'Vincular mi cuenta'}<IconoReto tipo="flecha"/></Link>
   </section>
 const grupoPanel=<section id="grupo-whatsapp-reto" aria-labelledby="grupo-whatsapp-titulo" className={styles.whatsappGroup}>
  <div className={styles.whatsappGroupIntro}><span className={styles.whatsappGroupIcon}><IconoReto tipo="personas"/></span><div><h2 id="grupo-whatsapp-titulo">Unite al grupo informativo</h2><p>Fotos, novedades y avisos del Reto Diciembre.</p></div></div>
  {grupo?<a href={grupo} target="_blank" rel="noopener noreferrer" className={styles.darkButton}>Unirme al grupo de WhatsApp <IconoReto tipo="flecha"/></a>:<span className={styles.groupPending} role="status">Próximamente</span>}
 </section>
 const bloqueado=(paso:'clases'|'negocio')=><section id={paso==='clases'?'clases-reto':'mi-negocio-reto'} aria-labelledby={paso==='clases'?'clases-titulo':'negocio-titulo'} className={styles.lockedModule}>
  <span className={styles.lockedIcon}><IconoReto tipo={paso==='clases'?'play':'bolso'}/></span><h2 id={paso==='clases'?'clases-titulo':'negocio-titulo'}>{paso==='clases'?'Tus clases del Reto.':'Mi negocio.'}</h2>
  <p>{paso==='clases'?'Conectá tu afiliación para habilitar las clases de esta edición.':'Conectá tu afiliación para acceder a tu catálogo, tus ventas y tus puntos.'}</p>
  <RetoTabButton paso={1} className={styles.darkButton}>Ir a mi afiliación <IconoReto tipo="flecha"/></RetoTabButton>
 </section>
 const modulosConClases=modulosOrdenados.map(modulo=>({modulo,clases:clasesDelReto.filter(c=>c.moduloId===modulo.id)}))
 const moduloInicial=modulosConClases.find(m=>m.clases.some(c=>desbloqueadas.has(c.id)&&!idsCompletadas.has(c.id)))??modulosConClases.find(m=>m.clases.length>0)
 const clasesPorModulo=<section id="clases-reto" aria-labelledby="clases-titulo" className={`${styles.classes} ${styles.moduloAula}`}>
    <div className={styles.moduloAulaHeading}><div><p className={styles.eyebrow}>Formación · Reto Diciembre</p><h2 id="clases-titulo">Tus clases del Reto.</h2><p>Elegí el módulo que querés ver y avanzá a tu ritmo.</p></div><div className={styles.moduloAulaBadge} aria-hidden="true"><IconoReto tipo="play"/></div></div>
    {errorModulos?<p role="alert" className={styles.notice}>No pudimos cargar los módulos. <Link href="/reto-diciembre">Volver a intentar</Link></p>:<>{clasesSinModulo&&<p role="alert" className={styles.notice}>No pudimos organizar algunas clases en sus módulos. <Link href="/reto-diciembre">Volver a intentar</Link></p>}
     {!modulosConClases.length?<p role="status" className={styles.notice}>Todavía no hay módulos publicados para esta edición.</p>:<div className={styles.moduloLista}>{modulosConClases.map(({modulo,clases:lecciones},index)=>{
      const total=lecciones.length,paso=lecciones.filter(c=>idsCompletadas.has(c.id)).length,libre=modulo.acceso==='libre',pendienteProgreso=!libre&&secuencia&&!progresoClasesDisponible&&total>0
      return <details key={modulo.id} data-reto-modulo={modulo.id} className={`${styles.moduloCard} ${libre?styles.moduloLibre:styles.moduloSecuencial}`} open={moduloInicial?.modulo.id===modulo.id}>
       <summary className={styles.moduloSummary}>
        <span className={styles.moduloIcon} aria-hidden="true">{libre?<IconoReto tipo="bolso"/>:<IconoReto tipo="play"/>}</span>
        <span className={styles.moduloResumen}><span className={styles.moduloKicker}>Módulo {String(index+1).padStart(2,'0')} <span>{libre?'Acceso libre':secuencia?'Paso a paso':'Formación'}</span></span><strong className={styles.moduloTitulo}>{modulo.titulo}</strong>{modulo.descripcion&&<span className={styles.moduloDescripcion}>{modulo.descripcion}</span>}
         <span className={styles.moduloConteo}>{total?total+' '+(total===1?'clase':'clases'):'Próximamente · Todavía no hay clases publicadas'}{total>0&&progresoClasesDisponible&&<span> · {paso} de {total} completadas</span>}{total>0&&!progresoClasesDisponible&&secuencia&&!libre&&<span> · Avance por comprobar</span>}</span>
         {total>0&&progresoClasesDisponible&&<progress aria-label={'Progreso de '+modulo.titulo} className={styles.moduloProgreso} max={total} value={paso}/>}
        </span><span className={styles.moduloFlecha} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5"/></svg></span>
       </summary>
       <div className={styles.moduloContenido}>
       {total===0?<p role="status" className={styles.moduloVacio}>Las clases de este módulo van a aparecer acá cuando estén disponibles.</p>:<>{pendienteProgreso?<p role="alert" className={styles.moduloAviso}>No pudimos comprobar tu avance en este módulo. <Link href="/reto-diciembre">Volver a intentar</Link></p>:!libre&&secuencia?<p className={styles.moduloIntro}>Completá cada clase para desbloquear la siguiente.</p>:null}
        <div className={styles.moduloLecciones}>{lecciones.map((clase,numeroClase)=>{const disponible=desbloqueadas.has(clase.id),completada=idsCompletadas.has(clase.id);return <article key={clase.id} className={`${styles.moduloLeccion} ${!disponible?styles.moduloLeccionInactiva:completada?styles.moduloLeccionCompleta:styles.moduloLeccionDisponible}`}>
         <div className={styles.moduloLeccionCabecera}><span className={styles.moduloLeccionNumero}>{String(numeroClase+1).padStart(2,'0')}</span><div><p className={styles.moduloLeccionEstado}>{completada?'Completada':disponible?'Disponible':pendienteProgreso?'Avance por comprobar':'Por desbloquear'}</p><h3>{clase.titulo}</h3>{clase.descripcion&&<p className={styles.moduloLeccionDescripcion}>{clase.descripcion}</p>}</div><span className={styles.moduloLeccionIcono} aria-hidden="true"><IconoReto tipo={completada?'check':disponible?'play':'candado'}/></span></div>
         <div className={styles.moduloLeccionAccion}>{disponible?<RetoVideo id={clase.id} registro={progresoClasesDisponible} completada={completada}/>:<span>{pendienteProgreso?'Volvé a comprobar tu avance.':'Completá la clase anterior para seguir.'}</span>}</div>
        </article>})}</div></>}
       </div>
      </details>
     })}</div>}</>}
   </section>
 const clasesPanel=!conectada?bloqueado('clases'):modulosConfigurados?clasesPorModulo:<section id="clases-reto" aria-labelledby="clases-titulo" className={styles.classes}>
    <div className={styles.sectionHeading}><div><h2 id="clases-titulo">Tus clases del Reto.</h2></div><span className={styles.smallStatus}>{aulaBloqueadaProgreso?'Avance por comprobar':clasesDelReto.length&&progresoClasesDisponible?`${completadas} de ${clasesDelReto.length} completadas`:'Tu aula está activa'}</span></div>
    {aulaBloqueadaProgreso&&!error?<p role="alert" className={styles.notice}>No pudimos comprobar tu avance. Volvé a intentar para continuar con tus clases. <Link href="/reto-diciembre">Volver a intentar</Link></p>:secuencia&&progresoClasesDisponible&&clasesDelReto.length>0?<><p className={styles.mutedIntro}>Completá cada clase para desbloquear la siguiente.</p><progress className={styles.lessonProgress} aria-label="Progreso de tus clases" max={clasesDelReto.length} value={completadas}/></>:null}
    {error?<p role="alert" className={styles.notice}>No pudimos cargar las clases. <Link href="/reto-diciembre">Volver a intentar</Link></p>:!clasesDelReto.length?<p role="status" className={styles.notice}>Todavía no hay clases publicadas para esta edición.</p>:<div className={styles.lessonGrid}>{clasesDelReto.map((clase,index)=>{const disponible=desbloqueadas.has(clase.id),completada=idsCompletadas.has(clase.id);return <article key={clase.id} className={`${styles.lesson} ${!disponible?styles.lessonInactive:completada?styles.lessonComplete:styles.lessonCurrent}`}>
     <div className={styles.lessonTop}><span className={styles.lessonNumber}>{String(index+1).padStart(2,'0')}</span><IconoReto tipo={completada?'check':disponible?'play':'candado'}/></div><p className={styles.lessonLabel}>Reto Diciembre · Clase {index+1}{progresoClasesDisponible&&<span> · {completada?'Completada':disponible?'Disponible':'Por desbloquear'}</span>}</p><h3>{clase.titulo}</h3>{clase.descripcion&&<p className={styles.lessonDescription}>{clase.descripcion}</p>}<div className={styles.lessonAction}>{disponible?<RetoVideo id={clase.id} registro={progresoClasesDisponible} completada={completada}/>:<span aria-disabled="true">{aulaBloqueadaProgreso?'Avance por comprobar':'Completá la clase anterior para seguir'}</span>}</div>
    </article>})}</div>}
   </section>
 const negocioPanel=!conectada?bloqueado('negocio'):<div className={styles.negocioPanel}>
   <section id="mi-negocio-reto" aria-labelledby="negocio-titulo" className={styles.business}>
    <header className={styles.businessGreeting}>{mensajeDiario&&<RetoMensajeDiarioRefresh fecha={mensajeDiario.fecha} saludo={mensajeDiario.saludo}/>}<div className={styles.businessWelcomeCopy}><div className={styles.businessIdentity}><RetoAvatarNegocio avatar={avatar} nombre={nombrePropio} className={styles.businessPersonalAvatar}/><p className={styles.eyebrow}>Mi negocio · Reto Diciembre</p></div><h2 id="negocio-titulo">{mensajeDiario?.saludo??saludoNegocioReto()+', '+nombrePropio+'.'}</h2>{mensajeDiario?.mensaje&&<p>{mensajeDiario.mensaje}</p>}{mensajeDiario?.accion==='agenda'?<a href="#reto-agenda-personal" className={styles.focusAction}>Ver mi agenda <IconoReto tipo="flecha"/></a>:mensajeDiario?.accion==='tareas'?<a href="#reto-tareas-personales" className={styles.focusAction}>Organizar mis tareas <IconoReto tipo="flecha"/></a>:mensajeDiario?.accion==='clases'?<RetoTabButton paso={3} className={styles.focusAction}>Ir a mis clases <IconoReto tipo="flecha"/></RetoTabButton>:null}</div><div className={styles.businessVisual}><div className={`${styles.businessPhotoMain} ${rutina?styles.businessPhotoLifestyle:styles.businessPhotoEncounter}`}><Image src={fotoPortada.src} alt={fotoPortada.alt} width={fotoPortada.width} height={fotoPortada.height} sizes="(max-width: 680px) 115px, 210px" className={styles.businessPortraitImage}/></div><div className={`${styles.businessPhotoSecondary} ${rutina?styles.businessPhotoEncounter:styles.businessPhotoLifestyle}`}><Image src={segundaFoto.src} alt={segundaFoto.alt} width={segundaFoto.width} height={segundaFoto.height} loading="lazy" sizes="100px" className={styles.businessPortraitImage}/></div><span className={styles.businessEdition}>Diciembre 2026</span></div></header>
    <RetoNegocioDashboard agenda={agendaNegocio} calendario={calendario} negocio={negocio} herramientas={<div className={styles.businessTools}><div className={styles.catalogTool}><a href={catalogo} {...catalogoDestino} className={styles.toolCard}><IconoReto tipo="bolso"/><span><strong>Tu catálogo personal</strong><small>{catalogoPublico?'Abrir y compartir con tus clientas':'Gestioná tu catálogo'}</small></span><IconoReto tipo="flecha"/></a>{catalogoPublico&&<RetoCopiarCatalogo ruta={catalogo}/>}</div><a href="https://www.andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className={styles.toolCard}><IconoReto tipo="envio"/><span><strong>Cotizar envío</strong><small>Calculá el costo en Andreani</small></span><IconoReto tipo="flecha"/></a><a href="#para-redes-reto" className={styles.toolCard}><IconoReto tipo="grafico"/><span><strong>Para redes</strong><small>Creá tu historia y etiquetá a Flor</small></span><IconoReto tipo="flecha"/></a></div>}/>
    <div className={styles.goalsHeading}><IconoReto tipo="meta"/><div><h3>Premios del Reto</h3></div><span>USD 1 = ARS 1.700</span></div>
    <div className={styles.goals}>{[{puntos:300,premio:'Kit de cocina',pesos:'510.000'},{puntos:1000,premio:'Zapatillas GirlBlack',pesos:'1.700.000'},{puntos:1500,premio:'$50.000 ARS',pesos:'2.550.000'}].map((meta,index)=>{const alcanzada=puntos!==null&&puntos>=meta.puntos,proxima=puntos!==null&&!alcanzada&&meta.puntos===(puntos<300?300:puntos<1000?1000:1500);return <article key={meta.puntos} className={`${styles.goal} ${alcanzada?styles.goalReached:''} ${proxima?styles.goalUpcoming:''}`}>
     <div className={styles.goalTop}><span>{proxima?'Próximo premio':`Meta ${String(index+1).padStart(2,'0')}`}</span><span className={styles.rewardIcon}>{alcanzada?<IconoReto tipo="check"/>:index===0?<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C4 7 5 1 9 2c2 .5 3 5 3 5zm0 0c8 0 7-6 3-5-2 .5-3 5-3 5z"/></svg>:index===1?<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 15c4-1 5-5 6-9l5 3 2 4 5 2v4H3zM3 17h18M10 10l4 2m-5 1 5 2"/></svg>:<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2.5" y="5.5" width="19" height="13" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5 9h2m10 6h2"/></svg>}</span></div><p className={styles.goalNumber}>{puntosTexto(meta.puntos)} <span>puntos</span></p><h4>{meta.premio}</h4><p className={styles.goalEquivalent}>ARS {meta.pesos} de facturación</p>{puntos===null?<div aria-label="Avance todavía no disponible" className={styles.progressUnavailable}/>:<progress aria-label={'Avance hacia '+meta.puntos+' puntos'} max={meta.puntos} value={Math.min(puntos,meta.puntos)}/>}<p className={styles.goalProgress}>{alcanzada?'¡Meta alcanzada!':puntos===null?'Tu avance se actualizará con tus ventas.':'Te faltan '+puntosTexto(Math.max(0,meta.puntos-puntos))+' pts'}</p>
    </article>})}</div>
    {pedidos}
    {ventas}
   </section>
    <div id="ranking-reto" className={styles.persistentRanking}>
     {premios}
     {ranking??<div className={styles.rankingPending}><IconoReto tipo="meta"/><div><h3>Tu lugar en el ranking.</h3><p>La clasificación aparecerá cuando esté disponible. Tus puntos se calculan sobre la facturación verificada.</p></div></div>}
    </div>
    <RetoRedes/>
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

 return <main data-platform-role="member" className={styles.dashboard}>
  <div className={styles.container}>
   {topNav}
   <h1 className={styles.srOnly}>Reto Diciembre</h1>
   {portada&&<header className={styles.hero}><div className={styles.cover}><Image src={portada} width={1600} height={750} priority sizes="(max-width: 1100px) 100vw, 1120px" alt="The Revolution Argentina · Reto Diciembre"/></div></header>}
   <RetoClassroomTabs ruta={ruta} pasoInicial={pasoInicial} paneles={[bienvenidaPanel,afiliacionPanel,grupoPanel,clasesPanel,negocioPanel]}/>
  </div>
 </main>
}
