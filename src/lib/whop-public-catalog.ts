import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {whopFotoPublica} from './whop-photo'
import type {InventoryRow,InventoryResult} from './whop-inventory'
export const WHOP_MIRROR_KEY='mujerblack'
export const WHOP_MIRROR_MAX=160
export const WHOP_MIRROR_TTL=48*60*60*1000
const RETO_INTERNAL_PRODUCT_IDS=new Set(['prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg'])
const PROD=/^prod_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/,PRICE=/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2}0{0,4})?$/
const textSafe=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=160&&s.trim()===s&&!/[\u0000-\u001f\u007f-\u009f]/.test(s)
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
// Approved source-referenced square photos for exact immutable provider product/variant pairs only.
// Prefer these for consistent public framing without altering the native private photo.
const FOTOS_CATALOGO=[
 // Reto Diciembre: original photographs of individually verified celeste rows.
 {productId:'prod_y8zqDzTq2JDk7',variantId:'plan_O6k0iWW8abgBm',path:'/catalogo/mujerblack/reto-2026-row-461-eye-bloom-beauty-creations-flor.webp'},
 {productId:'prod_1Yp3O7PDzBqNV',variantId:'plan_xAWNzeWcgWbfA',path:'/catalogo/mujerblack/reto-2026-row-462-floral-bloom-blush-beauty-creations-flor.webp'},
 {productId:'prod_kjjWuUdS3AByX',variantId:'plan_OnaW4RIX5wK6v',path:'/catalogo/mujerblack/prod_kjjWuUdS3AByX-marfil-final.webp',anterior:'/catalogo/mujerblack/reto-2026-row-55-studio.webp'},
 {productId:'prod_gmFo2RWQsF9XG',variantId:'plan_pJMsx5X59te0E',path:'/catalogo/mujerblack/prod_gmFo2RWQsF9XG-marfil-final.webp',anterior:'/catalogo/mujerblack/reto-2026-row-78-studio.webp'},
 {productId:'prod_WANBGJe2DP9dj',variantId:'plan_SZALUsiELBqBs',path:'/catalogo/mujerblack/prod_WANBGJe2DP9dj-marfil-final.webp',anterior:'/catalogo/mujerblack/reto-2026-row-349-studio.webp'},
 {productId:'prod_2CQtAH9A4XXMC',variantId:'plan_MIANvahP2YbqG',path:'/catalogo/mujerblack/reto-2026-row-356-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-356-studio.webp'},
 {productId:'prod_hvatVIaJR0cR3',variantId:'plan_bjtFBmzbKMR54',path:'/catalogo/mujerblack/reto-2026-row-357-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-357-studio.webp'},
 {productId:'prod_T1Bwy3lChwXbs',variantId:'plan_kGVzv8suPvy51',path:'/catalogo/mujerblack/reto-2026-row-358-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-358-studio.webp'},
 {productId:'prod_yHjTvE8nusyQd',variantId:'plan_xGS1qU6UEQeFC',path:'/catalogo/mujerblack/reto-2026-row-359-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-359-studio.webp'},
 {productId:'prod_6cS0CkoDlpL9V',variantId:'plan_gdNxCG6JIMXLs',path:'/catalogo/mujerblack/reto-2026-row-360-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-360-studio.webp'},
 {productId:'prod_bYJEaZbZkhJg7',variantId:'plan_BHLV2zK4q6MWD',path:'/catalogo/mujerblack/reto-2026-row-378-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-378-studio.webp'},
 {productId:'prod_JdIGT9fXZUnqv',variantId:'plan_h8zGUQgtnb0RM',path:'/catalogo/mujerblack/reto-2026-row-381-editorial.webp',anterior:'/catalogo/mujerblack/reto-2026-row-381-studio.webp'},
 {productId:'prod_sMOtaMLixgcJ9',variantId:'plan_GJIGDQGIqEt8R',path:'/catalogo/mujerblack/reto-2026-row-391-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-391-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-391-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-391-flor-v2.webp'},
 {productId:'prod_nsVS5OVKA0OxR',variantId:'plan_jsd6TbkP5b22v',path:'/catalogo/mujerblack/reto-2026-row-393-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-393-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-393-editorial.webp'},
 {productId:'prod_bGVXvMdXS1CDu',variantId:'plan_4Epp37kbVnti6',path:'/catalogo/mujerblack/reto-2026-row-396-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-396-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-396-editorial.webp'},
 {productId:'prod_QsCghz7akJ2b5',variantId:'plan_medVpUAYYgl0T',path:'/catalogo/mujerblack/reto-2026-row-397-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-397-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-397-editorial.webp'},
 {productId:'prod_guf3sAd1iQPUy',variantId:'plan_EW9K2vZHi2Sgl',path:'/catalogo/mujerblack/reto-2026-row-400-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-400-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-400-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-400-flor-v2.webp'},
 {productId:'prod_5xdpmdb0LGK0k',variantId:'plan_zYxKk8x2RWLZo',path:'/catalogo/mujerblack/reto-2026-row-402-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-402-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-402-editorial.webp'},
 {productId:'prod_IbxPx4aib5Eov',variantId:'plan_VxDMRaCsNXXXn',path:'/catalogo/mujerblack/reto-2026-row-403-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-403-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-403-editorial.webp'},
 {productId:'prod_oDdf8QZR6qGtq',variantId:'plan_joonLoP8Jgs1O',path:'/catalogo/mujerblack/reto-2026-row-404-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-404-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-404-editorial.webp'},
 {productId:'prod_iodKVWI5I7k4t',variantId:'plan_NVV7FqVxoHce2',path:'/catalogo/mujerblack/reto-2026-row-405-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-405-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-405-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-405-flor-v2.webp'},
 {productId:'prod_M2OH7LqigzH8Q',variantId:'plan_jDS2F6ubV9z2T',path:'/catalogo/mujerblack/reto-2026-row-406-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-406-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-406-editorial.webp'},
 {productId:'prod_Q5JzuGWtV5tzE',variantId:'plan_ye1BiauhvKEON',path:'/catalogo/mujerblack/reto-2026-row-412-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-412-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-412-editorial.webp'},
 {productId:'prod_z0ecaQb8STHws',variantId:'plan_aNcPXfI1IWZWP',path:'/catalogo/mujerblack/reto-2026-row-418-flor-v5.webp',anterior:'/catalogo/mujerblack/reto-2026-row-418-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-418-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-418-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-418-flor-v3.webp',anterior5:'/catalogo/mujerblack/reto-2026-row-418-flor-v4.webp'},
 {productId:'prod_3IBM9iEDeejwi',variantId:'plan_SMV2m0J1mbsjK',path:'/catalogo/mujerblack/reto-2026-row-419-flor-v5.webp',anterior:'/catalogo/mujerblack/reto-2026-row-419-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-419-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-419-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-419-flor-v3.webp',anterior5:'/catalogo/mujerblack/reto-2026-row-419-flor-v4.webp'},
 {productId:'prod_wbtcOw5J5pj0Y',variantId:'plan_1NBeWunawVY8m',path:'/catalogo/mujerblack/reto-2026-row-422-flor-v2.webp',anterior:'/catalogo/mujerblack/reto-2026-row-422-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-422-editorial.webp'},
 {productId:'prod_zd2L17SrN3Z8F',variantId:'plan_BhpF7U53AB1hI',path:'/catalogo/mujerblack/reto-2026-row-425-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-425-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-425-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-425-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-425-flor-v3.webp'},
 {productId:'prod_zi6eWXrDlTcU7',variantId:'plan_DwkzzEVrvneoX',path:'/catalogo/mujerblack/reto-2026-row-426-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-426-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-426-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-426-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-426-flor-v3.webp'},
 {productId:'prod_zGsxh9dgytH4w',variantId:'plan_f8WZT3miANXcr',path:'/catalogo/mujerblack/reto-2026-row-427-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-427-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-427-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-427-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-427-flor-v3.webp'},
 {productId:'prod_eff1x8h7SQ5AF',variantId:'plan_KEgFTcfrKyACh',path:'/catalogo/mujerblack/reto-2026-row-435-flor-v5.webp',anterior:'/catalogo/mujerblack/reto-2026-row-435-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-435-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-435-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-435-flor-v3.webp',anterior5:'/catalogo/mujerblack/reto-2026-row-435-flor-v4.webp'},
 {productId:'prod_46d2o7Cf2Qhpc',variantId:'plan_eHzxIhuIQcz23',path:'/catalogo/mujerblack/reto-2026-row-436-flor-v5.webp',anterior:'/catalogo/mujerblack/reto-2026-row-436-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-436-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-436-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-436-flor-v3.webp',anterior5:'/catalogo/mujerblack/reto-2026-row-436-flor-v4.webp'},
 {productId:'prod_1p7X3si3IszGe',variantId:'plan_7H6YExBjjf06B',path:'/catalogo/mujerblack/reto-2026-row-440-flor-v3.webp',anterior:'/catalogo/mujerblack/reto-2026-row-440-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-440-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-440-flor-v2.webp'},
 {productId:'prod_VWPIlinupL0JE',variantId:'plan_SPdWIY0fLo3Hf',path:'/catalogo/mujerblack/reto-2026-row-442-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-442-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-442-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-442-flor-v2.webp'},
 {productId:'prod_WKMNrOlukG8I5',variantId:'plan_dtdtirLBl30do',path:'/catalogo/mujerblack/reto-2026-row-447-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-447-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-447-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-447-flor-v2.webp'},
 {productId:'prod_AZWGxFBPSoZXk',variantId:'plan_D00AFesxmXtiu',path:'/catalogo/mujerblack/reto-2026-row-448-flor-v5.webp',anterior:'/catalogo/mujerblack/reto-2026-row-448-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-448-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-448-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-448-flor-v3.webp'},
 {productId:'prod_rhTVj6lsEJ2xr',variantId:'plan_k5tfcklX43uFL',path:'/catalogo/mujerblack/reto-2026-row-453-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-453-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-453-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-453-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-453-flor-v3.webp'},
 {productId:'prod_XHjxI42xCivEb',variantId:'plan_rarUdXFDh9kPd',path:'/catalogo/mujerblack/reto-2026-row-454-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-454-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-454-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-454-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-454-flor-v3.webp'},
 {productId:'prod_g33Q6pmTyDh9j',variantId:'plan_ieMUMcsYKzBbC',path:'/catalogo/mujerblack/reto-2026-row-455-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-455-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-455-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-455-flor-v2.webp',anterior4:'/catalogo/mujerblack/reto-2026-row-455-flor-v3.webp'},
 {productId:'prod_uoisTJxvZfWhZ',variantId:'plan_WCrSQZ9h8Y4x4',path:'/catalogo/mujerblack/reto-2026-row-456-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-456-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-456-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-456-flor-v2.webp'},
 {productId:'prod_pgLdtS43h2a1v',variantId:'plan_NIoqfP5gQ1nL8',path:'/catalogo/mujerblack/reto-2026-row-458-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-458-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-458-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-458-flor-v2.webp'},
 {productId:'prod_cWUnqouK4dkka',variantId:'plan_NQ8Twtem8CWFw',path:'/catalogo/mujerblack/reto-2026-row-459-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-459-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-459-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-459-flor-v2.webp'},
 {productId:'prod_XA1pZKP4At70K',variantId:'plan_ZydCa68XVeKxV',path:'/catalogo/mujerblack/reto-2026-row-460-flor-v4.webp',anterior:'/catalogo/mujerblack/reto-2026-row-460-studio.webp',anterior2:'/catalogo/mujerblack/reto-2026-row-460-editorial.webp',anterior3:'/catalogo/mujerblack/reto-2026-row-460-flor-v2.webp'},
 // Exact Whop pairs with verified studio framing and original supplier images.
 {productId:'prod_K6YgNvmZt8nRT',variantId:'plan_HrGKWQsNkYkju',path:'/catalogo/mujerblack/reto-2026-row-366-editorial.webp',anterior:'/catalogo/mujerblack/prod_K6YgNvmZt8nRT-studio.webp'},
 {productId:'prod_5bnQAP4B2but4',variantId:'plan_4k5CvSISqRllu',path:'/catalogo/mujerblack/reto-2026-row-367-editorial.webp',anterior:'/catalogo/mujerblack/prod_5bnQAP4B2but4-studio.webp'},
 {productId:'prod_XPK2p0jE9DAIz',variantId:'plan_oUaBY2xQKaDfP',path:'/catalogo/mujerblack/reto-2026-row-368-editorial.webp',anterior:'/catalogo/mujerblack/prod_XPK2p0jE9DAIz-studio.webp'},
 {productId:'prod_nAQsdO0aAeaA1',variantId:'plan_OinBvJXckMxG9',path:'/catalogo/mujerblack/reto-2026-row-369-editorial.webp',anterior:'/catalogo/mujerblack/prod_nAQsdO0aAeaA1-studio.webp'},
 {productId:'prod_B4OWYoBCndpHW',variantId:'plan_zRCQWc8YsWsF0',path:'/catalogo/mujerblack/reto-2026-row-370-editorial.webp',anterior:'/catalogo/mujerblack/prod_B4OWYoBCndpHW-studio.webp'},
 {productId:'prod_upmXh8pJIl6vy',variantId:'plan_watWNA0gmHdKi',path:'/catalogo/mujerblack/reto-2026-row-371-editorial.webp',anterior:'/catalogo/mujerblack/prod_upmXh8pJIl6vy-studio.webp'},
 {productId:'prod_8DkOtpbnl5Orw',variantId:'plan_Rd0iP8PksJM1D',path:'/catalogo/mujerblack/reto-2026-row-372-editorial.webp',anterior:'/catalogo/mujerblack/prod_8DkOtpbnl5Orw-studio.webp'},
 {productId:'prod_9nJECFNxdepIb',variantId:'plan_BtqgmmYPvnN27',path:'/catalogo/mujerblack/reto-2026-row-373-editorial.webp',anterior:'/catalogo/mujerblack/prod_9nJECFNxdepIb-studio.webp'},
 {productId:'prod_4AHCxftfPkvA4',variantId:'plan_xzjAVMuBULtrt',path:'/catalogo/mujerblack/reto-2026-row-374-editorial.webp',anterior:'/catalogo/mujerblack/prod_4AHCxftfPkvA4-studio.webp'},
 {productId:'prod_VmEvMx8yAOX2T',variantId:'plan_m6CY7HVxZrUCJ',path:'/catalogo/mujerblack/reto-2026-row-375-editorial.webp',anterior:'/catalogo/mujerblack/prod_VmEvMx8yAOX2T-studio.webp'},
 {productId:'prod_rsFJv3E9sw11D',variantId:'plan_FUwgDWnibJgZO',path:'/catalogo/mujerblack/reto-2026-row-376-editorial.webp',anterior:'/catalogo/mujerblack/prod_rsFJv3E9sw11D-studio.webp'},
 {productId:'prod_VLDxMKRWphJjs',variantId:'plan_ripq8WYakK9vv',path:'/catalogo/mujerblack/prod_VLDxMKRWphJjs-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_VLDxMKRWphJjs-studio.webp'},
 {productId:'prod_FHw7wCcvJs7x0',variantId:'plan_Ry056RiokQmLr',path:'/catalogo/mujerblack/prod_FHw7wCcvJs7x0-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_FHw7wCcvJs7x0-studio.webp'},
 {productId:'prod_MOryfuL1Ym7Aq',variantId:'plan_UVhh3V8ZVBwsx',path:'/catalogo/mujerblack/prod_MOryfuL1Ym7Aq-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_MOryfuL1Ym7Aq-studio.webp'},
 {productId:'prod_peYALYAxnBIj6',variantId:'plan_tLGApQF6sbl3Z',path:'/catalogo/mujerblack/prod_peYALYAxnBIj6-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_peYALYAxnBIj6-studio.webp'},
 {productId:'prod_NYl8XPzw4WBjv',variantId:'plan_femiHB6w89DHg',path:'/catalogo/mujerblack/prod_NYl8XPzw4WBjv-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_NYl8XPzw4WBjv-studio.webp'},
 {productId:'prod_XyDukxe9fVr1i',variantId:'plan_2b1VyB6aAwDF8',path:'/catalogo/mujerblack/prod_XyDukxe9fVr1i-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_XyDukxe9fVr1i-studio.webp'},
 {productId:'prod_MJ8mobjJmMrlP',variantId:'plan_VrEzzVGJ0GFjE',path:'/catalogo/mujerblack/prod_MJ8mobjJmMrlP-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_MJ8mobjJmMrlP-studio.webp'},
 {productId:'prod_DOSoxXkdmnmfb',variantId:'plan_Ns5usWaWIUs1M',path:'/catalogo/mujerblack/prod_DOSoxXkdmnmfb-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_DOSoxXkdmnmfb-studio.webp'},
 {productId:'prod_MbtqJ1ZoHQqIb',variantId:'plan_jNglGcwm8bCLz',path:'/catalogo/mujerblack/prod_MbtqJ1ZoHQqIb-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_MbtqJ1ZoHQqIb-studio.webp'},
 {productId:'prod_j01YQUN4CK0hy',variantId:'plan_AGLFV950IKSax',path:'/catalogo/mujerblack/prod_j01YQUN4CK0hy-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_j01YQUN4CK0hy-studio.webp'},
 {productId:'prod_22KCYOVJfsRsh',variantId:'plan_dcFg9WAvugSCI',path:'/catalogo/mujerblack/prod_22KCYOVJfsRsh-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_22KCYOVJfsRsh-studio.webp'},
 {productId:'prod_P0iHcnPR8MSvo',variantId:'plan_UMSakQkKOW5gf',path:'/catalogo/mujerblack/prod_P0iHcnPR8MSvo-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_P0iHcnPR8MSvo-studio.webp'},
 {productId:'prod_Kf4HE0wEY5iJE',variantId:'plan_86tQ3757s6XAM',path:'/catalogo/mujerblack/prod_Kf4HE0wEY5iJE-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_Kf4HE0wEY5iJE-studio.webp'},
 {productId:'prod_RzAGbzZ9528tG',variantId:'plan_U6UEWLgvTDMxS',path:'/catalogo/mujerblack/prod_RzAGbzZ9528tG-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_RzAGbzZ9528tG-studio.webp'},
 {productId:'prod_nmq7d8Qr6hs8F',variantId:'plan_skHByLN85qUK1',path:'/catalogo/mujerblack/prod_nmq7d8Qr6hs8F-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_nmq7d8Qr6hs8F-studio.webp'},
 {productId:'prod_EjlbXloeVkei8',variantId:'plan_lwmRpi6OdnmgX',path:'/catalogo/mujerblack/prod_EjlbXloeVkei8-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_EjlbXloeVkei8-studio.webp'},
 {productId:'prod_VDV4dABSPtPmO',variantId:'plan_2meJ5NyFdS1Ec',path:'/catalogo/mujerblack/prod_VDV4dABSPtPmO-marfil-final.webp',anterior:'/catalogo/mujerblack/prod_VDV4dABSPtPmO-studio.webp'},
 {productId:'prod_s8pFd6vkXTbmr',variantId:'plan_gfrCfbuAep2ss',path:'/catalogo/mujerblack/6290360593135-honor-glory-editorial.webp',anterior:'/catalogo/mujerblack/6290360593135-honor-glory-studio.webp'},
 {productId:'prod_2e60K7Xp3PBXR',variantId:'plan_vVByFxIFVQJm7',path:'/catalogo/mujerblack/6291107456041-fakhar-editorial.webp',anterior:'/catalogo/mujerblack/6291107456041-fakhar-studio.webp'},
 {productId:'prod_Doj8EOR4H9stb',variantId:'plan_Fv6rNW3jXysKn',path:'/catalogo/mujerblack/6290360598352-kingdom-woman-editorial.webp',anterior:'/catalogo/mujerblack/6290360598352-kingdom-woman-studio.webp'},
 {productId:'prod_OU4tFQW2tVVOS',variantId:'plan_etanIIIyZpiRo',path:'/catalogo/mujerblack/6290171002338-afnan-9pm-editorial.webp',anterior:'/catalogo/mujerblack/6290171002338-afnan-9pm-studio.webp'},
 {productId:'prod_ldclpQ2ngjRXK',variantId:'plan_0ECHR9mBoU3BC',path:'/catalogo/mujerblack/guess-milano-studio.webp'},
 {productId:'prod_gNk5xIXbpV46S',variantId:'plan_iIJZqEJATGjgO',path:'/catalogo/mujerblack/guess-nightfall-studio.webp'},
 // Original product photos recovered from the owner inventory, paired with the exact existing visible ARS plans.
 {productId:'prod_rtrCmQglqxH4H',variantId:'plan_sqU2A2uZG6INp',path:'/catalogo/mujerblack/guess-monedero-black-studio.webp',anterior:'/catalogo/mujerblack/guess-monedero-black-fuente.webp'},
 {productId:'prod_jLBWm6HMGl1LY',variantId:'plan_MGuX1qqxmDBDq',path:'/catalogo/mujerblack/reto-2026-row-354-editorial.webp',anterior:'/catalogo/mujerblack/guess-set-lock-charms-studio.webp',anterior2:'/catalogo/mujerblack/guess-set-lock-charms-fuente.webp'},
 {productId:'prod_Up17Et2IQMYHo',variantId:'plan_R4NYi7auPyPnh',path:'/catalogo/mujerblack/tommy-navy-rose-intense-studio.webp',anterior:'/catalogo/mujerblack/tommy-navy-rose-intense-fuente.webp'},
 {productId:'prod_sK0B6IOARFmnY',variantId:'plan_RuaPk2YthRhob',path:'/catalogo/mujerblack/reto-2026-row-355-editorial.webp',anterior:'/catalogo/mujerblack/guess-set-white-hearts-studio.webp',anterior2:'/catalogo/mujerblack/guess-set-white-hearts-fuente.webp'},
 {productId:'prod_qM1TuTJKtgrai',variantId:'plan_vNjOyMNLtvSIv',path:'/catalogo/mujerblack/667559211358-vs-floral-white-l-flor-v2.webp',anterior:'/catalogo/mujerblack/667559211358-vs-floral-white-l-fuente.webp',anterior2:'/catalogo/mujerblack/667559211358-vs-floral-white-l-studio.webp'},
 {productId:'prod_JFQPZqWj27ENC',variantId:'plan_mlZf91JFlI8PV',path:'/catalogo/mujerblack/667559208426-vs-cotton-lace-black-l-flor-v2.webp',anterior:'/catalogo/mujerblack/667559208426-vs-cotton-lace-black-l-fuente.webp',anterior2:'/catalogo/mujerblack/667559208426-vs-cotton-lace-black-l-studio.webp'},
 {productId:'prod_GN9Uy6SkF8VCl',variantId:'plan_cZINAGp7cgVL6',path:'/catalogo/mujerblack/vs-cotton-lace-purple-m-flor-v2.webp',anterior:'/catalogo/mujerblack/vs-cotton-lace-purple-m-fuente.webp',anterior2:'/catalogo/mujerblack/vs-cotton-lace-purple-m-studio.webp'},
 {productId:'prod_qO7vMGcgH1KKG',variantId:'plan_ggzTnVyfJscAZ',path:'/catalogo/mujerblack/667560232069-vs-lace-lines-white-l-flor-v2.webp',anterior:'/catalogo/mujerblack/667560232069-vs-lace-lines-white-l-fuente.webp',anterior2:'/catalogo/mujerblack/667560232069-vs-lace-lines-white-l-studio.webp'},
 {productId:'prod_FgZitY5ZxNjv0',variantId:'plan_beXPZh5nY2F1D',path:'/catalogo/mujerblack/667559401469-vs-thongless-deep-green-l-flor-v2.webp',anterior:'/catalogo/mujerblack/667559401469-vs-thongless-deep-green-l-fuente.webp',anterior2:'/catalogo/mujerblack/667559401469-vs-thongless-deep-green-l-studio.webp'},
 // Original stock-sheet photos for UPC 211552692 (backpack, not Minnie crossbody)
 // and 400278986660 (KHAKI Tonal; provider title reads KHANI).
 {productId:'prod_i2oGaNFqsHrCX',variantId:'plan_3RuGlGC9WzlV8',path:'/catalogo/mujerblack/211552692-minnie-mochila-studio.webp',anterior:'/catalogo/mujerblack/211552692-minnie-mochila-fuente.webp'},
 {productId:'prod_VWby8t5ZMQEvt',variantId:'plan_Sethtqos6tJi2',path:'/catalogo/mujerblack/400278986660-khaki-tonal-studio.webp',anterior:'/catalogo/mujerblack/400278986660-khaki-tonal-fuente.webp'},
 // Exact inventory UPC 810131231149 confirmed on Five Below item 9120231's package barcode.
 {productId:'prod_CoxsvFBRzl9uy',variantId:'plan_eVWaCMIfud4VE',path:'/catalogo/mujerblack/810131231149-complete-eye-essentials-studio.webp',anterior:'/catalogo/mujerblack/810131231149-complete-eye-essentials-fuente.webp'},
 {productId:'prod_eeuUeoVOKAiEu',variantId:'plan_j2uxnLCwK8EVd',path:'/catalogo/mujerblack/400289522215-bebe-black-refinada.webp'},
 {productId:'prod_aBT6k6SN3eUv0',variantId:'plan_p3IVuCCRLfNxb',path:'/catalogo/mujerblack/192877938255-mk-jet-set-marron-refinada.webp'},
 {productId:'prod_4wJZ6zC8BE7Kb',variantId:'plan_HJDEnjyiCyJSy',path:'/catalogo/mujerblack/400282769341-guess-rodney-refinada.webp'},
 {productId:'prod_JqRcf4sErA8At',variantId:'plan_ci0roLJszWBNb',path:'/catalogo/mujerblack/400278935755-tommy-jackie-bw-refinada.webp'},
 {productId:'prod_C0kIn8PxBwH0V',variantId:'plan_pY5yNeaZ54HoC',path:'/catalogo/mujerblack/400280314024-tommy-brielle-black-noir-refinada.webp'},
 {productId:'prod_jsrz5U2sCxbsn',variantId:'plan_CBKXmC8t3G5Do',path:'/catalogo/mujerblack/810131235635-discovery-studio.webp',anterior:'/catalogo/mujerblack/810131235635-discovery-fuente.webp'},
 {productId:'prod_qK1hcfpZDU2p4',variantId:'plan_HvbQBQkllklHe',path:'/catalogo/mujerblack/810131231125-hydrating-studio.webp',anterior:'/catalogo/mujerblack/810131231125-hydrating-fuente.webp'},
 {productId:'prod_T88bIDCtOEQZ9',variantId:'plan_QBFQwUwHSoky8',path:'/catalogo/mujerblack/810131231224-mascara-refinada.webp'},
 {productId:'prod_LrwFsBmwE0u4o',variantId:'plan_aSseHNoYDEE1f',path:'/catalogo/mujerblack/810131234195-plumping-refinada.webp'},
 {productId:'prod_dAUyfAZrTtZhd',variantId:'plan_ROTkGHb3PjJv7',path:'/catalogo/mujerblack/810131234188-ultimate-studio.webp',anterior:'/catalogo/mujerblack/810131234188-ultimate-fuente.webp'},
 {productId:'prod_4kRElOBgyluvN',variantId:'plan_8nUf9gCgRzPCl',path:'/catalogo/mujerblack/400285062586-brillo-refinada.webp'},
 {productId:'prod_KCjOgdgFVUntx',variantId:'plan_BfuIQH8dY1ZeH',path:'/catalogo/mujerblack/400287345380-aceites-refinada.webp'},
 {productId:'prod_zFGkHatNUwqab',variantId:'plan_iLUQlp1nNOgol',path:'/catalogo/mujerblack/400279010050-oris-refinada.webp'},
 {productId:'prod_JmtWLhxkuke7k',variantId:'plan_2b2eX1UaXdzIk',path:'/catalogo/mujerblack/prod_JmtWLhxkuke7k-marfil-final.webp',anterior:'/catalogo/mujerblack/400278985779-chloe-fuente.webp',anterior2:'/catalogo/mujerblack/400278985779-chloe-refinada.webp'},
 {productId:'prod_o60590xtnrkQr',variantId:'plan_iDBlGNGoryNLg',path:'/catalogo/mujerblack/prod_o60590xtnrkQr-marfil-final.webp',anterior:'/catalogo/mujerblack/400284140926-joss-fuente.webp',anterior2:'/catalogo/mujerblack/400284140926-joss-refinada.webp'},
 {productId:'prod_4R8I3XXi9SyS4',variantId:'plan_VjGQsO70eRWVp',path:'/catalogo/mujerblack/810131235642-lip-stain-refinada.webp'},
 {productId:'prod_BXXqFBZHHsCt6',variantId:'plan_M1S1FkvnV4Q6R',path:'/catalogo/mujerblack/flawless-complexion-sticks-refinada.webp'},
 {productId:'prod_CJ3s5vm0KsCRr',variantId:'plan_psM8j7IyE5QqG',path:'/catalogo/mujerblack/192317134629-mk-jet-set-negra-refinada.webp'},
 {productId:'prod_GWqv2x4FLpYbd',variantId:'plan_JAvqY4adgi7iE',path:'/catalogo/mujerblack/400285953310-julianna-black-refinada.webp'},
 {productId:'prod_HT1hZiWdhsD7P',variantId:'plan_vjasBEpUDP5bj',path:'/catalogo/mujerblack/400278985762-brielle-camel-refinada.webp'},
 {productId:'prod_rVsmyNRwDoEGB',variantId:'plan_FJNb6bA4hPOmP',path:'/catalogo/mujerblack/400279010036-elan-tonal-refinada.webp'},
 {productId:'prod_Inw7bMVQV79sb',variantId:'plan_YeOprf1ceOYAO',path:'/catalogo/mujerblack/400275792554-kiara-black-refinada.webp'},
 {productId:'prod_TfeeKEW0dMt2z',variantId:'plan_QJjoyhXypFB4l',path:'/catalogo/mujerblack/400282596862-kinley-black-refinada.webp'},
 {productId:'prod_A4jXASr8YGrnr',variantId:'plan_ti9mVOlserYYd',path:'/catalogo/mujerblack/400280314390-mimi-white-refinada.webp'},
 {productId:'prod_rZ53cccAeWhse',variantId:'plan_JKlODqykN19V6',path:'/catalogo/mujerblack/400280313829-emilia-black-refinada.webp'},
 {productId:'prod_w8GwDT0TNTnbF',variantId:'plan_BEkoZqyaB3bvJ',path:'/catalogo/mujerblack/400280314468-joy-black-refinada.webp'},
 {productId:'prod_U0XTBMAqMBNyi',variantId:'plan_oxWiH1lTwTmcW',path:'/catalogo/mujerblack/400280313072-kiara-basket-refinada.webp'},
 {productId:'prod_s9UlGMBymBCQh',variantId:'plan_ONXcXJ7AYphj9',path:'/catalogo/mujerblack/400279009689-liv-white-refinada.webp'},
 {productId:'prod_b3V8FGflPL75r',variantId:'plan_0D1ken1dKfWWJ',path:'/catalogo/mujerblack/400288083243-mckenna-bw-refinada.webp'},
 {productId:'prod_lVaSh7Oi8pbbx',variantId:'plan_l7Sg7FurftUyh',path:'/catalogo/mujerblack/400284138053-minka-refinada.webp'},
 {productId:'prod_DsQkhThpAC4jn',variantId:'plan_fWa0HdjrnuSC5',path:'/catalogo/mujerblack/400282596411-kinley-white-refinada.webp'},
 {productId:'prod_2qX3BTAOx8iM0',variantId:'plan_HefoBoBB5mtbC',path:'/catalogo/mujerblack/211620224-minnie-crossbody-white-refinada.webp'},
 {productId:'prod_IidUfriGH27p1',variantId:'plan_5ugTs8w042BUc',path:'/catalogo/mujerblack/667560377913-vs-camel-refinada.webp'},
 {productId:'prod_HJedBjXVpyWCn',variantId:'plan_wz7nclpQ8eLJY',path:'/catalogo/mujerblack/400284137100-wendy-refinada.webp'},
 {productId:'prod_l5EIJmpfGN0AP',variantId:'plan_d2NzYxdsA4JJy',path:'/catalogo/mujerblack/400280314246-amelia-black-refinada.webp'},
 {productId:'prod_UDitZMZ7NlIY9',variantId:'plan_dBRxhwZ678Hij',path:'/catalogo/mujerblack/400289826054-travel-grey-refinada.webp'},
 {productId:'prod_CL6rUdW4g1QYR',variantId:'plan_pGxW7t75heNnV',path:'/catalogo/mujerblack/400284138169-ashlyn-refinada.webp'},
 {productId:'prod_ebU8r3yVmGICD',variantId:'plan_0oKQaoGfGmvBx',path:'/catalogo/mujerblack/400280314062-bea-black-noir-refinada.webp'},
 {productId:'prod_9tabL8v5V1VSB',variantId:'plan_6gRSd3sxnRNBd',path:'/catalogo/mujerblack/400284137933-bea-white-refinada.webp'},
 {productId:'prod_tlyQ5DhBQDnES',variantId:'plan_rExrBvjb7q1GT',path:'/catalogo/mujerblack/400280312242-darby-black-refinada.webp'},
 {productId:'prod_VnGl8apauUcmE',variantId:'plan_JIx8zoC4DiYXP',path:'/catalogo/mujerblack/400282596800-mimi-greige-refinada.webp'},
 {productId:'prod_0Ixw5bRhpX4KB',variantId:'plan_iTYNNoKKrfTCo',path:'/catalogo/mujerblack/400279013587-thelma-black-refinada.webp'},
 {productId:'prod_urZ5UZXxanAaC',variantId:'plan_GtOOvp7nMKAhw',path:'/catalogo/mujerblack/400280312266-alexis-camel-refinada.webp'},
 {productId:'prod_4FlUYs4Ruvlyi',variantId:'plan_sV3CfLckeC32i',path:'/catalogo/mujerblack/400279009801-cream-bp-refinada.webp'},
 {productId:'prod_qpaNcBxqRgpTv',variantId:'plan_xeUwAkHU2XAec',path:'/catalogo/mujerblack/400280314260-elore-navy-refinada.webp'},
 {productId:'prod_TMRIqyLy6i5FF',variantId:'plan_FIdSRQ6hOcmwK',path:'/catalogo/mujerblack/667560325327-vs-black-refinada.webp'},
 {productId:'prod_TXBv4EIBSTunP',variantId:'plan_GV1wPMUHtIswv',path:'/catalogo/mujerblack/400280314109-rowan-nav-refinada.webp'},
 {productId:'prod_8qsEmbnpg1hMc',variantId:'plan_xJN5rb8hupV1e',path:'/catalogo/mujerblack/prod_8qsEmbnpg1hMc-marfil-final.webp'},
 {productId:'prod_7qYu7FWgiShMM',variantId:'plan_ENs6p6c2l7iZA',path:'/catalogo/mujerblack/prod_7qYu7FWgiShMM-marfil-final.webp',anterior:'/catalogo/mujerblack/400281647404-pink-mujer-refinada.webp'},
 {productId:'prod_6A16rXphByDMN',variantId:'plan_wmwbfXVeiSKm4',path:'/catalogo/mujerblack/400285132807-guess-shopper-black-refinada.webp'},
 {productId:'prod_Rgteqltk13R9t',variantId:'plan_4QVHGUgopRAeG',path:'/catalogo/mujerblack/400285949702-nanette-refinada.webp'},
 {productId:'prod_F9RjUgBXPeFKs',variantId:'plan_t7YxeIrLe3aSI',path:'/catalogo/mujerblack/400284137087-ruby-ii-opti-refinada.webp'}
] as const
export function fotoCatalogoPublica(raw:unknown,productId:string):string|null{
 // The old approved version remains valid for already-projected public caches;
 // current projection still chooses the reviewed source for the exact immutable pair.
 if(typeof raw==='string'&&FOTOS_CATALOGO.some(x=>x.productId===productId&&(x.path===raw||('anterior'in x&&x.anterior===raw)||('anterior2'in x&&x.anterior2===raw)||('anterior3'in x&&x.anterior3===raw)||('anterior4'in x&&x.anterior4===raw)||('anterior5'in x&&x.anterior5===raw))))return raw
 return whopFotoPublica(raw,undefined,productId)
}
export const WHOP_MIRROR_CATEGORY_LABELS={carteras:'Carteras',maquillaje:'Maquillaje',perfumes:'Perfumes','ropa-interior':'Ropa interior',otras:'Otros productos'} as const
export type WhopMirrorCategory=keyof typeof WHOP_MIRROR_CATEGORY_LABELS
export type MirrorItem={id:string;nombre:string;precioARS:string;categoria:WhopMirrorCategory;foto:'pendiente'|'disponible';fotoUrl?:string;productoUrl?:string;agotado?:boolean}
export type MirrorPrivate={productId:string;variantId:string;title:string;priceARS:string;fotoUrl?:string;productoUrl?:string;agotado?:boolean}
export type MirrorPublic={estado:'lista';productos:MirrorItem[];consultadoEn:string|null}|{estado:'error';productos:[];consultadoEn:null}
export const EMPTY_MIRROR:MirrorPublic={estado:'lista',productos:[],consultadoEn:null}
const invalid=():MirrorPublic=>({estado:'error',productos:[],consultadoEn:null})
export function mirrorId(x:unknown):x is string{return typeof x==='string'&&PROD.test(x)}
export function mirrorRevision(x:unknown):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=1&&x<1_000_000_000}
function validPrice(x:unknown):x is string{return typeof x==='string'&&PRICE.test(x)&&Number(x)>0}
export function enlaceProductoWhop(x:unknown):x is string{return typeof x==='string'&&/^https:\/\/whop\.com\/mujerblack\/[a-z0-9][a-z0-9-]{0,159}$/.test(x)}
function privateRow(x:unknown):x is MirrorPrivate{return obj(x)&&Object.keys(x).every(k=>['priceARS','productId','title','variantId','fotoUrl','productoUrl','agotado'].includes(k))&&(x.agotado===undefined||typeof x.agotado==='boolean')&&(x.fotoUrl===undefined||typeof x.fotoUrl==='string'&&typeof x.productId==='string'&&whopFotoPublica(x.fotoUrl,undefined,x.productId)===x.fotoUrl)&&(x.productoUrl===undefined||enlaceProductoWhop(x.productoUrl))&&mirrorId(x.productId)&&typeof x.variantId==='string'&&PLAN.test(x.variantId)&&textSafe(x.title)&&validPrice(x.priceARS)}
function distinct(rows:MirrorPrivate[]){return new Set(rows.map(x=>x.productId)).size===rows.length&&new Set(rows.map(x=>x.variantId)).size===rows.length}
export function parseMirrorSelection(input:unknown):{revision:number|null;ids:string[]}|null{
 if(!obj(input)||Object.keys(input).sort().join(',')!=='confirmado,ids,revision'||input.confirmado!==true||input.revision!==null&&!mirrorRevision(input.revision)||!Array.isArray(input.ids)||input.ids.length<1||input.ids.length>WHOP_MIRROR_MAX||!input.ids.every(mirrorId)||new Set(input.ids).size!==input.ids.length)return null
 return {revision:input.revision as number|null,ids:input.ids}
}
export function mirrorSelection(inventory:InventoryResult,ids:string[]):MirrorPrivate[]|null{
 if(inventory.estado!=='lista'||inventory.cuenta!==WHOP_EXPECTED_BUSINESS||!ids.length||ids.length>WHOP_MIRROR_MAX||new Set(ids).size!==ids.length)return null
 const byId=new Map(inventory.productos.map(p=>[p.productoId,p]))
 const rows=ids.map(id=>{const p=byId.get(id) as InventoryRow|undefined;return p&&p.varianteId&&p.precioARS&&!p.stockCeroInformado&&!RETO_INTERNAL_PRODUCT_IDS.has(p.productoId)&&!/^\s*(?:prueba interna|socias digitales vinculaci[oó]n)\b/i.test(p.titulo)?{productId:p.productoId,variantId:p.varianteId,title:p.titulo,priceARS:p.precioARS,...(p.fotoUrl?{fotoUrl:p.fotoUrl}:{}),...(p.productoUrl?{productoUrl:p.productoUrl}:{}),...(p.agotado===true?{agotado:true}:{})}:null})
 return rows.every(privateRow)&&distinct(rows)?rows:null
}
// Display-only corrections verified against exact product, plan and provider title.
// Original titles still remain in the private inventory/snapshot and all URLs stay intact.
const TITULOS_PUBLICOS_CORREGIDOS=[
 {productId:'prod_w8GwDT0TNTnbF',variantId:'plan_BEkoZqyaB3bvJ',original:'Crossbody Tommy Hilfiger Joy Balck',corregido:'Crossbody Tommy Hilfiger Joy Black'},
 {productId:'prod_4FlUYs4Ruvlyi',variantId:'plan_sV3CfLckeC32i',original:'Crossbody Tommy Hilgifer Cream B&P',corregido:'Crossbody Tommy Hilfiger Cream B&P'},
 {productId:'prod_0Ixw5bRhpX4KB',variantId:'plan_iTYNNoKKrfTCo',original:'Crossbody Tommy Hilgifer Thelma Black',corregido:'Crossbody Tommy Hilfiger Thelma Black'},
 {productId:'prod_dAUyfAZrTtZhd',variantId:'plan_ROTkGHb3PjJv7',original:'CB 7PC ULTIMATE MAKEUP COLECCTION',corregido:'CB 7PC ULTIMATE MAKEUP COLLECTION'},
] as const
export function tituloCatalogoPublico(productId:string,variantId:string,providerTitle:string):string{
 return TITULOS_PUBLICOS_CORREGIDOS.find(x=>x.productId===productId&&x.variantId===variantId&&x.original===providerTitle)?.corregido??providerTitle
}
const normalizeCategory=(s:string)=>s.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es')
// Exact product identities corroborated by SKU/title reconciliation despite shorter provider labels.
const VERIFIED_SHORT_BAG_IDS=new Set(['prod_urZ5UZXxanAaC','prod_qpaNcBxqRgpTv','prod_F9RjUgBXPeFKs'])
const VERIFIED_SHORT_MAKEUP_IDS=new Set(['prod_CoxsvFBRzl9uy','prod_y8zqDzTq2JDk7','prod_1Yp3O7PDzBqNV'])
const VERIFIED_LINGERIE_IDS=new Set(['prod_FgZitY5ZxNjv0','prod_qO7vMGcgH1KKG','prod_GN9Uy6SkF8VCl','prod_JFQPZqWj27ENC','prod_qM1TuTJKtgrai','prod_sMOtaMLixgcJ9','prod_nsVS5OVKA0OxR','prod_bGVXvMdXS1CDu','prod_QsCghz7akJ2b5','prod_guf3sAd1iQPUy','prod_5xdpmdb0LGK0k','prod_IbxPx4aib5Eov','prod_oDdf8QZR6qGtq','prod_iodKVWI5I7k4t','prod_M2OH7LqigzH8Q','prod_Q5JzuGWtV5tzE','prod_z0ecaQb8STHws','prod_3IBM9iEDeejwi','prod_wbtcOw5J5pj0Y','prod_zd2L17SrN3Z8F','prod_zi6eWXrDlTcU7','prod_zGsxh9dgytH4w','prod_eff1x8h7SQ5AF','prod_46d2o7Cf2Qhpc','prod_1p7X3si3IszGe','prod_VWPIlinupL0JE','prod_WKMNrOlukG8I5','prod_AZWGxFBPSoZXk','prod_rhTVj6lsEJ2xr','prod_XHjxI42xCivEb','prod_g33Q6pmTyDh9j','prod_uoisTJxvZfWhZ','prod_pgLdtS43h2a1v','prod_cWUnqouK4dkka','prod_XA1pZKP4At70K'])
const VERIFIED_PERFUME_IDS=new Set(['prod_OU4tFQW2tVVOS','prod_2e60K7Xp3PBXR','prod_Doj8EOR4H9stb'])
const VERIFIED_JEWELRY_IDS=new Set(['prod_2CQtAH9A4XXMC','prod_hvatVIaJR0cR3','prod_T1Bwy3lChwXbs','prod_yHjTvE8nusyQd','prod_6cS0CkoDlpL9V','prod_bYJEaZbZkhJg7'])
export function mirrorCategory(title:string,productId?:string):WhopMirrorCategory{
 if(productId!==undefined&&VERIFIED_JEWELRY_IDS.has(productId))return 'otras'
 const t=normalizeCategory(title)
 if(productId!==undefined&&VERIFIED_PERFUME_IDS.has(productId)||/\b(perfumes?|parfum|fragrance|fragancia|colonia|eau de toilette)\b/.test(t))return 'perfumes'
 if(/\b(labial(?:es)?|labios|makeup|lip|mascara|complexion|gloss|cosmeticos?|maquillaje)\b/.test(t)||productId!==undefined&&VERIFIED_SHORT_MAKEUP_IDS.has(productId))return 'maquillaje'
 if(/\b(carteras?|mochilas?|billeteras?|monederos?|bolsos?|crossbody|crossbag|crossbodybags?|totes?|totebags?|shoulderbags?|bags?|backpacks?|handbags?|wallets?|purses?)\b/.test(t)||productId!==undefined&&VERIFIED_SHORT_BAG_IDS.has(productId))return 'carteras'
 if(productId!==undefined&&VERIFIED_LINGERIE_IDS.has(productId)||/\b(ropa interior|lenceria|corpin(?:o|os)|bombachas?|bralettes?|panties|panty|bras?)\b/.test(t))return 'ropa-interior'
 return 'otras'
}
export function filtrarEspejoWhop(productos:readonly MirrorItem[],busqueda:string,categoria:WhopMirrorCategory|'todas'){
 const term=normalizeCategory(busqueda)
 return productos.filter(p=>(categoria==='todas'||p.categoria===categoria)&&(!term||normalizeCategory(p.nombre+' '+WHOP_MIRROR_CATEGORY_LABELS[p.categoria]).includes(term)))
}
export function mirrorSnapshot(raw:unknown,now=Date.now()):{revision:number;ids:string[];publico:MirrorPublic}|null{
 if(!obj(raw)||raw.key!==WHOP_MIRROR_KEY||!mirrorRevision(raw.revision)||typeof raw.observed_at!=='string'||!Array.isArray(raw.items)||raw.items.length<1||raw.items.length>WHOP_MIRROR_MAX||!raw.items.every(privateRow)||!distinct(raw.items))return null
 const at=Date.parse(raw.observed_at);if(!Number.isFinite(at)||at>now+60000)return null
 const publico:MirrorPublic=now-at>WHOP_MIRROR_TTL?invalid():{estado:'lista',consultadoEn:raw.observed_at,productos:raw.items.map(x=>{const local=FOTOS_CATALOGO.find(f=>f.productId===x.productId&&f.variantId===x.variantId);const fotoUrl=local?.path??x.fotoUrl;return {id:x.productId,nombre:tituloCatalogoPublico(x.productId,x.variantId,x.title),precioARS:x.priceARS,categoria:mirrorCategory(x.title,x.productId),foto:fotoUrl?'disponible':'pendiente',...(fotoUrl?{fotoUrl}:{}),...(x.productoUrl&&x.agotado!==true?{productoUrl:x.productoUrl}:{}),...(x.agotado===true?{agotado:true}:{})}})}
 return {revision:raw.revision,ids:raw.items.map(x=>x.productId),publico}
}
export function esMirrorPublico(x:unknown):x is MirrorPublic{
 if(!obj(x)||Object.keys(x).sort().join(',')!=='consultadoEn,estado,productos'||!Array.isArray(x.productos)||x.productos.length>WHOP_MIRROR_MAX)return false
 if(x.estado==='error')return x.consultadoEn===null&&!x.productos.length
 if(x.estado!=='lista'||(x.consultadoEn===null?x.productos.length!==0:typeof x.consultadoEn!=='string'||!Number.isFinite(Date.parse(x.consultadoEn))))return false
 return x.productos.every(p=>obj(p)&&Object.keys(p).every(k=>['categoria','foto','id','nombre','precioARS','fotoUrl','productoUrl','agotado'].includes(k))&&(p.agotado===undefined||typeof p.agotado==='boolean')&&(p.productoUrl===undefined||p.agotado!==true&&enlaceProductoWhop(p.productoUrl))&&mirrorId(p.id)&&textSafe(p.nombre)&&validPrice(p.precioARS)&&typeof p.categoria==='string'&&Object.prototype.hasOwnProperty.call(WHOP_MIRROR_CATEGORY_LABELS,p.categoria)&&(p.foto==='pendiente'&&p.fotoUrl===undefined||p.foto==='disponible'&&typeof p.fotoUrl==='string'&&fotoCatalogoPublica(p.fotoUrl,p.id)===p.fotoUrl))&&new Set(x.productos.map(p=>p.id)).size===x.productos.length
}
export const formatearARS=(n:string)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(Number(n))?0:2}).format(Number(n))
