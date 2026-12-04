// Synthetic contract specification only; not imported by app, no network/storage.
// All IDs, prices and times invented and expressly not real carrier offers.
const {test}=require('node:test'), a=require('node:assert/strict')
const snapshot=Object.freeze({order:'fixture-order',digest:'fixture-snapshot',mode:'separado_andreani',sku:'mochila_seca',account:'fixture-carrier',seller:'fixture-whop',productRef:'fixture-checkout',shippingRef:'fixture-preenvio',product:2000000,shipping:350000,productCurrency:'ARS',shippingCurrency:'ARS',productUntil:20,shippingUntil:30,consent:true,accountFeature:true,refundPolicy:true})
const eligible=s=>s.mode==='separado_andreani'&&s.sku==='mochila_seca'&&s.consent&&s.accountFeature&&s.refundPolicy&&s.shippingCurrency==='ARS'&&Number.isSafeInteger(s.product)&&s.product>0&&Number.isSafeInteger(s.shipping)&&s.shipping>0&&s.productRef!==s.shippingRef&&s.productUntil>0&&s.shippingUntil>0
const start=s=>eligible(s)?{s,product:'pendiente',shipping:'pendiente',hold:false,paid:{},reversed:{},events:{}}:null
function evidence(o, p, now){
 const kind=p.kind, product=kind==='product'
 if(!['product','shipping'].includes(kind))return {...o,hold:true}
 const {s}=o, expected=product?s.product:s.shipping, cur=product?s.productCurrency:s.shippingCurrency, account=product?s.seller:s.account, ref=product?s.productRef:s.shippingRef, expiry=product?s.productUntil:s.shippingUntil
 const fp=JSON.stringify(Object.entries(p).sort())
 if(o.events[p.event])return o.events[p.event]===fp?o:{...o,hold:true}
 if(p.order!==s.order||p.digest!==s.digest||p.account!==account||p.reference!==ref||p.currency!==cur||p.amount!==expected||!p.authoritative||!p.payment||!p.event||p.freight!==(product?0:expected)||p.paidAt>expiry||now>expiry&&o[kind]==='pendiente'&&p.paidAt===undefined||!Number.isSafeInteger(p.paidAt)||p.paidAt>now||!p.final)return {...o,hold:true}
 if(o[kind]!=='pendiente'||Object.values(o.paid).includes(p.payment))return {...o,hold:true}
 return {...o,[kind]:'verificado',paid:{...o.paid,[kind]:p.payment},events:{...o.events,[p.event]:fp}}
}
const ev=(kind,over={})=>({kind,order:snapshot.order,digest:snapshot.digest,account:kind==='product'?snapshot.seller:snapshot.account,reference:kind==='product'?snapshot.productRef:snapshot.shippingRef,currency:'ARS',amount:kind==='product'?snapshot.product:snapshot.shipping,freight:kind==='product'?0:snapshot.shipping,payment:'fixture-payment-'+kind,event:'fixture-event-'+kind,authoritative:true,final:true,paidAt:10,...over})
const ready=o=>!o.hold&&o.product==='verificado'&&o.shipping==='verificado'
const expiry=(o,now)=>({...o,hold:o.hold||o.product==='pendiente'&&now>o.s.productUntil||o.shipping==='pendiente'&&now>o.s.shippingUntil})
const both=()=>evidence(evidence(start(snapshot),ev('product'),10),ev('shipping'),10)
const refund=(o,kind,p)=>({...o,hold:true,...(p.authoritative&&p.final&&p.reference===(kind==='product'?o.s.productRef:o.s.shippingRef)&&p.payment===o.paid[kind]&&p.currency===(kind==='product'?o.s.productCurrency:o.s.shippingCurrency)&&p.account===(kind==='product'?o.s.seller:o.s.account)&&p.amount===(kind==='product'?o.s.product:o.s.shipping)&&p.refundId&&o[kind]==='verificado'&&!Object.values(o.reversed).includes(p.refundId)?{[kind]:'reembolsado',reversed:{...o.reversed,[kind]:p.refundId}}:{})})
const reimb=(kind,over={})=>({...ev(kind),refundId:'fixture-refund-'+kind,...over})
const closed=o=>o.product==='reembolsado'&&o.shipping==='reembolsado'
const credit=(o,p)=>ready(o)&&p.authoritative&&p.productPayment===o.paid.product&&p.excludesFreight===true&&p.currency==='USD'&&p.affiliate==='fixture-verified-affiliate'&&p.seller===o.s.seller&&p.reference&&Number.isSafeInteger(p.commission)&&p.commission>0
test('fixture only: absent consent, active account capability or conditions blocks both payments',()=>{for(const k of ['consent','accountFeature','refundPolicy'])a.equal(start({...snapshot,[k]:false}),null)})
test('perfume, liquids and all unverified SKUs explicitly ineligible',()=>{for(const sku of ['perfume','liquido','aerosol','ropa','bolso'])a.equal(start({...snapshot,sku}),null)})
test('neither independent payment suffices; two exact proofs needed in either order',()=>{for(const k of ['product','shipping']){const o=evidence(start(snapshot),ev(k),10);a.equal(ready(o),false);a.equal(ready(evidence(o,ev(k==='product'?'shipping':'product'),10)),true)}})
test('checkout with any freight or incorrect shipping amount freezes order',()=>{a.equal(evidence(start(snapshot),ev('product',{freight:1}),10).hold,true);a.equal(evidence(start(snapshot),ev('shipping',{amount:1}),10).hold,true)})
test('wrong owner, provider ref, currency, order or digest; click/capture/unconfirmed are not proof',()=>{for(const over of [{account:'other'},{reference:'other'},{currency:'USD'},{digest:'other'},{order:'other'},{authoritative:false},{final:false}])a.equal(evidence(start(snapshot),ev('shipping',over),10).hold,true)})
test('same event exact retry idempotent; changed duplicate and second payment retained',()=>{const o=evidence(start(snapshot),ev('product'),10);a.equal(evidence(o,ev('product'),10),o);a.equal(evidence(o,ev('product',{amount:1}),10).hold,true);a.equal(evidence(o,ev('product',{event:'new',payment:'new'}),10).hold,true)})
test('payment ID cannot satisfy second obligation',()=>{const o=evidence(start(snapshot),ev('product'),10);a.equal(evidence(o,ev('shipping',{payment:o.paid.product}),10).hold,true)})
test('one pending obligation expiry holds even if other paid; late/future evidence blocked',()=>{const o=evidence(start(snapshot),ev('product'),10);a.equal(expiry(o,31).hold,true);a.equal(evidence(o,ev('shipping',{paidAt:31}),31).hold,true);a.equal(evidence(o,ev('shipping',{paidAt:12}),10).hold,true)})
test('partial/wrong refund retains; both full exact refunds required before synthetic cancellation',()=>{const o=both(), partial=refund(o,'product',reimb('product',{amount:1}));a.equal(partial.hold,true);a.equal(closed(partial),false);const one=refund(o,'product',reimb('product'));a.equal(ready(one),false);a.equal(closed(one),false);a.equal(closed(refund(one,'shipping',reimb('shipping'))),true)})
test('commission requires independent exact USD attribution excluding freight; reversals block',()=>{const o=both(), p={authoritative:true,productPayment:o.paid.product,excludesFreight:true,currency:'USD',affiliate:'fixture-verified-affiliate',seller:snapshot.seller,reference:'fixture-commission',commission:123};a.equal(credit(o,p),true);for(const over of [{currency:'ARS'},{excludesFreight:false},{authoritative:false},{affiliate:'other'},{productPayment:o.paid.shipping}])a.equal(!!credit(o,{...p,...over}),false);a.equal(credit(refund(o,'shipping',reimb('shipping')),p),false)})
