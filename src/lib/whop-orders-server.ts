import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop, leerAcotado } from './whop-connection-server'
import { esPagoInternoWhop,esProductoInternoWhop,proyectarPedidoWhop, type OrderDto, type PhysicalProduct } from './whop-orders'
import {createAdminClient} from './supabase/admin'
import {mirrorSnapshot,WHOP_MIRROR_KEY} from './whop-public-catalog'
type Env = Record<string, string | undefined>
type Estado = 'lista' | 'deshabilitado' | 'sin_configurar' | 'sin_permiso' | 'incompleto' | 'error'
type Resultado = { estado: Estado; pedidos: OrderDto[]; sinClasificar: number; pruebasOmitidas:number; consultadoEn: string }
export const pedidosWhopHabilitados=(env: Env=process.env)=>env.VERCEL_ENV==='production'&&env.SOCIAS_WHOP_PEDIDOS_ENABLED==='true'
export function leerMapaFisico(raw: string|undefined): PhysicalProduct[]|null {
 // Trusted admin-maintained immutable mapping. Never classify by a product name, billing address or price.
 if (!raw || raw.length>25000) return null
 try {
  const v:unknown=JSON.parse(raw)
  if(!Array.isArray(v)||!v.length||v.length>300||!v.every(r=>r&&typeof r==='object'&&Object.keys(r).sort().join(',')==='productId,variantId'&&/^prod_[a-zA-Z0-9]{1,80}$/.test(r.productId)&&/^plan_[a-zA-Z0-9]{1,80}$/.test(r.variantId)))return null
  return new Set(v.map(r=>r.variantId)).size===v.length?v:null
 } catch { return null }
}
type DB=ReturnType<typeof createAdminClient>
// Fulfillment-only retention of exact physical product/variant pairs from the
// audited, previously published MujerBlack mirror revisions 13 (139 pairs)
// and 18 (129 pairs), union verified 141 identities without conflicts.
// 12 of revision 13 are absent in 18; a sold-out/retired item
// may still have a paid order to ship. Never use this map to sell, set price,
// infer affiliate attribution or recreate a product. Provider paid/order
// identity and the existing shipment/risk/test guards remain mandatory.
export const PARES_FISICOS_HISTORICOS:readonly PhysicalProduct[]=[
 {"title":"Crossbody Tommy Hilgifer Thelma Black","productId":"prod_0Ixw5bRhpX4KB","variantId":"plan_iTYNNoKKrfTCo"},
 {"title":"VICTORIA'S SECRET COTTON THONG ROSE LINE – TALLE M","productId":"prod_1p7X3si3IszGe","variantId":"plan_7H6YExBjjf06B"},
 {"title":"FLORAL BLOOM BLUSH BEAUTY CREATIONS","productId":"prod_1Yp3O7PDzBqNV","variantId":"plan_xAWNzeWcgWbfA"},
 {"title":"CROSSBAG TRAVEL MINI TOMMY HILFIGER WHITE","productId":"prod_22KCYOVJfsRsh","variantId":"plan_dcFg9WAvugSCI"},
 {"title":"SET PULSERA CON CHARM CORAZÓN ROSA PERLADO + ARITOS DE CORAZÓN ROSA PERLADO","productId":"prod_2CQtAH9A4XXMC","variantId":"plan_MIANvahP2YbqG"},
 {"title":"FAKHAR FEM LATTAFA","productId":"prod_2e60K7Xp3PBXR","variantId":"plan_vVByFxIFVQJm7"},
 {"title":"Crossbody Disney Minnie White","productId":"prod_2qX3BTAOx8iM0","variantId":"plan_HefoBoBB5mtbC"},
 {"title":"VICTORIA'S SECRET COTTON THONG AZUL – TALLE L","productId":"prod_3IBM9iEDeejwi","variantId":"plan_SMV2m0J1mbsjK"},
 {"title":"VICTORIA'S SECRET COTTON THONG NEGRA – TALLE XL","productId":"prod_46d2o7Cf2Qhpc","variantId":"plan_eHzxIhuIQcz23"},
 {"productId":"prod_4AHCxftfPkvA4","variantId":"plan_xzjAVMuBULtrt","title":"CREMA SAGITARIO"},
 {"title":"Crossbody Tommy Hilgifer Cream B&P","productId":"prod_4FlUYs4Ruvlyi","variantId":"plan_sV3CfLckeC32i"},
 {"title":"BRILLO DE LABIOS R AK 5 PIEZAS","productId":"prod_4kRElOBgyluvN","variantId":"plan_8nUf9gCgRzPCl"},
 {"title":"8PC LIP STAIN","productId":"prod_4R8I3XXi9SyS4","variantId":"plan_VjGQsO70eRWVp"},
 {"title":"CARTERA GUESS RODNEY","productId":"prod_4wJZ6zC8BE7Kb","variantId":"plan_HJDEnjyiCyJSy"},
 {"productId":"prod_5bnQAP4B2but4","variantId":"plan_4k5CvSISqRllu","title":"CREMA CANCER"},
 {"title":"VICTORIA'S SECRET THONG-LESS LACE MAGENTA – TALLE L","productId":"prod_5xdpmdb0LGK0k","variantId":"plan_zYxKk8x2RWLZo"},
 {"title":"CARTERA GUESS SHOPPER BLACK","productId":"prod_6A16rXphByDMN","variantId":"plan_wmwbfXVeiSKm4"},
 {"title":"SET PULSERA CON CHARM DE CARTERA GUESS + ARITOS","productId":"prod_6cS0CkoDlpL9V","variantId":"plan_gdNxCG6JIMXLs"},
 {"title":"BILLETERA TOMMY HILFIGER PINK MUJER","productId":"prod_7qYu7FWgiShMM","variantId":"plan_ENs6p6c2l7iZA"},
 {"productId":"prod_8DkOtpbnl5Orw","variantId":"plan_Rd0iP8PksJM1D","title":"CREMA LIBRA"},
 {"title":"Billetera Tommy Hilfiger Nautic Mujer","productId":"prod_8qsEmbnpg1hMc","variantId":"plan_xJN5rb8hupV1e"},
 {"productId":"prod_9nJECFNxdepIb","variantId":"plan_BtqgmmYPvnN27","title":"CREMA PISCIS"},
 {"title":"Crossbody Tommy Hilfiger Bea White","productId":"prod_9tabL8v5V1VSB","variantId":"plan_6gRSd3sxnRNBd"},
 {"title":"Crossbody Tommy Hilfiger Mimi White","productId":"prod_A4jXASr8YGrnr","variantId":"plan_ti9mVOlserYYd"},
 {"title":"CARTERA MICHAEL KORS JET SET ITEM MARRÓN","productId":"prod_aBT6k6SN3eUv0","variantId":"plan_p3IVuCCRLfNxb"},
 {"title":"VICTORIA'S SECRET VS PANTY COTTON LIGHT BLUE LINES – TALLE L","productId":"prod_AZWGxFBPSoZXk","variantId":"plan_D00AFesxmXtiu"},
 {"title":"Bag Tommy Hilfiger Mckenna B/W","productId":"prod_b3V8FGflPL75r","variantId":"plan_0D1ken1dKfWWJ"},
 {"productId":"prod_B4OWYoBCndpHW","variantId":"plan_zRCQWc8YsWsF0","title":"CREMA GEMINIS"},
 {"title":"VICTORIA'S SECRET STRING-LESS LACE PURPLE AJUSTABLE – TALLE M","productId":"prod_bGVXvMdXS1CDu","variantId":"plan_4Epp37kbVnti6"},
 {"title":"FLAWLESS COMPLEXION STICKS","productId":"prod_BXXqFBZHHsCt6","variantId":"plan_M1S1FkvnV4Q6R"},
 {"title":"SET CON CHARM CORAZÓN + ARITOS CORAZÓN","productId":"prod_bYJEaZbZkhJg7","variantId":"plan_BHLV2zK4q6MWD"},
 {"title":"CARTERA TOMMY HILFIGER BRIELLE BLACK NOIR","productId":"prod_C0kIn8PxBwH0V","variantId":"plan_pY5yNeaZ54HoC"},
 {"title":"CARTERA MICHAEL KORS JET SET ITEM NEGRO — 24 × 17 CM","productId":"prod_CJ3s5vm0KsCRr","variantId":"plan_psM8j7IyE5QqG"},
 {"title":"Crossbody Tommy Hilfiger Ashlyn","productId":"prod_CL6rUdW4g1QYR","variantId":"plan_pGxW7t75heNnV"},
 {"title":"CB 11PC COMPLETE ESSENTIALS","productId":"prod_CoxsvFBRzl9uy","variantId":"plan_eVWaCMIfud4VE"},
 {"title":"VICTORIA'S SECRET COTTON THONG PRINT – TALLE L","productId":"prod_cWUnqouK4dkka","variantId":"plan_NQ8Twtem8CWFw"},
 {"title":"CB 7PC ULTIMATE MAKEUP COLECCTION","productId":"prod_dAUyfAZrTtZhd","variantId":"plan_ROTkGHb3PjJv7"},
 {"title":"THE KINGDOM WOMAN LATTAFA","productId":"prod_Doj8EOR4H9stb","variantId":"plan_Fv6rNW3jXysKn"},
 {"title":"CROSSBAG TOMMY HILFIGER BROOK","productId":"prod_DOSoxXkdmnmfb","variantId":"plan_Ns5usWaWIUs1M"},
 {"title":"CARTERA TOMMY KINLEY WH","productId":"prod_DsQkhThpAC4jn","variantId":"plan_fWa0HdjrnuSC5"},
 {"title":"Crossbody Tommy Hilfiger Bea Black Noir","productId":"prod_ebU8r3yVmGICD","variantId":"plan_0oKQaoGfGmvBx"},
 {"title":"CARTERA BEBE BLACK","productId":"prod_eeuUeoVOKAiEu","variantId":"plan_j2uxnLCwK8EVd"},
 {"title":"VICTORIA'S SECRET COTTON THONG NEGRA – TALLE L","productId":"prod_eff1x8h7SQ5AF","variantId":"plan_KEgFTcfrKyACh"},
 {"title":"SHOULDERBAG STEVE MADDEN WHITE STAR","productId":"prod_EjlbXloeVkei8","variantId":"plan_lwmRpi6OdnmgX"},
 {"title":"TOMMY RUBY II OPTI","productId":"prod_F9RjUgBXPeFKs","variantId":"plan_t7YxeIrLe3aSI"},
 {"title":"VICTORIA'S SECRET THONG-LESS DEEP GREEN V AJUSTABLE – TALLE L","productId":"prod_FgZitY5ZxNjv0","variantId":"plan_beXPZh5nY2F1D"},
 {"title":"TOTEBAG TOMMY HILFIGER JACQUARD WHITE","productId":"prod_FHw7wCcvJs7x0","variantId":"plan_Ry056RiokQmLr"},
 {"title":"VICTORIA'S SECRET PANTY COTTON THONG BLACK AND ROSE – TALLE XL","productId":"prod_g33Q6pmTyDh9j","variantId":"plan_ieMUMcsYKzBbC"},
 {"title":"CROSSBODY TOMMY HILFIGER WENDY MINI","productId":"prod_gmFo2RWQsF9XG","variantId":"plan_pJMsx5X59te0E"},
 {"title":"VICTORIA'S SECRET COTTON-LACE PANTY PURPLE – TALLE M","productId":"prod_GN9Uy6SkF8VCl","variantId":"plan_cZINAGp7cgVL6"},
 {"title":"BILLETERA GUESS NIGHTFALL HOMBRE","productId":"prod_gNk5xIXbpV46S","variantId":"plan_iIJZqEJATGjgO"},
 {"title":"VICTORIA'S SECRET THONG-LESS LACE BLACK ROSE – TALLE L","productId":"prod_guf3sAd1iQPUy","variantId":"plan_EW9K2vZHi2Sgl"},
 {"title":"Bag Tommy Hilfiger Julianna Black","productId":"prod_GWqv2x4FLpYbd","variantId":"plan_JAvqY4adgi7iE"},
 {"title":"CARTERA TOMMY HILFIGER WENDY","productId":"prod_HJedBjXVpyWCn","variantId":"plan_wz7nclpQ8eLJY"},
 {"title":"Crossbody Tommy Hilfiger Brielle Camel","productId":"prod_HT1hZiWdhsD7P","variantId":"plan_vjasBEpUDP5bj"},
 {"title":"SET PULSERA CON CHARM DE LETRA + ARITOS","productId":"prod_hvatVIaJR0cR3","variantId":"plan_bjtFBmzbKMR54"},
 {"title":"Mochila disney minnie White","productId":"prod_i2oGaNFqsHrCX","variantId":"plan_3RuGlGC9WzlV8"},
 {"productId":"prod_IbxPx4aib5Eov","variantId":"plan_VxDMRaCsNXXXn","title":"VICTORIA'S SECRET THONG-LESS LACE MONOGRAM BLACK – TALLE L"},
 {"title":"CROSSBODY VICTORIAS SECRET CAMEL","productId":"prod_IidUfriGH27p1","variantId":"plan_5ugTs8w042BUc"},
 {"title":"Crossbody Tommy Hilfiger Kiara Black","productId":"prod_Inw7bMVQV79sb","variantId":"plan_YeOprf1ceOYAO"},
 {"title":"VICTORIA'S SECRET THONG-LESS VELVET BLACK LEATHER – TALLE L","productId":"prod_iodKVWI5I7k4t","variantId":"plan_NVV7FqVxoHce2"},
 {"title":"CROSSBAG TRAVEL MINI TOMMY HILFIGER BEIGE","productId":"prod_j01YQUN4CK0hy","variantId":"plan_AGLFV950IKSax"},
 {"title":"BILLETERA TOMMY HILFIGER BLUSH – X TH BLSH SAFF CON","productId":"prod_JdIGT9fXZUnqv","variantId":"plan_h8zGUQgtnb0RM"},
 {"title":"VICTORIA'S SECRET COTTON-LACE PANTY BLACK – TALLE L","productId":"prod_JFQPZqWj27ENC","variantId":"plan_mlZf91JFlI8PV"},
 {"title":"SET PULSERA CHARM CANDADO DORADO GUESS Y PLATEADO + ARITOS CÍRCULO LETRA G","productId":"prod_jLBWm6HMGl1LY","variantId":"plan_MGuX1qqxmDBDq"},
 {"title":"CARTERA TOMMY HILFIGER CHLOE 2 BLUE","productId":"prod_JmtWLhxkuke7k","variantId":"plan_2b2eX1UaXdzIk"},
 {"title":"CARTERA TOMMY HILFIGER JACKIE B/W","productId":"prod_JqRcf4sErA8At","variantId":"plan_ci0roLJszWBNb"},
 {"title":"10 PC DISCOVERY LIP","productId":"prod_jsrz5U2sCxbsn","variantId":"plan_CBKXmC8t3G5Do"},
 {"productId":"prod_K6YgNvmZt8nRT","variantId":"plan_HrGKWQsNkYkju","title":"CREMA ARIES"},
 {"title":"V 4X ACEITE LABIAL CUR","productId":"prod_KCjOgdgFVUntx","variantId":"plan_BfuIQH8dY1ZeH"},
 {"title":"CROSSBODY ICE CREAM PINK","productId":"prod_Kf4HE0wEY5iJE","variantId":"plan_86tQ3757s6XAM"},
 {"title":"CROSSBODY TOMMY HILFIGER BLACK TONAL","productId":"prod_kjjWuUdS3AByX","variantId":"plan_OnaW4RIX5wK6v"},
 {"title":"Cartera Tommy Hilfiger Amelia Black","productId":"prod_l5EIJmpfGN0AP","variantId":"plan_d2NzYxdsA4JJy"},
 {"title":"BILLETERA GUESS MILANO HOMBRE","productId":"prod_ldclpQ2ngjRXK","variantId":"plan_0ECHR9mBoU3BC"},
 {"title":"5 PC LIP PLUMPING GLOSS SET","productId":"prod_LrwFsBmwE0u4o","variantId":"plan_aSseHNoYDEE1f"},
 {"title":"CARTERA TOMMY HILFIGER MINKA","productId":"prod_lVaSh7Oi8pbbx","variantId":"plan_l7Sg7FurftUyh"},
 {"title":"VICTORIA'S SECRET V-STRING BLUE FLORAL LACE BOHO – TALLE L","productId":"prod_M2OH7LqigzH8Q","variantId":"plan_jDS2F6ubV9z2T"},
 {"title":"CROSSBAG TOMMY HILFIGER ROWAN WHITE","productId":"prod_MbtqJ1ZoHQqIb","variantId":"plan_jNglGcwm8bCLz"},
 {"title":"Crossbag P/Celular Disney Stitch Blue","productId":"prod_MJ8mobjJmMrlP","variantId":"plan_VrEzzVGJ0GFjE"},
 {"title":"BACKPACK DISNEY MICKEY EARS BLACK","productId":"prod_MOryfuL1Ym7Aq","variantId":"plan_UVhh3V8ZVBwsx"},
 {"productId":"prod_nAQsdO0aAeaA1","variantId":"plan_OinBvJXckMxG9","title":"CREMA ESCORPIO"},
 {"title":"CROSSBODY TOMMY HILFIGER NOA MINI","productId":"prod_nmq7d8Qr6hs8F","variantId":"plan_skHByLN85qUK1"},
 {"title":"VICTORIA'S SECRET STRING-LESS BLACK AJUSTABLE – TALLE L","productId":"prod_nsVS5OVKA0OxR","variantId":"plan_jsd6TbkP5b22v"},
 {"title":"CARTERA TOMMY HILFIGER TRAVEL VELIN","productId":"prod_NYl8XPzw4WBjv","variantId":"plan_femiHB6w89DHg"},
 {"title":"CARTERA TOMMY HILFIGER JOSS","productId":"prod_o60590xtnrkQr","variantId":"plan_iDBlGNGoryNLg"},
 {"title":"VICTORIA'S SECRET THONG-LESS LIGHT ROSE – TALLE L","productId":"prod_oDdf8QZR6qGtq","variantId":"plan_joonLoP8Jgs1O"},
 {"title":"9PM AFNAN","productId":"prod_OU4tFQW2tVVOS","variantId":"plan_etanIIIyZpiRo"},
 {"title":"Crossbody Disney Mickey Black","productId":"prod_P0iHcnPR8MSvo","variantId":"plan_UMSakQkKOW5gf"},
 {"title":"CARTERA GUESS NOELLE","productId":"prod_peYALYAxnBIj6","variantId":"plan_tLGApQF6sbl3Z"},
 {"title":"VICTORIA'S SECRET COTTON THONG PRINT – TALLE M","productId":"prod_pgLdtS43h2a1v","variantId":"plan_NIoqfP5gQ1nL8"},
 {"title":"VICTORIA'S SECRET COTTON PANTY PEACH/PINEAPPLE – TALLE M","productId":"prod_Q5JzuGWtV5tzE","variantId":"plan_ye1BiauhvKEON"},
 {"title":"10 PC HYDRATING LIP VAULT","productId":"prod_qK1hcfpZDU2p4","variantId":"plan_HvbQBQkllklHe"},
 {"title":"VICTORIA'S SECRET COTTON PANTY FLORAL WHITE – TALLE L","productId":"prod_qM1TuTJKtgrai","variantId":"plan_vNjOyMNLtvSIv"},
 {"title":"VICTORIA'S SECRET LACE LINES WHITE – TALLE L","productId":"prod_qO7vMGcgH1KKG","variantId":"plan_ggzTnVyfJscAZ"},
 {"title":"MINI II TOMMY NAVY","productId":"prod_qpaNcBxqRgpTv","variantId":"plan_xeUwAkHU2XAec"},
 {"title":"VICTORIA'S SECRET STRING-LESS LACE PURPLE AJUSTABLE – TALLE L","productId":"prod_QsCghz7akJ2b5","variantId":"plan_medVpUAYYgl0T"},
 {"title":"Crossbody Tommy Hilfiger NANETTE II","productId":"prod_Rgteqltk13R9t","variantId":"plan_4QVHGUgopRAeG"},
 {"title":"VICTORIA'S SECRET VS PANTY COTTON THONG BLACK AND ROSE – TALLE M","productId":"prod_rhTVj6lsEJ2xr","variantId":"plan_k5tfcklX43uFL"},
 {"productId":"prod_rsFJv3E9sw11D","variantId":"plan_FUwgDWnibJgZO","title":"CREMA VIRGO"},
 {"title":"MONEDERO GUESS BLACK","productId":"prod_rtrCmQglqxH4H","variantId":"plan_sqU2A2uZG6INp"},
 {"title":"Crossbody Tommy Hilfiger Elan Tonal","productId":"prod_rVsmyNRwDoEGB","variantId":"plan_FJNb6bA4hPOmP"},
 {"title":"Crossbody Tommy Hilfiger Emilia Black","productId":"prod_rZ53cccAeWhse","variantId":"plan_JKlODqykN19V6"},
 {"title":"CROSSBODY TOMMY HILFIGER HARPER","productId":"prod_RzAGbzZ9528tG","variantId":"plan_U6UEWLgvTDMxS"},
 {"title":"Perfume honor y glory","productId":"prod_s8pFd6vkXTbmr","variantId":"plan_gfrCfbuAep2ss"},
 {"title":"Crossbody Tommy Hilfiger Liv White","productId":"prod_s9UlGMBymBCQh","variantId":"plan_ONXcXJ7AYphj9"},
 {"title":"SET PULSERA CON CHARM CORAZON GUESS + ARITOS DE CORAZON BLANCO","productId":"prod_sK0B6IOARFmnY","variantId":"plan_RuaPk2YthRhob"},
 {"title":"VICTORIA'S SECRET PANTY COTTON MONOGRAM WHITE – TALLE XL","productId":"prod_sMOtaMLixgcJ9","variantId":"plan_GJIGDQGIqEt8R"},
 {"title":"SET PULSERA CON CHARM MARIPOSA + ARITOS MARIPOSA GOLD&BLUE","productId":"prod_T1Bwy3lChwXbs","variantId":"plan_kGVzv8suPvy51"},
 {"title":"3 PC MASCARA SET","productId":"prod_T88bIDCtOEQZ9","variantId":"plan_QBFQwUwHSoky8"},
 {"title":"Crossbody Tommy Hilfiger Kinley Black","productId":"prod_TfeeKEW0dMt2z","variantId":"plan_QJjoyhXypFB4l"},
 {"title":"TOTE TOMMY HILFIGER DARBY BLACK","productId":"prod_tlyQ5DhBQDnES","variantId":"plan_rExrBvjb7q1GT"},
 {"title":"CROSSBODY VICTORIAS SECRET BLACK","productId":"prod_TMRIqyLy6i5FF","variantId":"plan_FIdSRQ6hOcmwK"},
 {"title":"Crossbag Tommy Hilfiger Rowan Nav","productId":"prod_TXBv4EIBSTunP","variantId":"plan_GV1wPMUHtIswv"},
 {"title":"Crossbody Tommy Hilfiger Kiara Basket","productId":"prod_U0XTBMAqMBNyi","variantId":"plan_oxWiH1lTwTmcW"},
 {"title":"Crossbody Guess Travel Insig Grey","productId":"prod_UDitZMZ7NlIY9","variantId":"plan_dBRxhwZ678Hij"},
 {"title":"VICTORIA'S SECRET COTTON THONG MAGENTA – TALLE M","productId":"prod_uoisTJxvZfWhZ","variantId":"plan_WCrSQZ9h8Y4x4"},
 {"title":"BILLETERA TOMMY HILFIGER NAVY ROSE INTENSE","productId":"prod_Up17Et2IQMYHo","variantId":"plan_R4NYi7auPyPnh"},
 {"productId":"prod_upmXh8pJIl6vy","variantId":"plan_watWNA0gmHdKi","title":"CREMA LEO"},
 {"title":"ALEXIS II - TAN / DK C","productId":"prod_urZ5UZXxanAaC","variantId":"plan_GtOOvp7nMKAhw"},
 {"title":"CARTERA CROSSBODY TOMMY HILFIGER ZIRA BEIGE","productId":"prod_VDV4dABSPtPmO","variantId":"plan_2meJ5NyFdS1Ec"},
 {"title":"MOCHILA STITCH","productId":"prod_VLDxMKRWphJjs","variantId":"plan_ripq8WYakK9vv"},
 {"productId":"prod_VmEvMx8yAOX2T","variantId":"plan_m6CY7HVxZrUCJ","title":"CREMA TAURO"},
 {"title":"Crossbody Tommy Hilfiger Mimi Greige Sign","productId":"prod_VnGl8apauUcmE","variantId":"plan_JIx8zoC4DiYXP"},
 {"title":"CARTERA TOMMY HILFIGER KHANI TONAL","productId":"prod_VWby8t5ZMQEvt","variantId":"plan_Sethtqos6tJi2"},
 {"title":"VICTORIA'S SECRET PANTY COTTON-LACE THONG ROSE – TALLE L","productId":"prod_VWPIlinupL0JE","variantId":"plan_SPdWIY0fLo3Hf"},
 {"title":"Crossbody Tommy Hilfiger Joy Balck","productId":"prod_w8GwDT0TNTnbF","variantId":"plan_BEkoZqyaB3bvJ"},
 {"title":"CROSSBODY TOMMY HILFIGER AZURA","productId":"prod_WANBGJe2DP9dj","variantId":"plan_SZALUsiELBqBs"},
 {"title":"VICTORIA'S SECRET COTTON THONG BLACK MONOGRAM WHITE – TALLE XL","productId":"prod_wbtcOw5J5pj0Y","variantId":"plan_1NBeWunawVY8m"},
 {"title":"VICTORIA'S SECRET PANTY LACE THONG ROSE – TALLE L","productId":"prod_WKMNrOlukG8I5","variantId":"plan_dtdtirLBl30do"},
 {"title":"VICTORIA'S SECRET COTTON THONG PRINT – TALLE XL","productId":"prod_XA1pZKP4At70K","variantId":"plan_ZydCa68XVeKxV"},
 {"title":"VICTORIA'S SECRET VS PANTY COTTON THONG BLACK AND ROSE – TALLE L","productId":"prod_XHjxI42xCivEb","variantId":"plan_rarUdXFDh9kPd"},
 {"productId":"prod_XPK2p0jE9DAIz","variantId":"plan_oUaBY2xQKaDfP","title":"CREMA CAPRICORNIO"},
 {"title":"Crossbag P/Celular Disney Hello Kitty Nature","productId":"prod_XyDukxe9fVr1i","variantId":"plan_2b1VyB6aAwDF8"},
 {"title":"EYE BLOOM BEAUTY CREATIONS","productId":"prod_y8zqDzTq2JDk7","variantId":"plan_O6k0iWW8abgBm"},
 {"title":"CARTERA TOMMY HILFIGER","productId":"prod_YfowMg4qRoXIS","variantId":"plan_B7SoOXE9dC2Pj"},
 {"title":"SET PULSERA CON CHARM MARIPOSA + ARITOS MARIPOSA GOLD&SILVER","productId":"prod_yHjTvE8nusyQd","variantId":"plan_xGS1qU6UEQeFC"},
 {"title":"VICTORIA'S SECRET COTTON THONG AZUL – TALLE M","productId":"prod_z0ecaQb8STHws","variantId":"plan_aNcPXfI1IWZWP"},
 {"title":"VICTORIA'S SECRET COTTON THONG BLANCA – TALLE M","productId":"prod_zd2L17SrN3Z8F","variantId":"plan_BhpF7U53AB1hI"},
 {"title":"CARTERA TOMMY HILFIGER ORIS TONAL","productId":"prod_zFGkHatNUwqab","variantId":"plan_iLUQlp1nNOgol"},
 {"title":"VICTORIA'S SECRET COTTON THONG BLANCA – TALLE XL","productId":"prod_zGsxh9dgytH4w","variantId":"plan_f8WZT3miANXcr"},
 {"title":"VICTORIA'S SECRET COTTON THONG BLANCA – TALLE L","productId":"prod_zi6eWXrDlTcU7","variantId":"plan_DwkzzEVrvneoX"},
]
/** Exact physical pairs: the approved commercial catalogue plus the legacy
 * explicit allowlist and independently audited retired pairs. A malformed
 * source never grants new physical access. This is not the public storefront. */
