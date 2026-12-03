const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const source=read('src/components/reto-catalogo/WhopMirrorCards.tsx'),mod={exports:{}},states=[]
let cursor=0
const react={useState(initial){const index=cursor++;if(!(index in states))states[index]=initial;return[states[index],value=>{states[index]=value}]}}
const catalog={fotoCatalogoPublica:url=>url,formatearARS:x=>x,WHOP_MIRROR_CATEGORY_LABELS:{carteras:'Carteras'},enlaceProductoWhop:()=>false}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(name=>name==='@/lib/whop-public-catalog'?catalog:name==='react'?react:require(name),mod,mod.exports)
const {ENCUADRES_NATIVOS_REVISADOS:frames,ENCUADRES_LOCALES_REVISADOS:localFrames,encuadreNativoRevisado:reviewed,encuadreFotoRevisada:reviewedPhoto}=mod.exports

test('native framing is limited to exact reviewed product, gallery URL and natural dimensions',()=>{
 assert.deepEqual(frames.map(f=>f.productId),['prod_8qsEmbnpg1hMc','prod_VDV4dABSPtPmO'])
 for(const f of frames){
   assert.equal(reviewed(f.productId,f.url,f.width,f.height),f)
   assert.equal(reviewed('prod_wrong',f.url,f.width,f.height),undefined)
   assert.equal(reviewed(f.productId,f.url.replace('2026-12-02','2026-12-03'),f.width,f.height),undefined)
   assert.equal(reviewed(f.productId,f.url,1000,1000),undefined)
   assert.equal(reviewed(f.productId,'/catalogo/mujerblack/foto-aprobada.webp',1000,1000),undefined)
 }
 assert.equal(reviewed('prod_unknown','https://assets-2-prod.whop.com/public/uploads/other/image.jpg',1600,900),undefined)
})

test('reviewed visual crop keeps complete conservative content bounds inside square viewport at mobile and desktop sizes',()=>{
 for(const f of frames)for(const card of [134,173,288,423]){
   const px=card/Math.max(f.width,f.height)*f.scale
   const [left,top,right,bottom]=f.content.map((x,i)=>(x-(i%2===0?f.width:f.height)/2)*px+card/2)
   assert.ok(left>0&&top>0&&right<card&&bottom<card,`${f.productId} at ${card}px: ${[left,top,right,bottom]}`)
   // Full silhouette and surrounding margin remain, but optical width is neither tiny nor cut off.
   assert.ok((right-left)/card>=.83&&(right-left)/card<.97)
 }
})

test('Nautic exactly fills its square from the original landscape image without horizontal backing bands',()=>{
 const wallet=frames[0]
 assert.ok(Math.abs(wallet.height/wallet.width*wallet.scale-1)<1e-12)
 const visibleLeft=(wallet.width-wallet.height)/2,visibleRight=visibleLeft+wallet.height
 assert.ok(wallet.content[0]>visibleLeft&&wallet.content[2]<visibleRight)
})

test('exact alternative approved Chloe and Joss sources preserve full straps using bottom-anchored square crop',()=>{
 const bottomFrames=localFrames.filter(f=>f.origin==='50% 100%')
 assert.deepEqual(bottomFrames.map(f=>f.productId),['prod_JmtWLhxkuke7k','prod_o60590xtnrkQr'])
 for(const f of bottomFrames){
  assert.equal(reviewedPhoto(f.productId,f.url,1000,1000),f)
  assert.equal(reviewedPhoto(f.productId,f.url.replace('fuente','refinada'),1000,1000),undefined)
  assert.equal(reviewedPhoto('prod_wrong',f.url,1000,1000),undefined)
  assert.equal(reviewedPhoto(f.productId,f.url,999,1000),undefined)
  assert.equal(f.origin,'50% 100%')
  const side=1000/f.scale, left=(1000-side)/2, top=1000-side, right=left+side
  const [x0,y0,x1,y1]=f.content
  assert.ok(x0>left&&y0>top&&x1<right&&y1<1000)
  for(const card of [134,173,288,423]){
   const coords=[(x0-left)*card/side,(y0-top)*card/side,(x1-left)*card/side,(y1-top)*card/side]
   assert.ok(coords.every(x=>x>0&&x<card),`${f.productId} at ${card}px: ${coords}`)
  }
 }
})

