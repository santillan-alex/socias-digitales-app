import WhopMirrorCards from './WhopMirrorCards'
import {nativeProductLink} from '@/lib/whop-personal-native-links'
import type {MirrorItem} from '@/lib/whop-public-catalog'

export default function ManualNativeMirrorCards({productos,enlaces}:{productos:MirrorItem[];enlaces:Record<string,string>}){
 return <>{productos.map(p=><div key={p.id} className="sd-catalog-item flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4 [&>article]:h-auto [&>article]:flex-1 [&>article]:border-b-0 [&>article]:pb-0">
  <WhopMirrorCards productos={[p]}/>
  {nativeProductLink(enlaces[p.id])?<><a href={enlaces[p.id]} target="_blank" rel="noopener noreferrer sponsored" aria-label={`Comprar ${p.nombre}`} className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-3 py-2 text-center text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Comprar en Whop</a><p className="mt-2 text-xs leading-5 text-[#655B56]">Compra en Whop a través de MujerBlack. La socia puede recibir una comisión.</p></>:<p className="mt-3 flex min-h-11 items-center justify-center px-2 text-center text-xs text-[#746A64]">Sin enlace de compra</p>}
 </div>)}</>
}