export async function leerMapaFisicoActual(env:Env=process.env,db?:DB):Promise<PhysicalProduct[]|null>{
 const base=leerMapaFisico(env.SOCIAS_WHOP_PRODUCTOS_FISICOS)
 if(env.SOCIAS_WHOP_PRODUCTOS_FISICOS&&!base)return null
 let mirror:PhysicalProduct[]=[]
 try{
  const r=await (db??createAdminClient()).from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
  const parsed=r.error?null:mirrorSnapshot(r.data)
  if(parsed?.publico.estado==='lista'&&Array.isArray(r.data?.items)){
   const rows=r.data.items as {productId:string;variantId:string;title:string}[]
   if(!rows.some(x=>esProductoInternoWhop(x.productId)))mirror=rows.map(x=>({productId:x.productId,variantId:x.variantId,title:x.title}))
  }
 }catch{/* exact explicit allowlist remains safe, unknown payments stay unclassified */}
 // Keep the existing live/configured-primary gate. A retired pair is not a
 // substitute for a valid merchant configuration/catalogue.
 if(!(base?.length||mirror.length))return null
 if(PARES_FISICOS_HISTORICOS.length>300||new Set(PARES_FISICOS_HISTORICOS.map(x=>x.variantId)).size!==PARES_FISICOS_HISTORICOS.length||PARES_FISICOS_HISTORICOS.some(x=>esProductoInternoWhop(x.productId)||!/^prod_[a-zA-Z0-9]{1,80}$/.test(x.productId)||!/^plan_[a-zA-Z0-9]{1,80}$/.test(x.variantId)))return null
 const porVariante=new Map<string,PhysicalProduct>()
 // The current verified mirror wins display metadata when the exact identity
 // is present again. A variant reused by another product fails closed.
 for(const item of [...PARES_FISICOS_HISTORICOS,...(base??[]),...mirror]){
  const prev=porVariante.get(item.variantId)
  if(prev&&prev.productId!==item.productId)return null
  porVariante.set(item.variantId,item)
 }
 return porVariante.size>0&&porVariante.size<=300?[...porVariante.values()]:null
}
async function leerPagosPrueba():Promise<Set<string>|null>{
 try{
  const r=await createAdminClient().from('reto_whop_sales_imports').select('payment_id').eq('is_test',true).limit(101)
  if(r.error||!Array.isArray(r.data)||r.data.length>100||!r.data.every(x=>x&&typeof x.payment_id==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(x.payment_id)))return null
  return new Set(r.data.map(x=>x.payment_id as string))
}catch{return null}
}
const result=(estado:Estado,pedidos:OrderDto[]=[],sinClasificar=0,pruebasOmitidas=0):Resultado=>({estado,pedidos,sinClasificar,pruebasOmitidas,consultadoEn:new Date().toISOString()})
export async function leerPedidosWhop(env:Env=process.env,transporte:typeof fetch=fetch,ahora=new Date()):Promise<Resultado>{
 if(!pedidosWhopHabilitados(env))return result('deshabilitado')
 const mapa=await leerMapaFisicoActual(env)
 if(!mapa)return result('sin_configurar')
 try {
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return result('sin_permiso')
  const since=new Date(ahora.getTime()-7*86400000).toISOString(),until=ahora.toISOString()
  const deadline=AbortSignal.timeout(30000),ids=new Set<string>(),cursors=new Set<string>(),pedidos:OrderDto[]=[]
  let cursor:string|null=null,unknown=0,pruebas=0,total:number|null=null
  const testPayments=await leerPagosPrueba()
  if(!testPayments)return result('incompleto')
  for(let n=0;n<12;n++){
   const url=new URL('https://api.whop.com/api/v1/payments')
   for(const [k,v] of Object.entries({account_id:WHOP_EXPECTED_BUSINESS,mode:'account_sales',status:'paid',created_after:since,created_before:until,order:'created_at',direction:'desc',first:'5',include_total_count:'true'}))url.searchParams.set(k,v)
   if(cursor)url.searchParams.set('after',cursor)
   const r=await transporte(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':'2026-11-30',Accept:'application/json'}})
   if(!r.ok){void r.body?.cancel().catch(()=>{});return result(r.status===401||r.status===403?'sin_permiso':'error')}
   const f=await leerAcotado(r) as {data?:unknown;page_info?:{has_next_page?:boolean;end_cursor?:unknown;total_count?:unknown;total_count_capped?:unknown}}
   if(!f||!Array.isArray(f.data)||f.data.length>5||typeof f.page_info?.has_next_page!=='boolean')return result('incompleto')
   const page=f.page_info
   if(page.total_count_capped===false&&typeof page.total_count==='number'&&Number.isSafeInteger(page.total_count)&&page.total_count>=0){ if(total!==null&&total!==page.total_count||page.total_count>60)return result('incompleto');total=page.total_count }
   for(const raw of f.data){
    if(!raw||typeof raw!=='object'||raw.account_id!==WHOP_EXPECTED_BUSINESS||typeof raw.id!=='string'||!/^pay_[A-Za-z0-9]{1,80}$/.test(raw.id)||ids.has(raw.id))return result('incompleto')
    ids.add(raw.id)
    if(esPagoInternoWhop(raw,mapa,testPayments)){pruebas++;continue}
    const dto=proyectarPedidoWhop(raw,mapa)
    if(dto)pedidos.push(dto);else unknown++
   }
   if(!page.has_next_page)return total!==null&&total!==ids.size?result('incompleto'):result('lista',pedidos,unknown,pruebas)
   if(typeof page.end_cursor!=='string'||page.end_cursor.length>512||!page.end_cursor||/[\x00-\x1f]/.test(page.end_cursor)||cursors.has(page.end_cursor)||f.data.length===0)return result('incompleto')
   cursor=page.end_cursor;cursors.add(cursor)
  }
  return result('incompleto')
 }catch{return result('error')}
}

/** Exact fixed-account GET; it is the only provider check used to record a
 * manual status, and never changes or creates a provider operation. */
export async function leerPedidoWhopPorId(paymentId:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<{estado:'lista';pedido:OrderDto}|{estado:'deshabilitado'|'sin_configurar'|'sin_permiso'|'no_comprobado'|'error'}>{
 if(!pedidosWhopHabilitados(env))return {estado:'deshabilitado'}
 if(!/^pay_[A-Za-z0-9]{1,80}$/.test(paymentId))return {estado:'no_comprobado'}
 const mapa=await leerMapaFisicoActual(env)
 if(!mapa)return {estado:'sin_configurar'}
 try{
  const identidad=await comprobarConexionWhop(env,transporte)
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return {estado:'sin_permiso'}
  const r=await transporte('https://api.whop.com/api/v1/payments/'+paymentId,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':'2026-11-30',Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return {estado:r.status===401||r.status===403?'sin_permiso':r.status===404?'no_comprobado':'error'}}
  const raw=await leerAcotado(r)
  const testPayments=await leerPagosPrueba()
  if(!testPayments)return {estado:'error'}
  if(esPagoInternoWhop(raw,mapa,testPayments))return {estado:'no_comprobado'}
  const p=proyectarPedidoWhop(raw,mapa,true)
  return p?.paymentId===paymentId?{estado:'lista',pedido:p}:{estado:'no_comprobado'}
 }catch{return {estado:'error'}}
}
