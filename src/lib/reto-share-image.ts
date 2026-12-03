import {STORY_HEIGHT,STORY_WIDTH,type StoryVisible} from './reto-share-story'
export type FotoHistoriaReto={source:CanvasImageSource;width:number;height:number}
export type FuentesHistoriaReto={sans:string;editorial:string;impact?:string}
/** The existing Academy wordmark is a local, same-origin brand asset, not a
 * student upload or third-party image. Its pixels become part of the PNG. */
export function cargarLogoHistoriaReto():Promise<FotoHistoriaReto>{
 return new Promise((resolve,reject)=>{
  const img=new Image();img.decoding='async'
  img.onload=()=>img.naturalWidth>0&&img.naturalHeight>0?resolve({source:img,width:img.naturalWidth,height:img.naturalHeight}):reject(Error('Logo no disponible'))
  img.onerror=()=>reject(Error('Logo no disponible'))
  img.src='/academy-horizontal-color.png'
 })
}
const c={paper:'#F4EFEA',cream:'#FFFDFA',ink:'#211C19',wine:'#701F32',green:'#294A38',pink:'#F4CAD8',rose:'#EC9BB6',line:'#E7DDD5',muted:'#746A64',sand:'#F0E4D4'}
const colors=['#701F32','#294A38','#C46A88','#B88A65']

/** Draws the public-safe (already privacy-filtered) data only. The source photo
 * is a locally decoded file, never a URL. Output is a true 9:16 story. */