test('Kinley Black and Mimi White preserve complete conservative bounds under small exact square-margin correction',()=>{
 const centered=localFrames.filter(f=>f.origin==='center')
 assert.deepEqual(centered.map(f=>f.productId),['prod_TfeeKEW0dMt2z','prod_A4jXASr8YGrnr'])
 for(const f of centered){
  assert.equal(reviewedPhoto(f.productId,f.url,1254,1254),f)
  assert.equal(reviewedPhoto(f.productId,f.url,1000,1000),undefined)
  assert.equal(reviewedPhoto('prod_wrong',f.url,1254,1254),undefined)
  const side=f.width/f.scale,offset=(f.width-side)/2
  assert.ok(f.content.every(v=>v>offset&&v<offset+side))
  for(const card of [134,173,288,423])assert.ok(f.content.map(v=>(v-offset)*card/side).every(v=>v>0&&v<card))
 }
 assert.equal(reviewedPhoto('prod_eeuUeoVOKAiEu','/catalogo/mujerblack/400289522215-bebe-black-refinada.webp',1254,1254),undefined)
})

test('actual card photo zoom activates only after matching load, resets for changed URLs, and falls back honestly on errors',()=>{
 const f=frames[0],product={id:f.productId,nombre:'Billetera Nautic',categoria:'carteras',foto:'disponible',fotoUrl:f.url,precioARS:'100000.00'}
 function foto(p=product){cursor=0;const tree=mod.exports.default({productos:[p]});const child=tree.props.children[0].props.children[0];return child.type(child.props)}
 states.length=0
 const initial=foto(),img=initial.props.children
 assert.equal(img.props.style.transform,'none')
 assert.equal(img.props.src,f.url)
 img.props.onLoad({currentTarget:{naturalWidth:f.width,naturalHeight:f.height}})
 assert.equal(foto().props.children.props.style.transform,`scale(${f.scale})`)
 const replacement={...product,fotoUrl:f.url.replace('2026-12-02','2026-12-03')}
 assert.equal(foto(replacement).props.children.props.style.transform,'none')
 const square={...product,fotoUrl:'/catalogo/mujerblack/foto-aprobada.webp'}
 const squareImg=foto(square).props.children
 squareImg.props.onLoad({currentTarget:{naturalWidth:1000,naturalHeight:1000}})
 assert.equal(foto(square).props.children.props.style.transform,'none')
 foto().props.children.props.onError()
 assert.equal(foto().props.children,'Foto pendiente')
})

test('approved alternate photo crop applies only after exact source dimensions, with prior refined photo unscaled',()=>{
 for(const f of localFrames.filter(f=>f.origin==='50% 100%')){
  states.length=0
  const product={id:f.productId,nombre:'Cartera',categoria:'carteras',foto:'disponible',fotoUrl:f.url,precioARS:'100000.00'}
  function foto(p=product){cursor=0;const tree=mod.exports.default({productos:[p]});const child=tree.props.children[0].props.children[0];return child.type(child.props)}
  foto().props.children.props.onLoad({currentTarget:{naturalWidth:1000,naturalHeight:1000}})
  assert.deepEqual(foto().props.children.props.style,{transform:`scale(${f.scale})`,transformOrigin:'50% 100%'})
  const refined={...product,fotoUrl:f.url.replace('fuente','refinada')}
  foto(refined).props.children.props.onLoad({currentTarget:{naturalWidth:1000,naturalHeight:1000}})
  assert.equal(foto(refined).props.children.props.style.transform,'none')
 }
})

test('safe center corrections activate only for exact Kinley and Mimi square sources at natural 1254px',()=>{
 for(const f of localFrames.filter(f=>f.origin==='center')){
  states.length=0
  const product={id:f.productId,nombre:'Cartera',categoria:'carteras',foto:'disponible',fotoUrl:f.url,precioARS:'100000.00'}
  function foto(){cursor=0;const tree=mod.exports.default({productos:[product]});const child=tree.props.children[0].props.children[0];return child.type(child.props)}
  foto().props.children.props.onLoad({currentTarget:{naturalWidth:1000,naturalHeight:1000}})
  assert.equal(foto().props.children.props.style.transform,'none')
  foto().props.children.props.onLoad({currentTarget:{naturalWidth:1254,naturalHeight:1254}})
  assert.deepEqual(foto().props.children.props.style,{transform:`scale(${f.scale})`,transformOrigin:'center'})
 }
})

