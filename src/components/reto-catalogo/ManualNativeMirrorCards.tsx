import WhopMirrorCards from './WhopMirrorCards'
import {nativeProductLink} from '@/lib/whop-personal-native-links'
import type {MirrorItem} from '@/lib/whop-public-catalog'
export default function ManualNativeMirrorCards({productos,enlaces}:{productos:MirrorItem[];enlaces:Record<string,string>}){
 return <>{productos.map(p=><div key={p.id} className="flex min-w-0 flex-col"><WhopMirrorCards productos={[p]}/>{nativeProductLink(enlaces[p.id])&&<a href={enlaces[p.id]} target="_blank" rel="noopener noreferrer sponsored" className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-2 py-2 text-center text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Comprar en Whop</a>}</div>)}</>
}