export function dibujarHistoriaReto(ctx:CanvasRenderingContext2D,visible:StoryVisible,fonts:FuentesHistoriaReto,photo?:FotoHistoriaReto|null,logo?:FotoHistoriaReto|null){
 const {sans,editorial}=fonts,impact=fonts.impact||sans
 const text=(value:string,x:number,y:number,size:number,color=c.ink,weight=500,width=936,family=sans,align:CanvasTextAlign='left')=>{
  ctx.font=`${weight} ${size}px ${family}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic'
  while(ctx.measureText(value).width>width&&size>14){size-=2;ctx.font=`${weight} ${size}px ${family}`}
  ctx.fillText(value,x,y,Math.max(1,width))
 }
 const path=(x:number,y:number,w:number,h:number,r:number)=>{
  const radius=Math.max(0,Math.min(r,w/2,h/2))
  ctx.beginPath();ctx.moveTo(x+radius,y);ctx.lineTo(x+w-radius,y);ctx.quadraticCurveTo(x+w,y,x+w,y+radius);ctx.lineTo(x+w,y+h-radius);ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);ctx.lineTo(x+radius,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-radius);ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.closePath()
 }
 const rect=(x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string)=>{if(w<=0||h<=0)return;path(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}}
 const dot=(x:number,y:number,r:number,color:string)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
 const line=(x:number,y:number,x2:number,y2:number,color=c.line,width=2)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 const mark=(x:number,y:number)=>{
  ctx.save();ctx.translate(x,y);ctx.strokeStyle=c.wine;ctx.lineWidth=3.5
  for(let i=0;i<4;i++){ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(-20,0);ctx.lineTo(20,0);ctx.stroke()}
  dot(0,0,5,c.wine);ctx.restore()
 }
 ctx.save()
 try {
  ctx.fillStyle=c.paper;ctx.fillRect(0,0,STORY_WIDTH,STORY_HEIGHT)
  // A restrained editorial border, with decorated edges outside the IG safe area.
  rect(36,38,1008,1844,42,c.paper,c.line);rect(66,72,238,8,4,c.rose)
  mark(979,101)
  if(visible.vistaPrevia) {
   rect(70,134,940,58,20,c.wine)
   text('VISTA DE PRUEBA  •  NO PUBLICAR',540,173,24,c.cream,700,900,sans,'center')
  }else{text('THE REVOLUTION ARGENTINA',72,181,24,c.wine,700,720)}
  text('R E T O   D I C I E M B R E',72,231,23,c.muted,600,720)
  const hasPhoto=photo&&Number.isFinite(photo.width)&&Number.isFinite(photo.height)&&photo.width>0&&photo.height>0
  const titleWidth=hasPhoto?684:940
  text('Mi negocio',72,325,79,c.ink,500,titleWidth,editorial)
  text('en números.',72,402,79,c.wine,500,titleWidth,editorial)
  text(visible.periodo,72,451,22,c.muted,600,titleWidth)
  if(hasPhoto&&photo){
   const x=785,y=220,w=225,h=234
   rect(x-9,y-9,w+18,h+18,37,c.pink,c.rose)
   const scale=Math.max(w/photo.width,h/photo.height),sw=w/scale,sh=h/scale
   ctx.save();path(x,y,w,h,28);ctx.clip()
   ctx.drawImage(photo.source,(photo.width-sw)/2,(photo.height-sh)/2,sw,sh,x,y,w,h)
   ctx.restore()
   dot(x+w-8,y+13,12,c.cream);dot(x+w-8,y+13,6,c.wine)
  }
  // Primary fact: actual revenue or an amount-free approved-sale total.
  rect(70,491,940,250,34,c.wine)
  text(visible.principal.label,108,550,26,c.pink,700,864)
  text(visible.principal.valor,108,659,88,c.cream,700,864,impact)
  text('RESULTADOS VERIFICADOS',108,707,20,c.pink,600,864)
  const metrics=visible.secundarios.slice(0,3),gap=14,w=(940-gap*(metrics.length-1))/Math.max(1,metrics.length)
  metrics.forEach((metric,i)=>{
   const x=70+i*(w+gap),y=761,palette=[c.pink,c.cream,c.sand]
   rect(x,y,w,154,26,palette[i],i===1?c.line:undefined)
   text(metric.label,x+22,y+42,22,c.green,700,w-44)
   text(metric.valor,x+22,y+104,metrics.length===3?47:58,c.ink,700,w-44,impact)
  })
  // Platform mix with exact verified proportions, without decorative fake bars.
  text('Dónde vendí',74,984,52,c.ink,500,930,editorial)
  text(visible.chartLabel==='Facturación por día'?'Facturación por plataforma':'Ventas aprobadas por plataforma',74,1024,24,c.muted,500,930)
  if(!visible.fuentes.length){
   rect(70,1051,940,300,28,c.cream,c.line)
   text('Tus próximas ventas',540,1160,45,c.wine,500,840,editorial,'center')
   text('Todavía no hay resultados verificados.',540,1214,29,c.muted,500,840,sans,'center')
  }else{
   rect(70,1051,940,300,28,c.cream,c.line)
   visible.fuentes.slice(0,4).forEach((source,i)=>{
    const y=1094+i*65
    dot(105,y-8,6,colors[i])
    text(source.label,125,y,25,c.ink,600,480)
    text(source.valor,975,y,26,c.ink,700,350,impact,'right')
    rect(105,y+17,870,12,6,c.line)
    const bar=Math.max(0,Math.min(1,source.peso))*870
    rect(105,y+17,bar,12,6,colors[i])
   })
  }
  // Daily activity: widths equal, heights based solely on verified actuals.
  rect(70,1371,940,205,27,c.cream,c.line)
  text(visible.chartLabel,101,1418,27,c.green,700,830)
  const series=visible.serie, maxWidth=874,step=maxWidth/Math.max(1,series.length),barW=Math.max(4,step*(series.length>14?.63:.64)),bottom=1518
  line(103,bottom,977,bottom,c.line,2)
  series.forEach((v,i)=>{
   const value=Math.max(0,Math.min(1,v.peso)),h=85*value,x=103+i*step+(step-barW)/2
   if(value>0)rect(x,bottom-h,barW,h,Math.min(8,barW/2),value>=.9999?c.wine:c.rose)
   else rect(x,bottom-2,barW,2,1,c.line)
   if(i===0||i===series.length-1||series.length<=7){
    text(v.dia,103+i*step+step/2,1554,series.length<=7?20:17,c.muted,500,Math.max(30,step),sans,'center')
   }
  })
  const logoValid=logo&&Number.isFinite(logo.width)&&Number.isFinite(logo.height)&&logo.width>0&&logo.height>0
  text('Cada venta cuenta.',72,1666,57,c.wine,500,logoValid?620:936,editorial)
  if(logoValid&&logo){
   const maxW=268,maxH=94,scale=Math.min(maxW/logo.width,maxH/logo.height),w=logo.width*scale,h=logo.height*scale
   ctx.drawImage(logo.source,1010-w,1615+(maxH-h)/2,w,h)
  }else{text('SOCIAS DIGITALES  ·  ACADEMY',72,1722,25,c.green,700,936)}
  text(visible.vistaPrevia?'CUENTA DE PRUEBA · NO ES UN RESULTADO COMERCIAL':'Resultados personales del período. No son una promesa de ingresos.',72,1769,21,c.muted,500,936)
  text('Facturación y comisión no equivalen a ganancia neta.',72,1806,20,c.muted,500,936)
  line(72,1847,1010,1847,c.line,2)
  return {ancho:STORY_WIDTH,alto:STORY_HEIGHT}
 }finally{ctx.restore()}
}
