import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {nativeProductLink} from './whop-personal-native-links'
import {codeFromNativeLink,type SingleProof} from './whop-single-affiliate'
type ProofInput={productId:string;url:string}
function proofInput(x:ProofInput){return !!x&&typeof x.productId==='string'&&!!nativeProductLink(x.url)}
// Exact private internal products observed in MujerBlack by the merchant in this pilot.
// This pair is not a public inventory source and must never enter public projection.
const INTERNAL_PILOT_TUPLES=[
 {productId:'prod_ufavRQrOYmJtU',variantId:'plan_PBNsRiBM6CtHw',productUrl:'https://whop.com/mujerblack/prueba-interna-a-no-vender'},
 {productId:'prod_ocZucfjy5TLeg',variantId:'plan_WfXisau6HybsW',productUrl:'https://whop.com/mujerblack/prueba-interna-b-no-vender'}
] as const
export function validateInternalPilotProof(proofs:readonly ProofInput[]):{sellerId:string;code:string;proofs:SingleProof[]}|null{
 if(proofs.length!==2||!proofs.every(proofInput)||proofs[0].productId===proofs[1].productId)return null
 const code=codeFromNativeLink(proofs[0].url)
 if(!code||code!==codeFromNativeLink(proofs[1].url))return null
 const result=proofs.map<SingleProof|null>(p=>{const item=INTERNAL_PILOT_TUPLES.find(x=>x.productId===p.productId);return item&&nativeProductLink(p.url)?.productUrl===item.productUrl?{productId:p.productId,url:p.url,variantId:item.variantId}:null})
 return result.every((x):x is SingleProof=>!!x)?{sellerId:WHOP_EXPECTED_BUSINESS,code,proofs:result}:null
}

export function validateInternalPilotReference(reference:unknown):SingleProof|null{const l=nativeProductLink(reference);if(!l)return null;const x=INTERNAL_PILOT_TUPLES.find(t=>t.productUrl===l.productUrl);return x?{productId:x.productId,variantId:x.variantId,url:l.url}:null}
export function internalPilotForOwner(ownerId:string,expectedCode:string,env:Record<string,string|undefined>=process.env):SingleProof[]|null{
 if(env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED!=='true'||env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID!==ownerId)return null
 const a=env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A,b=env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B
 const pa=validateInternalPilotReference(a),pb=validateInternalPilotReference(b)
 if(!pa||!pb)return null;const proof=validateInternalPilotProof([pa,pb]);return proof?.code===expectedCode?proof.proofs:null
}