test('general and personal catalogues share nondestructive contain framing and image-load verification',()=>{
 assert.match(source,/object-contain/)
 assert.match(source,/aspect-square/)
 assert.match(source,/overflow-hidden/)
 assert.match(source,/naturalWidth/)
 assert.match(source,/naturalHeight/)
 assert.match(source,/transform:encuadre\?`scale\(\$\{encuadre\.scale\}\)`:'none'/)
 assert.doesNotMatch(source,/object-cover|scale-\[|crossOrigin|canvas\.getContext|fetch\(url/)
 for(const file of ['src/app/catalogo/RetoCatalogoPublico.tsx','src/app/catalogo/[alias]/page.tsx','src/components/reto-catalogo/ManualNativeMirrorCards.tsx'])assert.match(read(file),/<WhopMirrorCards(?:\s|\/)/)
})


test('cached image gets its verified optical framing even when load occurred before hydration',()=>{
 const f=frames[0],p={id:f.productId,nombre:'Billetera',categoria:'carteras',foto:'disponible',fotoUrl:f.url,precioARS:'100000'}
 function foto(){cursor=0;const tree=mod.exports.default({productos:[p]});const child=tree.props.children[0].props.children[0];return child.type(child.props)}
 states.length=0
 foto().props.children.props.ref({complete:false,naturalWidth:0,naturalHeight:0})
 assert.equal(foto().props.children.props.style.transform,'none')
 foto().props.children.props.ref({complete:true,naturalWidth:f.width,naturalHeight:f.height})
 assert.equal(foto().props.children.props.style.transform,`scale(${f.scale})`)
 const observed=states[1];foto().props.children.props.ref({complete:true,naturalWidth:f.width,naturalHeight:f.height})
 assert.equal(states[1],observed)
})

test('ordinary approved local photos request responsive thumbnails and fall back to the original before marking pending',()=>{
 const p={id:'prod_ordinary',nombre:'Foto local',categoria:'carteras',foto:'disponible',fotoUrl:'/catalogo/mujerblack/foto-aprobada.webp',precioARS:'100000'}
 function foto(product=p){cursor=0;const tree=mod.exports.default({productos:[product]});const child=tree.props.children[0].props.children[0];return child.type(child.props)}
 states.length=0
 const local=foto().props.children
 assert.equal(local.props.src,p.fotoUrl)
 assert.match(local.props.srcSet,/_next\/image\?url=%2Fcatalogo%2Fmujerblack%2Ffoto-aprobada\.webp&w=384&q=75 384w/)
 assert.match(local.props.sizes,/max-width: 699px/)
 assert.equal(local.props.loading,'lazy')
 local.props.onError()
 const fallback=foto().props.children
 assert.equal(fallback.props.src,p.fotoUrl)
 assert.equal(fallback.props.srcSet,undefined)
 fallback.props.onError()
 assert.equal(foto().props.children,'Foto pendiente')
 states.length=0
 const reviewed=foto({...p,id:localFrames[0].productId,fotoUrl:localFrames[0].url}).props.children
 assert.equal(reviewed.props.srcSet,undefined)
 assert.equal(reviewed.props.src,localFrames[0].url)
 states.length=0
 const native=foto({...p,fotoUrl:'https://assets-2-prod.whop.com/public/uploads/other/image.webp'}).props.children
 assert.equal(native.props.srcSet,undefined)
 states.length=0
 const uploadUrl='https://assets-2-prod.whop.com/public/uploads/2026-12-03/1f60c548-76c8-48b2-90be-942376dd339c/image.webp'
 const nativeUpload=foto({...p,fotoUrl:uploadUrl}).props.children
 assert.ok(nativeUpload.props.srcSet.includes(encodeURIComponent(uploadUrl)+'&w=384&q=75 384w'))
 states.length=0
 const differentHost=foto({...p,fotoUrl:uploadUrl.replace('assets-2-prod.whop.com','other.example.com')}).props.children
 assert.equal(differentHost.props.srcSet,undefined)
})


test('all final ivory product squares bypass previous optical crops and use responsive verified sources',()=>{
 const photos=[{"id":"prod_kjjWuUdS3AByX","path":"/catalogo/mujerblack/prod_kjjWuUdS3AByX-marfil-final.webp","w":900,"h":900},{"id":"prod_WANBGJe2DP9dj","path":"/catalogo/mujerblack/prod_WANBGJe2DP9dj-marfil-final.webp","w":900,"h":900},{"id":"prod_gmFo2RWQsF9XG","path":"/catalogo/mujerblack/prod_gmFo2RWQsF9XG-marfil-final.webp","w":900,"h":900},{"id":"prod_VLDxMKRWphJjs","path":"/catalogo/mujerblack/prod_VLDxMKRWphJjs-marfil-final.webp","w":720,"h":720},{"id":"prod_FHw7wCcvJs7x0","path":"/catalogo/mujerblack/prod_FHw7wCcvJs7x0-marfil-final.webp","w":720,"h":720},{"id":"prod_EjlbXloeVkei8","path":"/catalogo/mujerblack/prod_EjlbXloeVkei8-marfil-final.webp","w":720,"h":720},{"id":"prod_nmq7d8Qr6hs8F","path":"/catalogo/mujerblack/prod_nmq7d8Qr6hs8F-marfil-final.webp","w":900,"h":900},{"id":"prod_RzAGbzZ9528tG","path":"/catalogo/mujerblack/prod_RzAGbzZ9528tG-marfil-final.webp","w":900,"h":900},{"id":"prod_22KCYOVJfsRsh","path":"/catalogo/mujerblack/prod_22KCYOVJfsRsh-marfil-final.webp","w":900,"h":900},{"id":"prod_j01YQUN4CK0hy","path":"/catalogo/mujerblack/prod_j01YQUN4CK0hy-marfil-final.webp","w":720,"h":720},{"id":"prod_MbtqJ1ZoHQqIb","path":"/catalogo/mujerblack/prod_MbtqJ1ZoHQqIb-marfil-final.webp","w":720,"h":720},{"id":"prod_DOSoxXkdmnmfb","path":"/catalogo/mujerblack/prod_DOSoxXkdmnmfb-marfil-final.webp","w":900,"h":900},{"id":"prod_NYl8XPzw4WBjv","path":"/catalogo/mujerblack/prod_NYl8XPzw4WBjv-marfil-final.webp","w":900,"h":900},{"id":"prod_MOryfuL1Ym7Aq","path":"/catalogo/mujerblack/prod_MOryfuL1Ym7Aq-marfil-final.webp","w":720,"h":720},{"id":"prod_peYALYAxnBIj6","path":"/catalogo/mujerblack/prod_peYALYAxnBIj6-marfil-final.webp","w":720,"h":720},{"id":"prod_Kf4HE0wEY5iJE","path":"/catalogo/mujerblack/prod_Kf4HE0wEY5iJE-marfil-final.webp","w":720,"h":720},{"id":"prod_P0iHcnPR8MSvo","path":"/catalogo/mujerblack/prod_P0iHcnPR8MSvo-marfil-final.webp","w":720,"h":720},{"id":"prod_MJ8mobjJmMrlP","path":"/catalogo/mujerblack/prod_MJ8mobjJmMrlP-marfil-final.webp","w":720,"h":720},{"id":"prod_XyDukxe9fVr1i","path":"/catalogo/mujerblack/prod_XyDukxe9fVr1i-marfil-final.webp","w":720,"h":720},{"id":"prod_7qYu7FWgiShMM","path":"/catalogo/mujerblack/prod_7qYu7FWgiShMM-marfil-final.webp","w":900,"h":900},{"id":"prod_8qsEmbnpg1hMc","path":"/catalogo/mujerblack/prod_8qsEmbnpg1hMc-marfil-final.webp","w":900,"h":900},{"id":"prod_JmtWLhxkuke7k","path":"/catalogo/mujerblack/prod_JmtWLhxkuke7k-marfil-final.webp","w":900,"h":900},{"id":"prod_o60590xtnrkQr","path":"/catalogo/mujerblack/prod_o60590xtnrkQr-marfil-final.webp","w":900,"h":900},{"id":"prod_VDV4dABSPtPmO","path":"/catalogo/mujerblack/prod_VDV4dABSPtPmO-marfil-final.webp","w":900,"h":900}]
 for(const f of photos){
  states.length=0
  const p={id:f.id,nombre:'Foto aprobada',categoria:'carteras',foto:'disponible',fotoUrl:f.path,precioARS:'100000'}
  function foto(){cursor=0;const tree=mod.exports.default({productos:[p]});const child=tree.props.children[0].props.children[0];return child.type(child.props)}
  const image=foto().props.children
  assert.equal(image.props.src,f.path)
  assert.ok(image.props.srcSet.includes(encodeURIComponent(f.path)+'&w=384&q=75 384w'))
  image.props.onLoad({currentTarget:{naturalWidth:f.w,naturalHeight:f.h}})
  assert.equal(foto().props.children.props.style.transform,'none')
  assert.equal(reviewedPhoto(f.id,f.path,f.w,f.h),undefined)
 }
})
