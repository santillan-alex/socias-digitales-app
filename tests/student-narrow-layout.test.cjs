const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
function loadNavigation() {
  const m = { exports: {} }
  const deps = { 'next/link': { default: () => null }, 'next/navigation': {}, './NavigationIcon': { default: () => null }, '@/lib/student-navigation': {} }
  new Function('require', 'module', 'exports', ts.transpileModule(read('src/components/MobileNavigation.tsx'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  }).outputText)(name => name in deps ? deps[name] : require(name), m, m.exports)
  return m.exports
}

test('the fixed student navigation yields only to a keyboard-reduced editing viewport, not pinch zoom', () => {
  const { tecladoVisualVisible } = loadNavigation()
  for (const height of [568, 640, 740, 844, 932]) {
    assert.equal(tecladoVisualVisible(true, height, height - 250, 1), true)
    assert.equal(tecladoVisualVisible(true, height, height - 45, 1), false)
    assert.equal(tecladoVisualVisible(false, height, height - 250, 1), false)
    assert.equal(tecladoVisualVisible(true, height, height / 2, 2), false)
  }
  const nav = read('src/components/MobileNavigation.tsx')
  const css = read('src/app/globals.css')
  assert.match(nav, /visualViewport/)
  assert.match(nav, /data-teclado=\{teclado \? "visible" : undefined\}/)
  for (const event of ['resize', 'focusin', 'focusout']) {
    assert.match(nav, new RegExp("addEventListener\\('" + event + "'"))
    assert.match(nav, new RegExp("removeEventListener\\('" + event + "'"))
  }
  assert.match(css, /\.platform-design--member \.sd-mobile-navigation\[data-teclado="visible"\] \{ display: none; \}/)
  assert.match(css, /scroll-padding-bottom: calc\(88px \+ env\(safe-area-inset-bottom/)
  assert.match(css, /scroll-margin-top: 96px; /)
})

test('long financial metrics and weekly labels can breathe at narrow mobile widths without replacing the desktop grid', () => {
  const campaigns = read('src/components/CampaignMetricsDashboard.tsx')
  assert.match(campaigns, /grid-cols-1 gap-x-4 gap-y-5 min-\[390px\]:grid-cols-2 sm:grid-cols-3/)
  assert.match(campaigns, /grid-cols-1 gap-4 min-\[390px\]:grid-cols-2 lg:grid-cols-4/)
  assert.match(campaigns, /min-w-0 max-w-full break-words font-impact/)
  const metrics = read('src/components/MetricsVisuals.tsx')
  assert.match(metrics, /flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs/)
  assert.match(metrics, /<dd className="min-w-0 max-w-full break-words">/)
  for (const width of [320, 360, 390, 430]) {
    const cols = width < 390 ? 1 : 2
    const inner = width - 2*20 - 2*21
    const cardWidth = (inner - 16*(cols-1))/cols
    assert.ok(cardWidth >= 145, `card width ${cardWidth} at viewport ${width}`)
  }
  const weekly = read('src/components/WeeklyPlanSummary.tsx')
  assert.match(weekly, /grid-cols-1 gap-2 min-\[360px\]:grid-cols-3/)
  assert.match(weekly, /minmax\(44px,1fr\)/)
  const picker = read('src/components/community/CommunityPhotoPicker.tsx')
  assert.match(picker, /grid-cols-1 gap-3 min-\[380px\]:grid-cols-2/)
  const controls = read('src/components/community/community-client.ts')
  assert.match(controls, /inline-flex min-h-11 min-w-0 max-w-full flex-wrap/)
})
