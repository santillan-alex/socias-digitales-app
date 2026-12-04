import WhopMirrorCards from './WhopMirrorCards'
import type {MirrorItem} from '@/lib/whop-public-catalog'

export default function ManualNativeMirrorCards({productos}:{productos:MirrorItem[];enlaces:Record<string,string>}){
 return <>{productos.map(p=><div key={p.id} className="sd-catalog-item flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4 [&>article]:h-auto [&>article]:flex-1 [&>article]:border-b-0 [&>article]:pb-0">
  <WhopMirrorCards productos={[p]}/>
  <p className="mt-3 flex min-h-11 items-center justify-center px-2 text-center text-xs text-[#746A64]">Compra no disponible</p>
 </div>)}</>
}
