import { loamyApi } from './api.js'
import {
  BUNCH_BOXES,
  GARMENTS,
  LOOKS,
  SHEETS,
  TOTE_BOXES,
  aspectOfBox,
  bundlePrice,
  formatEur,
} from './data.js'
import { processSheetBatch } from './worker.js'

// ============================================================================
// 1. Math & Cubic-Bezier Easing Primitives (No External Libraries)
// ============================================================================

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function createBezier(x1, y1, x2, y2) {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by

  const sampleX = (t) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t) => ((ay * t + by) * t + cy) * t
  const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx

  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i += 1) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-5) break
      const d = sampleDerivX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    if (t < 0 || t > 1) {
      let lo = 0
      let hi = 1
      t = x
      for (let i = 0; i < 12; i += 1) {
        const mid = sampleX(t)
        if (Math.abs(mid - x) < 1e-5) break
        if (x > mid) lo = t
        else hi = t
        t = (lo + hi) * 0.5
      }
    }
    return sampleY(clamp(t, 0, 1))
  }
}

const EASE_OPEN = createBezier(0.36, 0, 0.1, 1)
const EASE_LOOK_B = createBezier(0.45, 0, 0.3, 1)
const EASE_LOOK = (t) => 0.6 * EASE_OPEN(t) + 0.4 * EASE_LOOK_B(t)
const EASE_DROP = createBezier(0.34, 0.08, 0.22, 1)
const EASE_TOTE = createBezier(0.32, 0.06, 0.3, 1.09)

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
let prefersReducedMotion = reducedMotionQuery.matches
reducedMotionQuery.addEventListener?.('change', (e) => {
  prefersReducedMotion = e.matches
  if (prefersReducedMotion) snapAllInstant()
})

// ============================================================================
// 2. DOM References
// ============================================================================

const el = {
  navBrand: document.getElementById('nav-brand'),
  navToteBtn: document.getElementById('nav-tote-btn'),
  toteCount: document.getElementById('tote-count'),
  navMenuBtn: document.getElementById('nav-menu-btn'),
  navDropdown: document.getElementById('nav-dropdown'),

  shed: document.getElementById('shed'),
  shedRailBar: document.getElementById('shed-rail-bar'),
  shedStage: document.getElementById('shed-stage'),
  shedTrack: document.getElementById('shed-track'),
  shedEmptyHanger: document.getElementById('shed-empty-hanger'),
  shedHeadline: document.getElementById('shed-headline'),
  shedMetaLeft: document.getElementById('shed-meta-left'),
  shedMetaRight: document.getElementById('shed-meta-right'),
  mobileDragPill: document.getElementById('mobile-drag-pill'),

  hangBackBtn: document.getElementById('hang-back-btn'),
  detailCol: document.getElementById('detail-col'),
  detailCat: document.getElementById('detail-cat'),
  detailName: document.getElementById('detail-name'),
  detailMaterial: document.getElementById('detail-material'),
  detailPrice: document.getElementById('detail-price'),
  detailText: document.getElementById('detail-text'),
  detailComp: document.getElementById('detail-comp'),
  detailSizes: document.getElementById('detail-sizes'),
  detailAddBtn: document.getElementById('detail-add-btn'),
  detailFlipBtn: document.getElementById('detail-flip-btn'),

  looks: document.getElementById('looks'),
  looksStage: document.getElementById('looks-stage'),
  looksModels: document.getElementById('looks-models'),
  looksPanel: document.getElementById('looks-panel'),
  looksSubcap: document.getElementById('looks-subcap'),
  looksColumns: document.getElementById('looks-columns'),
  looksRailWrap: document.getElementById('looks-rail-wrap'),
  looksHangers: document.getElementById('looks-hangers'),
  kitBtn: document.getElementById('kit-btn'),
  kitBtnLabel: document.getElementById('kit-btn-label'),
  kitSum: document.getElementById('kit-sum'),
  kitDeal: document.getElementById('kit-deal'),

  toteLayer: document.getElementById('tote-layer'),
  toteRig: document.getElementById('tote-rig'),
  toteBackCanvas: document.getElementById('tote-back-canvas'),
  toteBunchCanvas: document.getElementById('tote-bunch-canvas'),
  toteFrontCanvas: document.getElementById('tote-front-canvas'),
  toteWordmark: document.querySelector('.tote-wordmark'),
  flyGarmentCanvas: document.getElementById('fly-garment-canvas'),

  cursorPill: document.getElementById('cursor-pill'),

  drawerBackdrop: document.getElementById('drawer-backdrop'),
  toteDrawer: document.getElementById('tote-drawer'),
  drawerCloseBtn: document.getElementById('drawer-close-btn'),
  backendSyncStatus: document.getElementById('backend-sync-status'),
  drawerList: document.getElementById('drawer-list'),
  drawerPromoInput: document.getElementById('drawer-promo-input'),
  drawerPromoBtn: document.getElementById('drawer-promo-btn'),
  drawerPromoMsg: document.getElementById('drawer-promo-msg'),
  drawerSubtotal: document.getElementById('drawer-subtotal'),
  drawerDiscountRow: document.getElementById('drawer-discount-row'),
  drawerDiscount: document.getElementById('drawer-discount'),
  drawerTotal: document.getElementById('drawer-total'),
  drawerCheckoutForm: document.getElementById('drawer-checkout-form'),
  drawerFeedback: document.getElementById('drawer-feedback'),
  drawerSubmitBtn: document.getElementById('drawer-submit-btn'),
}

// ============================================================================
// 3. Global State
// ============================================================================

const bitmaps = new Map() // key -> { bitmap, width, height, contentW, contentH, padL, padT, padR, padB, quality }
const selectedSizes = GARMENTS.map((g) => g.defaultSize)

// Shared backend products map (synced from GET /api/v1/products)
const backendState = {
  connected: false,
  products: [],
  byGarmentId: new Map(), // loamy garment id -> backend product object
}

// Tote items (count starts at 4 per spec)
const cart = [
  { garmentId: 0, size: GARMENTS[0].defaultSize, qty: 1 },
  { garmentId: 4, size: GARMENTS[4].defaultSize, qty: 1 },
  { garmentId: 7, size: GARMENTS[7].defaultSize, qty: 1 },
  { garmentId: 8, size: GARMENTS[8].defaultSize, qty: 1 },
]
let appliedCoupon = null
let drawerOpenedAt = Date.now()
let menuOpen = false
let drawerOpen = false

// Layout snapshot
const layout = {
  vw: window.innerWidth,
  vh: window.innerHeight,
  compact: false,
  u: 1,
  dpr: Math.min(window.devicePixelRatio || 1, 2),
  margin: 45,
  railBarTop: 152,
  hookY: 148,
  garmentBoxes: [], // per garment: { x, y, w, h, openX, openY, openW, openH, shadowPadL, shadowPadT, shadowPadR, shadowPadB }
  maxRailScroll: 0,
  looksStageW: 800,
  looksStageH: 900,
  looksFloorY: 846,
  looksFrontH: 742,
  looksFrontX: 388,
  looksLeftX: 120,
  looksRightX: 650,
}

// Shed rail & pendulum state
const rail = {
  x: 0,
  targetX: 0,
  vel: 0,
  dragging: false,
  dragMoved: false,
  dragStartX: 0,
  dragStartY: 0,
  dragOriginTarget: 0,
  lastPointerX: 0,
  pointerId: null,
  hasDraggedOnce: false,
  openIndex: -1,
  openState: 'closed', // 'closed' | 'opening' | 'open' | 'closing'
  openT: 0,
  pendingClose: false,
  flipped: false,
  flipAnim: null, // { t, fromBack, toBack }
  entranceStarted: false,
  entranceDone: false,
  entranceT: 0,
}

const shedItems = GARMENTS.map((g) => ({
  garment: g,
  btn: null,
  frontCanvas: null,
  backCanvas: null,
  angle: 0,
  vel: 0,
  landed: false,
  hiddenForTote: false,
  dropBackAnim: null, // { t }
  lastMouseX: null,
}))

// Looks state
const looksState = {
  index: 0,
  transition: null, // { from, to, dir, t, duration, swappedPanel }
  queuedDir: 0,
  frontFlipped: false,
  flipAnim: null, // { t, fromBack, toBack }
  dragActive: false,
  dragStartX: 0,
  dragStartY: 0,
  dragProgress: 0, // -1..1
  dragPointerId: null,
  dragMoved: false,
  returnAnim: null, // { fromProgress, t, duration }
  inViewport: false,
  panelHovered: false,
  autoTimer: 0,
  autoDelay: 1.0,
  panelDropAnim: null, // { phase: 'fall' | 'drop', t }
  panelGarments: [], // { garmentId, btn, canvas, emptyHanger, angle, vel, hiddenForTote, dropBackAnim, colIndex, x, y, w, h }
  modelNodes: [], // 6 persistent model button elements
}

// Tote animation engine (with queue + no duplicate simultaneous piece)
const toteAnim = {
  active: false,
  queue: [], // { section: 'shed'|'looks', garmentId, size, sourceRect, triggerBtn, isKit, kitTotal, kitIndex, bunchGarmentId }
  inflightIds: new Set(),
  phase: 'idle', // 'idle' | 'rising' | 'dropping' | 'hold' | 'flyout'
  phaseT: 0,
  section: 'shed',
  toteX: 0,
  toteY: 0,
  toteW: 0,
  toteH: 0,
  squashT: 0,
  activeFlights: [], // { item, t, state: 'fly'|'hover'|'drop'|'done', startX, startY, startW, startH }
  currentBatch: [],
  spawnTimer: 0,
  nextSpawnIdx: 0,
  counterPopT: -1,
  flyoutStart: null,
}

// Cursor label state (mouse only)
const cursorState = {
  x: -200,
  y: -200,
  tx: -200,
  ty: -200,
  visible: false,
  label: '',
  accent: false,
  hasPointer: false,
}

// Shared Animation Loop control
let rafId = 0
let lastTs = 0
let resizePending = false
let resizeTimer = 0

function wakeLoop() {
  if (!rafId) {
    lastTs = performance.now()
    rafId = requestAnimationFrame(tick)
  }
}

// ============================================================================
// 4. Layout Measurement
// ============================================================================

function computeLayout() {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const compact = vw < 820 || vh > vw || vh < 520
  const u = compact
    ? Math.max(0.86, Math.min(vw / 390, vh / 780))
    : Math.min(vw / 1440, vh / 900)
  const margin = (compact ? 18 : 45) * u
  const railBarTop = compact
    ? 96 * u + clamp((vh - 700 * u) * 0.25, 0, 60 * u)
    : 152 * u
  const hookY = railBarTop - 4 * u

  layout.vw = vw
  layout.vh = vh
  layout.compact = compact
  layout.u = u
  layout.dpr = Math.min(window.devicePixelRatio || 1, 2)
  layout.margin = margin
  layout.railBarTop = railBarTop
  layout.hookY = hookY

  // Shadow padding in logical px: blur 11u, offset 3u right, 7u down
  const shadowPadL = Math.ceil(12 * u)
  const shadowPadT = Math.ceil(10 * u)
  const shadowPadR = Math.ceil(16 * u)
  const shadowPadB = Math.ceil(20 * u)

  // Compute widths of all 12 garments on rail
  const scaleFactor = compact ? 0.78 : 1
  const rawSizes = GARMENTS.map((g) => {
    const h = g.railHeight * scaleFactor * u
    const w = h * aspectOfBox(g.front.box)
    return { w, h }
  })

  let gap = 12 * u
  if (!compact) {
    const first8W = rawSizes.slice(0, 8).reduce((sum, s) => sum + s.w, 0)
    gap = Math.max(6 * u, (vw - 45 * u - 48 * u - first8W) / 8)
  }

  let cursorX = margin
  layout.garmentBoxes = GARMENTS.map((g, i) => {
    const { w, h } = rawSizes[i]
    const x = cursorX
    cursorX += w + gap

    const openH = compact ? (g.tall ? 332 : 300) * u : (g.tall ? 716 : 610) * u
    const openW = openH * aspectOfBox(g.front.box)
    const openCenterX = compact ? vw * 0.5 : vw * 0.292
    const openX = openCenterX - openW * 0.5
    const openY = compact ? 78 * u : (g.tall ? 100 : 112) * u

    return {
      x,
      y: hookY,
      w,
      h,
      openX,
      openY,
      openW,
      openH,
      shadowPadL,
      shadowPadT,
      shadowPadR,
      shadowPadB,
    }
  })

  const totalRight = cursorX - gap
  layout.maxRailScroll = Math.max(0, totalRight - (vw - margin))
  rail.targetX = clamp(rail.targetX, -layout.maxRailScroll, 0)
  rail.x = clamp(rail.x, -layout.maxRailScroll, 0)

  // Looks stage geometry
  if (compact) {
    layout.looksStageW = vw
    layout.looksStageH = 470 * u
    layout.looksFloorY = 456 * u
    layout.looksFrontH = 376 * u
    layout.looksFrontX = vw * 0.5
    const sideOffset = Math.min(190 * u, vw * 0.42)
    layout.looksLeftX = layout.looksFrontX - sideOffset
    layout.looksRightX = layout.looksFrontX + sideOffset
  } else {
    layout.looksStageW = Math.max(320, vw - 635 * u)
    layout.looksStageH = vh
    layout.looksFloorY = vh - 54 * u
    layout.looksFrontH = 742 * u
    layout.looksFrontX = layout.looksStageW * 0.485
    layout.looksLeftX = layout.looksFrontX - layout.looksStageW * 0.336 * 1.02
    layout.looksRightX = layout.looksFrontX + layout.looksStageW * 0.336 * 0.98
  }
}

// ============================================================================
// 5. Progressive Asset Loader (Web Worker + Main-Thread Fallback)
// ============================================================================

let assetWorker = null
let workerBatchSeq = 1
const pendingWorkerBatches = new Map()

function initWorker() {
  try {
    assetWorker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    assetWorker.onmessage = (event) => {
      const { batchId, ok, results, error } = event.data
      const resolver = pendingWorkerBatches.get(batchId)
      if (!resolver) return
      pendingWorkerBatches.delete(batchId)
      if (ok) resolver.resolve(results)
      else resolver.reject(new Error(error || 'Worker error'))
    }
    assetWorker.onerror = () => {
      assetWorker = null
      for (const [, resolver] of pendingWorkerBatches) {
        resolver.reject(new Error('Worker failed'))
      }
      pendingWorkerBatches.clear()
    }
  } catch {
    assetWorker = null
  }
}

async function fetchSheetOnMainThread(url, sheetMeta, jobs, useHalf) {
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const blob = await response.blob()
  const sheetBitmap = await createImageBitmap(blob)
  const results = await processSheetBatch(sheetBitmap, sheetMeta, jobs, useHalf)
  sheetBitmap.close?.()
  return results
}

async function loadSheetJobs(sheetKey, jobs, { useHalf = false } = {}) {
  const sheetMeta = SHEETS[sheetKey]
  const url = useHalf && sheetMeta.halfUrl ? sheetMeta.halfUrl : sheetMeta.url

  let results
  if (assetWorker) {
    try {
      const batchId = workerBatchSeq++
      results = await new Promise((resolve, reject) => {
        pendingWorkerBatches.set(batchId, { resolve, reject })
        assetWorker.postMessage({ batchId, url, sheetMeta, jobs, useHalf })
      })
    } catch {
      results = await fetchSheetOnMainThread(url, sheetMeta, jobs, useHalf)
    }
  } else {
    results = await fetchSheetOnMainThread(url, sheetMeta, jobs, useHalf)
  }

  for (const item of results) {
    const prev = bitmaps.get(item.key)
    if (prev && prev.quality === 'full' && item.quality !== 'full') {
      item.bitmap?.close?.()
      continue
    }
    bitmaps.set(item.key, item)
  }
  repaintUpdatedBitmaps(results.map((r) => r.key))
  return results
}

function shadowConfigFor(heightPx) {
  const dpr = layout.dpr
  const scale = layout.u * dpr
  const blur = 11 * scale
  const ox = 3 * scale
  const oy = 7 * scale
  return {
    color: 'rgba(40, 28, 24, 0.26)',
    blur,
    ox,
    oy,
    padL: Math.ceil(blur + 2),
    padT: Math.ceil(blur + 2),
    padR: Math.ceil(blur + ox + 2),
    padB: Math.ceil(blur + oy + 2),
    _refH: heightPx,
  }
}

function buildGarmentJobs(sheetKey, side, { useHalf = false, clipped = false } = {}) {
  const dpr = layout.dpr
  const jobs = []
  for (const g of GARMENTS) {
    const src = side === 'front' ? g.front : g.back
    if (src.sheet !== sheetKey) continue
    const targetDisplayH = useHalf
      ? g.railHeight * layout.u * dpr
      : (g.tall ? 716 : 610) * layout.u * dpr

    if (clipped) {
      jobs.push({
        key: `garment:${g.id}:fly`,
        box: src.box,
        targetHeightPx: Math.min(targetDisplayH, 680 * dpr),
        clip: g.clip,
        quality: useHalf ? 'half' : 'full',
      })
    } else {
      jobs.push({
        key: `garment:${g.id}:${side}`,
        box: src.box,
        targetHeightPx: Math.min(targetDisplayH, 1200),
        shadow: shadowConfigFor(targetDisplayH),
        quality: useHalf ? 'half' : 'full',
      })
    }
  }
  return jobs
}

function buildModelJobs(sheetKey, side) {
  const dpr = layout.dpr
  const targetH = Math.min(layout.looksFrontH * dpr * (side === 'back' ? 1.012 : 1), 1300)
  return LOOKS.filter((l) => l[side].sheet === sheetKey).map((l) => ({
    key: `model:${l.id}:${side}`,
    box: l[side].box,
    targetHeightPx: targetH,
    quality: 'full',
  }))
}

function drawBitmapToCanvas(canvas, entry) {
  if (!canvas || !entry?.bitmap) return
  if (canvas.width !== entry.width || canvas.height !== entry.height) {
    canvas.width = entry.width
    canvas.height = entry.height
  }
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(entry.bitmap, 0, 0)
}

function repaintUpdatedBitmaps(keys) {
  for (const key of keys) {
    const entry = bitmaps.get(key)
    if (!entry) continue

    if (key.startsWith('garment:')) {
      const [, idStr, kind] = key.split(':')
      const id = Number(idStr)
      const item = shedItems[id]
      if (item && kind === 'front') drawBitmapToCanvas(item.frontCanvas, entry)
      if (item && kind === 'back') drawBitmapToCanvas(item.backCanvas, entry)

      // Also repaint panel rail garment if visible in Looks
      for (const pg of looksState.panelGarments) {
        if (pg.garmentId === id && kind === 'front') {
          drawBitmapToCanvas(pg.canvas, entry)
        }
      }
    } else if (key.startsWith('model:')) {
      const [, idStr, side] = key.split(':')
      const id = Number(idStr)
      const node = looksState.modelNodes[id]
      if (node) {
        drawBitmapToCanvas(side === 'front' ? node.frontCanvas : node.backCanvas, entry)
      }
    } else if (key === 'tote:back') {
      drawBitmapToCanvas(el.toteBackCanvas, entry)
    } else if (key === 'tote:front') {
      drawBitmapToCanvas(el.toteFrontCanvas, entry)
    }
  }
}

async function startProgressiveAssetLoad() {
  initWorker()

  // Failsafe: start entrance after 6s even if images are very slow
  const failsafeTimer = window.setTimeout(() => {
    if (!rail.entranceStarted) beginEntrance()
  }, 6000)

  // Step 1: Half-size front garments first -> start entrance as soon as ready
  try {
    await Promise.all([
      loadSheetJobs('ga', buildGarmentJobs('ga', 'front', { useHalf: true }), { useHalf: true }),
      loadSheetJobs('gb', buildGarmentJobs('gb', 'front', { useHalf: true }), { useHalf: true }),
    ])
  } catch {
    // Allow entrance even if an external image fails
  }
  window.clearTimeout(failsafeTimer)
  if (!rail.entranceStarted) beginEntrance()

  // Step 2: Models front
  await Promise.allSettled([
    loadSheetJobs('fa', buildModelJobs('fa', 'front')),
    loadSheetJobs('fb', buildModelJobs('fb', 'front')),
  ])

  // Step 3: Tote, empty hangers & 12 folded bunches
  const dpr = layout.dpr
  const toteH = Math.min(380 * layout.u * dpr, 760)
  const hangerH = Math.min(180 * layout.u * dpr, 360)
  const bunchH = Math.min(220 * layout.u * dpr, 400)
  await Promise.allSettled([
    loadSheetJobs('to', [
      { key: 'tote:back', box: TOTE_BOXES.tote, targetHeightPx: toteH, quality: 'full' },
      {
        key: 'tote:front',
        box: TOTE_BOXES.tote,
        targetHeightPx: toteH,
        toteFront: true,
        quality: 'full',
      },
      { key: 'hanger:wood', box: TOTE_BOXES.woodHanger, targetHeightPx: hangerH, quality: 'full' },
      { key: 'hanger:clip', box: TOTE_BOXES.clipHanger, targetHeightPx: hangerH, quality: 'full' },
    ]),
    loadSheetJobs(
      'bu',
      BUNCH_BOXES.map((box, i) => ({
        key: `bunch:${i}`,
        box,
        targetHeightPx: bunchH,
        quality: 'full',
      })),
    ),
  ])

  // Step 4: Full garments front (desktop) + clipped hangerless copies + garments back
  const useHalfOnPhone = layout.compact
  await Promise.allSettled([
    loadSheetJobs(
      'ga',
      [
        ...(useHalfOnPhone ? [] : buildGarmentJobs('ga', 'front', { useHalf: false })),
        ...buildGarmentJobs('ga', 'front', { useHalf: useHalfOnPhone, clipped: true }),
      ],
      { useHalf: useHalfOnPhone },
    ),
    loadSheetJobs(
      'gb',
      [
        ...(useHalfOnPhone ? [] : buildGarmentJobs('gb', 'front', { useHalf: false })),
        ...buildGarmentJobs('gb', 'front', { useHalf: useHalfOnPhone, clipped: true }),
      ],
      { useHalf: useHalfOnPhone },
    ),
    loadSheetJobs('ba', buildGarmentJobs('ba', 'back', { useHalf: useHalfOnPhone }), {
      useHalf: useHalfOnPhone,
    }),
    loadSheetJobs('bb', buildGarmentJobs('bb', 'back', { useHalf: useHalfOnPhone }), {
      useHalf: useHalfOnPhone,
    }),
  ])

  // Step 5: Models back
  await Promise.allSettled([
    loadSheetJobs('ka', buildModelJobs('ka', 'back')),
    loadSheetJobs('kb', buildModelJobs('kb', 'back')),
  ])
}

// ============================================================================
// 6. Build DOM Elements for The Shed & The Looks
// ============================================================================

function buildShedDOM() {
  el.shedTrack.innerHTML = ''
  shedItems.forEach((item, idx) => {
    const g = item.garment
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'garment-btn'
    btn.dataset.garmentId = String(g.id)
    btn.setAttribute('aria-label', `${g.name}, ${g.category}, ${formatEur(g.price)}`)

    const frontCanvas = document.createElement('canvas')
    frontCanvas.className = 'garment-front-canvas'
    const backCanvas = document.createElement('canvas')
    backCanvas.className = 'garment-back-canvas'

    btn.append(frontCanvas, backCanvas)
    el.shedTrack.appendChild(btn)

    item.btn = btn
    item.frontCanvas = frontCanvas
    item.backCanvas = backCanvas

    btn.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      if (rail.openIndex === idx && rail.openState === 'open') {
        setCursor('TURN', false)
        return
      }
      if (rail.openState !== 'closed') return
      setCursor('VIEW', true)
      if (!prefersReducedMotion && item.lastMouseX !== null) {
        const dx = e.clientX - item.lastMouseX
        item.vel += clamp(-dx, -26, 26) * 1.5
        wakeLoop()
      }
      item.lastMouseX = e.clientX
    })

    btn.addEventListener('pointerleave', () => {
      item.lastMouseX = null
    })

    btn.addEventListener('focus', () => {
      if (rail.openState === 'closed') {
        bringGarmentIntoView(idx)
      }
    })

    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      if (rail.dragMoved) return
      if (rail.openIndex === idx && rail.openState === 'open') {
        flipOpenPiece()
      } else if (rail.openState === 'closed') {
        openPiece(idx)
      }
    })
  })
}

function buildLooksDOM() {
  el.looksModels.innerHTML = ''
  looksState.modelNodes = LOOKS.map((look, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'model-btn'
    btn.setAttribute('aria-label', look.label)

    const shadow = document.createElement('span')
    shadow.className = 'model-shadow'
    shadow.setAttribute('aria-hidden', 'true')

    const frontCanvas = document.createElement('canvas')
    frontCanvas.className = 'model-front-canvas'
    const backCanvas = document.createElement('canvas')
    backCanvas.className = 'model-back-canvas'

    btn.append(shadow, frontCanvas, backCanvas)
    el.looksModels.appendChild(btn)

    btn.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return
      const rel = relativeLookSlot(idx, looksState.index)
      if (rel === 0) setCursor('TURN', false)
      else if (rel === -1 || rel === 1) setCursor('VIEW', true)
    })

    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      if (looksState.dragMoved) return
      const rel = relativeLookSlot(idx, looksState.index)
      if (rel === 0) {
        flipFrontModel()
      } else if (rel === -1) {
        stepLook(-1, true)
      } else if (rel === 1) {
        stepLook(1, true)
      }
    })

    return { look, btn, frontCanvas, backCanvas }
  })
}

function relativeLookSlot(modelIdx, centreIdx) {
  const n = LOOKS.length
  let diff = (modelIdx - centreIdx + n) % n
  if (diff > n / 2) diff -= n
  return diff
}

function renderLooksPanel(lookIndex, { animateDrop = false } = {}) {
  const look = LOOKS[lookIndex]
  const countWord = look.pieces.length === 2 ? 'TWO' : 'THREE'
  el.looksSubcap.textContent = `${countWord} PIECES · SEEN ON ${look.pronoun}`

  el.looksColumns.className = `looks-columns ${look.pieces.length === 2 ? 'cols-2' : ''}`
  el.looksColumns.innerHTML = ''
  el.looksHangers.innerHTML = ''
  looksState.panelGarments = []

  const wrapRect = el.looksRailWrap.getBoundingClientRect()
  const wrapW = wrapRect.width || (layout.compact ? layout.vw - 2 * layout.margin : 550 * layout.u)
  const colGap = layout.compact ? (layout.vw < 351 ? 3 : 10 * layout.u) : 22 * layout.u
  const cols = look.pieces.length
  const colW = (wrapW - colGap * (cols - 1)) / cols
  const railBarTop = 16 * layout.u

  look.pieces.forEach((garmentId, colIdx) => {
    const g = GARMENTS[garmentId]
    const col = document.createElement('div')
    col.className = 'look-col'
    col.dataset.colIndex = String(colIdx)

    const nameEl = document.createElement('h3')
    nameEl.className = 'look-col-name'
    nameEl.textContent = g.name

    const descEl = document.createElement('p')
    descEl.className = 'look-col-desc'
    descEl.textContent = g.shortText

    const priceEl = document.createElement('p')
    priceEl.className = 'look-col-price'
    priceEl.textContent = formatEur(g.price)

    const sizeRow = document.createElement('div')
    sizeRow.className = 'size-row'
    sizeRow.setAttribute('role', 'group')
    sizeRow.setAttribute('aria-label', `${g.name} size`)

    g.sizes.forEach((sz) => {
      const sb = document.createElement('button')
      sb.type = 'button'
      sb.className = 'size-btn'
      sb.textContent = sz
      sb.setAttribute('aria-pressed', String(selectedSizes[garmentId] === sz))
      sb.addEventListener('click', () => {
        selectedSizes[garmentId] = sz
        sizeRow.querySelectorAll('.size-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.textContent === sz))
        })
      })
      sizeRow.appendChild(sb)
    })

    const addBtn = document.createElement('button')
    addBtn.type = 'button'
    addBtn.className = 'btn btn-solid look-col-add'
    addBtn.textContent = 'ADD'

    col.append(nameEl, descEl, priceEl, sizeRow, addBtn)
    el.looksColumns.appendChild(col)

    // Hanging garment on second rail aligned with its column
    const aspect = aspectOfBox(g.front.box)
    const availH = Math.max(120, (wrapRect.height || 230 * layout.u) - railBarTop - 10 * layout.u)
    const targetH = Math.min(availH * (g.tall ? 0.94 : 0.82), (colW * 0.92) / aspect)
    const targetW = targetH * aspect
    const colCenterX = colIdx * (colW + colGap) + colW * 0.5
    const gx = colCenterX - targetW * 0.5
    const gy = railBarTop - 3 * layout.u

    const gBtn = document.createElement('button')
    gBtn.type = 'button'
    gBtn.className = 'panel-garment-btn'
    gBtn.setAttribute('aria-label', `Add ${g.name} to tote`)
    gBtn.style.width = `${targetW}px`
    gBtn.style.height = `${targetH}px`

    const gCanvas = document.createElement('canvas')
    gBtn.appendChild(gCanvas)
    el.looksHangers.appendChild(gBtn)

    const emptyHanger = document.createElement('canvas')
    emptyHanger.className = 'panel-empty-hanger'
    el.looksHangers.appendChild(emptyHanger)

    const frontEntry = bitmaps.get(`garment:${garmentId}:front`)
    if (frontEntry) drawBitmapToCanvas(gCanvas, frontEntry)

    const pgObj = {
      garmentId,
      colIndex: colIdx,
      colEl: col,
      btn: gBtn,
      addBtn,
      canvas: gCanvas,
      emptyHanger,
      x: gx,
      y: gy,
      w: targetW,
      h: targetH,
      angle: 0,
      vel: 0,
      hiddenForTote: false,
      dropBackAnim: null,
      lastMouseX: null,
    }
    looksState.panelGarments.push(pgObj)

    const triggerAddFromLooks = () => {
      looksState.autoDelay = 2.5
      looksState.autoTimer = 0
      enqueueToteItems([
        {
          section: 'looks',
          garmentId,
          size: selectedSizes[garmentId],
          triggerBtn: addBtn,
          panelGarment: pgObj,
        },
      ])
    }

    addBtn.addEventListener('click', triggerAddFromLooks)
    gBtn.addEventListener('click', triggerAddFromLooks)

    // Synchronized hover highlight & pendulum sway
    const setHovered = (on) => {
      col.classList.toggle('is-hovered', on)
    }
    col.addEventListener('pointerenter', () => setHovered(true))
    col.addEventListener('pointerleave', () => setHovered(false))
    gBtn.addEventListener('pointerenter', (e) => {
      setHovered(true)
      if (e.pointerType === 'mouse') setCursor('ADD', true)
    })
    gBtn.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      setCursor('ADD', true)
      if (!prefersReducedMotion && pgObj.lastMouseX !== null) {
        const dx = e.clientX - pgObj.lastMouseX
        pgObj.vel += clamp(-dx, -26, 26) * 1.5
        wakeLoop()
      }
      pgObj.lastMouseX = e.clientX
    })
    gBtn.addEventListener('pointerleave', () => {
      setHovered(false)
      pgObj.lastMouseX = null
    })
  })

  // Update bundle kit button
  const { sum, discounted } = bundlePrice(look.pieces)
  el.kitSum.textContent = formatEur(sum)
  el.kitDeal.textContent = formatEur(discounted)

  if (animateDrop && !prefersReducedMotion) {
    looksState.panelDropAnim = { phase: 'drop', t: 0 }
    wakeLoop()
  } else {
    positionPanelGarments()
  }
}

function positionPanelGarments() {
  for (const pg of looksState.panelGarments) {
    if (pg.hiddenForTote) {
      pg.btn.style.opacity = '0'
      continue
    }
    let yOffset = 0
    let opacity = 1
    if (pg.dropBackAnim) {
      const p = EASE_DROP(clamp(pg.dropBackAnim.t / 0.45, 0, 1))
      yOffset = lerp(-40 * layout.u, 0, p)
      opacity = p
    }
    pg.btn.style.opacity = String(opacity)
    pg.btn.style.transform = `translate3d(${pg.x}px, ${pg.y + yOffset}px, 0) rotate(${pg.angle.toFixed(3)}deg)`
  }
}

// ============================================================================
// 7. Entrance, Take Down, Flip & Hang Back (Section One)
// ============================================================================

function beginEntrance() {
  rail.entranceStarted = true
  if (prefersReducedMotion) {
    rail.entranceDone = true
    el.shedHeadline.style.opacity = '1'
    el.shedMetaLeft.style.opacity = '1'
    el.shedMetaRight.style.opacity = '1'
    shedItems.forEach((it) => {
      it.landed = true
    })
    renderShedFrame()
    return
  }
  rail.entranceT = 0
  rail.entranceDone = false
  wakeLoop()
}

function bringGarmentIntoView(idx) {
  const box = layout.garmentBoxes[idx]
  if (!box) return
  const viewLeft = -rail.targetX + layout.margin
  const viewRight = -rail.targetX + layout.vw - layout.margin
  if (box.x < viewLeft) {
    rail.targetX = clamp(-(box.x - layout.margin), -layout.maxRailScroll, 0)
    wakeLoop()
  } else if (box.x + box.w > viewRight) {
    rail.targetX = clamp(-(box.x + box.w - (layout.vw - layout.margin)), -layout.maxRailScroll, 0)
    wakeLoop()
  }
}

function populateDetailColumn(idx) {
  const g = GARMENTS[idx]
  el.detailCat.textContent = g.category
  el.detailName.textContent = g.name
  el.detailMaterial.textContent = g.material
  el.detailPrice.textContent = formatEur(g.price)
  el.detailText.textContent = g.text
  el.detailComp.textContent = g.composition
  el.detailFlipBtn.textContent = rail.flipped ? 'SEE THE FRONT' : 'SEE THE BACK'

  el.detailSizes.innerHTML = ''
  g.sizes.forEach((sz) => {
    const sb = document.createElement('button')
    sb.type = 'button'
    sb.className = 'size-btn'
    sb.textContent = sz
    sb.setAttribute('aria-pressed', String(selectedSizes[idx] === sz))
    sb.addEventListener('click', () => {
      selectedSizes[idx] = sz
      el.detailSizes.querySelectorAll('.size-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.textContent === sz))
      })
    })
    el.detailSizes.appendChild(sb)
  })
}

function openPiece(idx) {
  if (rail.openState !== 'closed') return
  rail.openIndex = idx
  rail.flipped = false
  rail.flipAnim = null
  rail.pendingClose = false
  populateDetailColumn(idx)

  el.hangBackBtn.hidden = false
  el.detailCol.hidden = false
  el.shed.classList.add('is-open-detail')

  if (prefersReducedMotion) {
    rail.openState = 'open'
    rail.openT = 1.02
    renderShedFrame()
    return
  }

  rail.openState = 'opening'
  rail.openT = 0
  wakeLoop()
}

function closePiece() {
  if (rail.openState !== 'open' && rail.openState !== 'opening') return
  if (toteAnim.active && toteAnim.section === 'shed') {
    rail.pendingClose = true
    return
  }
  rail.pendingClose = false

  if (prefersReducedMotion) {
    finishClosePiece()
    return
  }

  rail.openState = 'closing'
  rail.openT = 0
  wakeLoop()
}

function finishClosePiece() {
  const closedIdx = rail.openIndex
  rail.openState = 'closed'
  rail.openIndex = -1
  rail.openT = 0
  rail.flipped = false
  rail.flipAnim = null
  el.hangBackBtn.hidden = true
  el.detailCol.hidden = true
  el.shed.classList.remove('is-open-detail')

  if (closedIdx >= 0 && shedItems[closedIdx]) {
    shedItems[closedIdx].frontCanvas.style.opacity = '1'
    shedItems[closedIdx].backCanvas.style.opacity = '0'
    shedItems[closedIdx].btn.style.filter = ''
    if (!prefersReducedMotion) {
      shedItems[closedIdx].vel += 38
    }
  }
  renderShedFrame()
  wakeLoop()
}

function flipOpenPiece() {
  if (rail.openState !== 'open' || rail.openIndex < 0) return
  const nextFlipped = !rail.flipped
  rail.flipped = nextFlipped
  el.detailFlipBtn.textContent = nextFlipped ? 'SEE THE FRONT' : 'SEE THE BACK'

  if (prefersReducedMotion) {
    const item = shedItems[rail.openIndex]
    item.frontCanvas.style.opacity = nextFlipped ? '0' : '1'
    item.backCanvas.style.opacity = nextFlipped ? '1' : '0'
    return
  }
  rail.flipAnim = { t: 0, fromBack: !nextFlipped, toBack: nextFlipped }
  wakeLoop()
}

// ============================================================================
// 8. Section Two: The Looks Transitions & Flip
// ============================================================================

function stepLook(dir, manual = false) {
  if (manual) {
    looksState.autoDelay = 2.5
    looksState.autoTimer = 0
  }
  if (looksState.transition) {
    looksState.queuedDir = dir
    return
  }
  const n = LOOKS.length
  const next = (looksState.index + dir + n) % n
  looksState.frontFlipped = false
  looksState.flipAnim = null

  if (prefersReducedMotion) {
    looksState.index = next
    renderLooksPanel(next, { animateDrop: false })
    renderLooksModels()
    return
  }

  looksState.transition = {
    from: looksState.index,
    to: next,
    dir,
    t: 0,
    duration: 0.8,
    swappedPanel: false,
  }
  looksState.panelDropAnim = { phase: 'fall', t: 0 }
  wakeLoop()
}

function flipFrontModel() {
  if (looksState.transition) return
  looksState.autoDelay = 2.5
  looksState.autoTimer = 0
  const nextFlipped = !looksState.frontFlipped
  looksState.frontFlipped = nextFlipped

  if (prefersReducedMotion) {
    const node = looksState.modelNodes[looksState.index]
    node.frontCanvas.style.opacity = nextFlipped ? '0' : '1'
    node.backCanvas.style.opacity = nextFlipped ? '1' : '0'
    return
  }

  looksState.flipAnim = { t: 0, fromBack: !nextFlipped, toBack: nextFlipped }
  wakeLoop()
}

function slotTransformFor(slotPos) {
  // slotPos in [-2..2]: 0 = centre front, -1 = left side, +1 = right side
  const clamped = clamp(slotPos, -1, 1)
  let x
  if (clamped < 0) {
    x = lerp(layout.looksFrontX, layout.looksLeftX, -clamped)
  } else {
    x = lerp(layout.looksFrontX, layout.looksRightX, clamped)
  }
  const dist = Math.abs(clamped)
  const scale = lerp(1, 0.56, dist)
  return { x, scale }
}

function renderLooksModels() {
  const n = LOOKS.length
  const tr = looksState.transition
  const dragP = looksState.dragActive
    ? looksState.dragProgress
    : looksState.returnAnim
      ? lerp(looksState.returnAnim.fromProgress, 0, EASE_OPEN(clamp(looksState.returnAnim.t / looksState.returnAnim.duration, 0, 1)))
      : 0

  looksState.modelNodes.forEach((node, idx) => {
    const look = node.look
    const box = look.front.box
    const aspect = aspectOfBox(box)
    const fullH = layout.looksFrontH
    const fullW = fullH * aspect
    const centreNorm = (look.front.centreX - box[0]) / (box[2] - box[0])

    node.btn.style.width = `${fullW}px`
    node.btn.style.height = `${fullH}px`
    node.btn.style.transformOrigin = `${(centreNorm * 100).toFixed(2)}% 100%`

    // Back canvas is 1.2% taller aligned at bottom
    const backAspect = aspectOfBox(look.back.box)
    const backH = fullH * 1.012
    const backW = backH * backAspect
    node.backCanvas.style.width = `${backW}px`
    node.backCanvas.style.height = `${backH}px`

    let slotPos = relativeLookSlot(idx, looksState.index)
    let opacity = 0
    let blurPx = 0
    let zIndex = 1

    if (tr) {
      const p = EASE_LOOK(clamp(tr.t / tr.duration, 0, 1))
      const relFrom = relativeLookSlot(idx, tr.from)
      const relTo = relativeLookSlot(idx, tr.to)

      // Outer leaving model fades out in place; outer arriving model fades in on the right (never crosses stage)
      if (tr.dir === 1 && relFrom === -1) {
        slotPos = -1
        opacity = 1 - p
        zIndex = 2
      } else if (tr.dir === 1 && relTo === 1) {
        slotPos = 1
        opacity = p
        zIndex = 2
      } else if (tr.dir === -1 && relFrom === 1) {
        slotPos = 1
        opacity = 1 - p
        zIndex = 2
      } else if (tr.dir === -1 && relTo === -1) {
        slotPos = -1
        opacity = p
        zIndex = 2
      } else if (Math.abs(relFrom) <= 1 && Math.abs(relTo) <= 1) {
        slotPos = lerp(relFrom, relTo, p)
        opacity = 1
        const bell = Math.sin(p * Math.PI)
        if (relTo === 0) {
          // Arriving front model blurs up to 7u halfway through
          blurPx = 7 * layout.u * bell
          zIndex = 6
        } else if (relFrom === 0) {
          // Leaving front model blurs up to 2.4u
          blurPx = 2.4 * layout.u * bell
          zIndex = 5
        } else {
          zIndex = 3
        }
      } else {
        opacity = 0
      }
    } else {
      const shifted = slotPos + dragP
      if (Math.abs(slotPos) <= 1) {
        slotPos = clamp(shifted, -1, 1)
        opacity = 1
        zIndex = Math.abs(slotPos) < 0.35 ? 6 : 3
      } else if (dragP < 0 && slotPos === 2) {
        slotPos = 1
        opacity = clamp(-dragP * 2, 0, 1)
        zIndex = 2
      } else if (dragP > 0 && slotPos === -2) {
        slotPos = -1
        opacity = clamp(dragP * 2, 0, 1)
        zIndex = 2
      } else {
        opacity = 0
      }
    }

    // Apply flip blur on active front model
    if (!tr && idx === looksState.index && looksState.flipAnim) {
      const fp = clamp(looksState.flipAnim.t / 0.24, 0, 1)
      const bell = Math.sin(fp * Math.PI)
      blurPx = Math.max(blurPx, 5 * layout.u * bell)
      const backOpacity = looksState.flipAnim.toBack ? fp : 1 - fp
      node.frontCanvas.style.opacity = String(1 - backOpacity)
      node.backCanvas.style.opacity = String(backOpacity)
    } else if (idx !== looksState.index || tr) {
      node.frontCanvas.style.opacity = '1'
      node.backCanvas.style.opacity = '0'
    }

    const { x, scale } = slotTransformFor(slotPos)
    const left = x - centreNorm * fullW
    const top = layout.looksFloorY - fullH

    node.btn.style.opacity = String(opacity)
    node.btn.style.pointerEvents = opacity > 0.2 ? 'auto' : 'none'
    node.btn.style.zIndex = String(zIndex)
    node.btn.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : ''
    node.btn.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
  })
}

// ============================================================================
// 9. Tote Animation Sequence (Both Sections + Queue)
// ============================================================================

function computeToteTargetRect(section) {
  const toteAspect = aspectOfBox(TOTE_BOXES.tote)
  if (section === 'shed') {
    const r = el.shed.getBoundingClientRect()
    const h = (layout.compact ? 230 : 348) * layout.u
    const w = h * toteAspect
    const cx = layout.compact ? r.left + r.width * 0.5 : r.left + r.width * 0.545
    const bottom = r.bottom - (layout.compact ? 24 : 46) * layout.u
    return { x: cx - w * 0.5, y: bottom - h, w, h }
  }
  const sr = el.looksStage.getBoundingClientRect()
  const h = (layout.compact ? 210 : 300) * layout.u
  const w = h * toteAspect
  const cx = layout.compact ? sr.left + sr.width * 0.5 : sr.left + sr.width * 0.775
  const floorY = layout.compact ? sr.top + layout.looksFloorY : sr.top + layout.looksFloorY
  return { x: cx - w * 0.5, y: floorY - h, w, h }
}

function addItemToCartData(garmentId, size) {
  const existing = cart.find((c) => c.garmentId === garmentId && c.size === size)
  if (existing) existing.qty += 1
  else cart.push({ garmentId, size, qty: 1 })
}

function totalCartCount() {
  return cart.reduce((sum, c) => sum + c.qty, 0)
}

function setButtonAddingState(btn, state, originalLabel = 'ADD') {
  if (!btn) return
  btn.classList.remove('is-adding', 'is-added')
  if (state === 'adding') {
    btn.classList.add('is-adding')
    if (btn === el.kitBtn) el.kitBtnLabel.textContent = 'ADDING'
    else btn.textContent = 'ADDING'
  } else if (state === 'added') {
    btn.classList.add('is-added')
    if (btn === el.kitBtn) el.kitBtnLabel.textContent = 'ADDED'
    else btn.textContent = 'ADDED'
  } else {
    if (btn === el.kitBtn) el.kitBtnLabel.textContent = 'ADD THE WHOLE KIT'
    else btn.textContent = originalLabel
  }
}

function enqueueToteItems(items) {
  const filtered = items.filter((it) => !toteAnim.inflightIds.has(it.garmentId))
  if (!filtered.length) return

  filtered.forEach((it) => {
    toteAnim.inflightIds.add(it.garmentId)
    it.originalLabel = it.triggerBtn === el.detailAddBtn ? 'ADD TO TOTE' : 'ADD'
    setButtonAddingState(it.triggerBtn, 'adding', it.originalLabel)
  })

  if (prefersReducedMotion) {
    filtered.forEach((it) => {
      addItemToCartData(it.garmentId, it.size)
      setButtonAddingState(it.triggerBtn, 'added', it.originalLabel)
      toteAnim.inflightIds.delete(it.garmentId)
      window.setTimeout(() => setButtonAddingState(it.triggerBtn, 'idle', it.originalLabel), 900)
    })
    updateToteCounterDOM(false)
    renderDrawer()
    return
  }

  toteAnim.queue.push(filtered)
  if (!toteAnim.active) {
    startNextToteBatch()
  }
  wakeLoop()
}

function startNextToteBatch() {
  if (!toteAnim.queue.length) {
    toteAnim.active = false
    toteAnim.phase = 'idle'
    el.toteRig.style.opacity = '0'
    el.toteBunchCanvas.style.opacity = '0'
    el.flyGarmentCanvas.style.opacity = '0'
    if (rail.pendingClose) {
      closePiece()
    }
    return
  }

  const batch = toteAnim.queue.shift()
  toteAnim.active = true
  toteAnim.currentBatch = batch
  toteAnim.section = batch[0].section
  toteAnim.phase = 'rising'
  toteAnim.phaseT = 0
  toteAnim.activeFlights = []
  toteAnim.nextSpawnIdx = 0
  toteAnim.spawnTimer = 0
  toteAnim.squashT = 0

  const rect = computeToteTargetRect(toteAnim.section)
  toteAnim.toteX = rect.x
  toteAnim.toteY = rect.y
  toteAnim.toteW = rect.w
  toteAnim.toteH = rect.h

  el.toteRig.style.width = `${rect.w}px`
  el.toteRig.style.height = `${rect.h}px`
  el.toteWordmark.style.fontSize = `${(rect.w * 0.27).toFixed(1)}px`
  el.toteBunchCanvas.style.opacity = '0'
  el.toteBunchCanvas.style.width = `${(rect.w * 0.74).toFixed(1)}px`
  el.toteBunchCanvas.style.bottom = `${((1 - 0.535) * 100).toFixed(2)}%`

  const backEntry = bitmaps.get('tote:back')
  const frontEntry = bitmaps.get('tote:front')
  if (backEntry) drawBitmapToCanvas(el.toteBackCanvas, backEntry)
  if (frontEntry) drawBitmapToCanvas(el.toteFrontCanvas, frontEntry)

  wakeLoop()
}

function showEmptyHangerFor(item, show) {
  const g = GARMENTS[item.garmentId]
  const hangerKey = g.trouser ? 'hanger:clip' : 'hanger:wood'
  const hangerEntry = bitmaps.get(hangerKey)

  if (item.section === 'shed') {
    const si = shedItems[item.garmentId]
    si.hiddenForTote = show
    if (show && hangerEntry) {
      drawBitmapToCanvas(el.shedEmptyHanger, hangerEntry)
      const box = layout.garmentBoxes[item.garmentId]
      const hw = (rail.openIndex === item.garmentId ? box.openW : box.w) * (g.trouser ? 0.85 : 0.78)
      const hh = hw / aspectOfBox(g.trouser ? TOTE_BOXES.clipHanger : TOTE_BOXES.woodHanger)
      const hx =
        rail.openIndex === item.garmentId
          ? box.openX + (box.openW - hw) * 0.5
          : box.x + rail.x + (box.w - hw) * 0.5
      const hy = rail.openIndex === item.garmentId ? box.openY : box.y
      el.shedEmptyHanger.style.width = `${hw}px`
      el.shedEmptyHanger.style.height = `${hh}px`
      el.shedEmptyHanger.style.transform = `translate3d(${hx}px, ${hy}px, 0)`
      el.shedEmptyHanger.style.opacity = '1'
    } else {
      el.shedEmptyHanger.style.opacity = '0'
    }
  } else if (item.panelGarment) {
    const pg = item.panelGarment
    pg.hiddenForTote = show
    if (show && hangerEntry) {
      drawBitmapToCanvas(pg.emptyHanger, hangerEntry)
      const hw = pg.w * (g.trouser ? 0.86 : 0.78)
      const hh = hw / aspectOfBox(g.trouser ? TOTE_BOXES.clipHanger : TOTE_BOXES.woodHanger)
      pg.emptyHanger.style.width = `${hw}px`
      pg.emptyHanger.style.height = `${hh}px`
      pg.emptyHanger.style.transform = `translate3d(${pg.x + (pg.w - hw) * 0.5}px, ${pg.y}px, 0)`
      pg.emptyHanger.style.opacity = '1'
    } else {
      pg.emptyHanger.style.opacity = '0'
    }
    positionPanelGarments()
  }
}

function launchSingleFlight(item) {
  let sourceRect
  if (item.section === 'shed') {
    sourceRect = shedItems[item.garmentId].btn.getBoundingClientRect()
  } else if (item.panelGarment) {
    sourceRect = item.panelGarment.btn.getBoundingClientRect()
  } else {
    sourceRect = { left: layout.vw * 0.5, top: layout.vh * 0.3, width: 120, height: 180 }
  }

  showEmptyHangerFor(item, true)

  const flyEntry =
    bitmaps.get(`garment:${item.garmentId}:fly`) || bitmaps.get(`garment:${item.garmentId}:front`)
  if (flyEntry) drawBitmapToCanvas(el.flyGarmentCanvas, flyEntry)

  toteAnim.activeFlights.push({
    item,
    t: 0,
    startX: sourceRect.left + sourceRect.width * 0.5,
    startY: sourceRect.top + sourceRect.height * 0.5,
    startW: sourceRect.width,
    startH: sourceRect.height,
    bunched: false,
    done: false,
  })
}

function updateToteCounterDOM(pop = true) {
  const count = totalCartCount()
  el.toteCount.textContent = String(count)
  el.navToteBtn.setAttribute('aria-label', `Open tote, ${count} ${count === 1 ? 'item' : 'items'}`)
  if (pop && !prefersReducedMotion) {
    toteAnim.counterPopT = 0
    wakeLoop()
  }
}

function stepToteAnim(dt) {
  // Counter pop (1.35 -> 1 in .35s)
  if (toteAnim.counterPopT >= 0) {
    toteAnim.counterPopT += dt
    const p = clamp(toteAnim.counterPopT / 0.35, 0, 1)
    const sc = lerp(1.35, 1, EASE_OPEN(p))
    el.toteCount.style.transform = `scale(${sc.toFixed(4)})`
    if (p >= 1) {
      toteAnim.counterPopT = -1
      el.toteCount.style.transform = ''
    }
  }

  if (!toteAnim.active) return false

  toteAnim.phaseT += dt
  if (toteAnim.squashT > 0) {
    toteAnim.squashT = Math.max(0, toteAnim.squashT - dt)
  }

  const squashPhase = toteAnim.squashT > 0 ? Math.sin((toteAnim.squashT / 0.24) * Math.PI) : 0
  const sx = 1 + 0.012 * squashPhase
  const sy = 1 - 0.012 * squashPhase

  if (toteAnim.phase === 'rising') {
    // Wait .12s, then rise from below floor over .62s turning from -13 deg to 0
    const riseProgress = clamp((toteAnim.phaseT - 0.12) / 0.62, 0, 1)
    const eased = EASE_TOTE(riseProgress)
    const startOffY = layout.vh - toteAnim.toteY + 40
    const curY = lerp(toteAnim.toteY + startOffY, toteAnim.toteY, eased)
    const rot = lerp(-13, 0, clamp(riseProgress * 1.15, 0, 1))
    el.toteRig.style.opacity = riseProgress > 0 ? '1' : '0'
    el.toteRig.style.transform = `translate3d(${toteAnim.toteX}px, ${curY}px, 0) rotate(${rot.toFixed(2)}deg)`

    // At .38s launch first garment flight
    if (toteAnim.phaseT >= 0.38 && toteAnim.nextSpawnIdx === 0) {
      launchSingleFlight(toteAnim.currentBatch[0])
      toteAnim.nextSpawnIdx = 1
      toteAnim.spawnTimer = 0
    }

    if (riseProgress >= 1) {
      toteAnim.phase = 'dropping'
      toteAnim.phaseT = 0
    }
  }

  if (toteAnim.phase === 'dropping') {
    el.toteRig.style.opacity = '1'
    el.toteRig.style.transform = `translate3d(${toteAnim.toteX}px, ${toteAnim.toteY}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`

    // Stagger subsequent kit pieces every .5s
    if (toteAnim.nextSpawnIdx < toteAnim.currentBatch.length) {
      toteAnim.spawnTimer += dt
      if (toteAnim.spawnTimer >= 0.5) {
        toteAnim.spawnTimer = 0
        launchSingleFlight(toteAnim.currentBatch[toteAnim.nextSpawnIdx])
        toteAnim.nextSpawnIdx += 1
      }
    }
  }

  // Update active garment flights (.56s fly + .26s hover + .40s drop)
  let anyFlightActive = false
  const rimCenterX = toteAnim.toteX + toteAnim.toteW * 0.5
  const rimTopY = toteAnim.toteY + toteAnim.toteH * 0.392

  for (const fl of toteAnim.activeFlights) {
    if (fl.done) continue
    anyFlightActive = true
    fl.t += dt

    const targetW = toteAnim.toteW * 0.84
    const targetH = (fl.startH / Math.max(1, fl.startW)) * targetW

    if (fl.t <= 0.56) {
      // Fly in a low arc (up to 70u), tilting up to 15 deg, shrinking to 84% of tote width
      const p = EASE_OPEN(clamp(fl.t / 0.56, 0, 1))
      const x = lerp(fl.startX, rimCenterX, p)
      const baseY = lerp(fl.startY, rimTopY - targetH * 0.35, p)
      const arcY = -Math.sin(p * Math.PI) * 70 * layout.u
      const w = lerp(fl.startW, targetW, p)
      const h = lerp(fl.startH, targetH, p)
      const tilt = Math.sin(p * Math.PI) * (rimCenterX >= fl.startX ? 15 : -15)

      el.flyGarmentCanvas.style.opacity = '1'
      el.flyGarmentCanvas.style.width = `${w}px`
      el.flyGarmentCanvas.style.height = `${h}px`
      el.flyGarmentCanvas.style.transform = `translate3d(${(x - w * 0.5).toFixed(1)}px, ${(baseY + arcY - h * 0.5).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`
    } else if (fl.t <= 0.82) {
      // Hang above rim for .26s
      const w = targetW
      const h = targetH
      el.flyGarmentCanvas.style.opacity = '1'
      el.flyGarmentCanvas.style.width = `${w}px`
      el.flyGarmentCanvas.style.height = `${h}px`
      el.flyGarmentCanvas.style.transform = `translate3d(${(rimCenterX - w * 0.5).toFixed(1)}px, ${(rimTopY - h * 0.85).toFixed(1)}px, 0)`
    } else if (fl.t <= 1.22) {
      // Drop into tote over .40s, folding as it goes; in last third show bunch + squash tote 1.2%
      const dp = clamp((fl.t - 0.82) / 0.4, 0, 1)
      const eased = EASE_OPEN(dp)
      const w = targetW * lerp(1, 0.72, eased)
      const h = targetH * lerp(1, 0.28, eased)
      const y = lerp(rimTopY - targetH * 0.35, rimTopY + toteAnim.toteH * 0.14, eased)

      el.flyGarmentCanvas.style.width = `${w}px`
      el.flyGarmentCanvas.style.height = `${h}px`
      el.flyGarmentCanvas.style.opacity = String(dp > 0.66 ? clamp(1 - (dp - 0.66) * 3, 0, 1) : 1)
      el.flyGarmentCanvas.style.transform = `translate3d(${(rimCenterX - w * 0.5).toFixed(1)}px, ${(y - h * 0.5).toFixed(1)}px, 0)`

      if (dp >= 0.66 && !fl.bunched) {
        fl.bunched = true
        toteAnim.squashT = 0.24
        const bunchEntry = bitmaps.get(`bunch:${fl.item.garmentId}`)
        if (bunchEntry) {
          drawBitmapToCanvas(el.toteBunchCanvas, bunchEntry)
          const bw = toteAnim.toteW * 0.74
          const bh = bw / aspectOfBox(BUNCH_BOXES[fl.item.garmentId])
          el.toteBunchCanvas.style.width = `${bw}px`
          el.toteBunchCanvas.style.height = `${bh}px`
          el.toteBunchCanvas.style.opacity = '1'
        }
        addItemToCartData(fl.item.garmentId, fl.item.size)
        renderDrawer()
      }
    } else {
      fl.done = true
      el.flyGarmentCanvas.style.opacity = '0'
    }
  }

  if (
    toteAnim.phase === 'dropping' &&
    toteAnim.nextSpawnIdx >= toteAnim.currentBatch.length &&
    !anyFlightActive
  ) {
    // All pieces in this batch dropped -> button reads ADDED, hold 1.1s then fly to navbar counter
    toteAnim.phase = 'hold'
    toteAnim.phaseT = 0
    toteAnim.currentBatch.forEach((it) => setButtonAddingState(it.triggerBtn, 'added', it.originalLabel))
  }

  if (toteAnim.phase === 'hold') {
    el.toteRig.style.transform = `translate3d(${toteAnim.toteX}px, ${toteAnim.toteY}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
    if (toteAnim.phaseT >= 1.1) {
      toteAnim.phase = 'flyout'
      toteAnim.phaseT = 0
      const counterRect = el.toteCount.getBoundingClientRect()
      toteAnim.flyoutStart = {
        cx: toteAnim.toteX + toteAnim.toteW * 0.5,
        cy: toteAnim.toteY + toteAnim.toteH * 0.5,
        tx: counterRect.left + counterRect.width * 0.5,
        ty: counterRect.top + counterRect.height * 0.5,
      }
    }
  }

  if (toteAnim.phase === 'flyout') {
    const p = clamp(toteAnim.phaseT / 0.42, 0, 1)
    const e = EASE_OPEN(p)
    const s = toteAnim.flyoutStart
    const cx = lerp(s.cx, s.tx, e)
    const cy = lerp(s.cy, s.ty, e)
    const sc = lerp(1, 0.12, e)
    const opacity = p > 0.72 ? clamp(1 - (p - 0.72) / 0.28, 0, 1) : 1

    el.toteRig.style.opacity = String(opacity)
    el.toteRig.style.transform = `translate3d(${(cx - toteAnim.toteW * 0.5).toFixed(1)}px, ${(cy - toteAnim.toteH * 0.5).toFixed(1)}px, 0) scale(${sc.toFixed(4)})`

    if (p >= 1) {
      updateToteCounterDOM(true)
      // Drop garments back onto their hangers in .45s and swing
      for (const it of toteAnim.currentBatch) {
        showEmptyHangerFor(it, false)
        toteAnim.inflightIds.delete(it.garmentId)
        setButtonAddingState(it.triggerBtn, 'idle', it.originalLabel)

        if (it.section === 'shed') {
          const si = shedItems[it.garmentId]
          si.dropBackAnim = { t: 0 }
          si.vel += 42
        } else if (it.panelGarment) {
          it.panelGarment.dropBackAnim = { t: 0 }
          it.panelGarment.vel += 42
        }
      }
      startNextToteBatch()
    }
  }

  return true
}

// ============================================================================
// 10. Shed Frame Render & Physics
// ============================================================================

function renderShedFrame() {
  const isOpen = rail.openState !== 'closed'
  const detailLeftEdge = layout.compact ? 0 : layout.vw - layout.margin - 404 * layout.u

  // Calculate open/close timing curves
  let headlineOpacity = 1
  let otherOpacity = 1
  let behindDetailOpacity = 1
  let barOpacity = 1
  let detailOpacity = 0
  let openMoveP = 0

  if (!rail.entranceDone && rail.entranceStarted) {
    headlineOpacity = clamp((rail.entranceT - 0.75) / 0.6, 0, 1)
  } else if (!rail.entranceStarted) {
    headlineOpacity = 0
  }

  if (rail.openState === 'opening') {
    const t = rail.openT
    headlineOpacity = 1 - clamp((t - 0.02) / 0.34, 0, 1)
    const fadeOtherP = clamp(t / 0.38, 0, 1)
    otherOpacity = lerp(1, 0.2, fadeOtherP)
    behindDetailOpacity = lerp(1, 0.07, fadeOtherP)
    barOpacity = lerp(1, 0.35, fadeOtherP)
    detailOpacity = clamp((t - 0.1) / 0.32, 0, 1)
    openMoveP = EASE_OPEN(clamp((t - 0.3) / 0.72, 0, 1))
  } else if (rail.openState === 'open') {
    headlineOpacity = 0
    otherOpacity = 0.2
    behindDetailOpacity = 0.07
    barOpacity = 0.35
    detailOpacity = 1
    openMoveP = 1
  } else if (rail.openState === 'closing') {
    const t = rail.openT
    const returnRailP = clamp(t / 0.4, 0, 1)
    detailOpacity = 1 - returnRailP
    otherOpacity = lerp(0.2, 1, returnRailP)
    behindDetailOpacity = lerp(0.07, 1, returnRailP)
    barOpacity = lerp(0.35, 1, returnRailP)
    openMoveP = 1 - EASE_OPEN(clamp((t - 0.34) / 0.6, 0, 1))
    headlineOpacity = clamp((t - 1.02) / 0.3, 0, 1)
  }

  el.shedHeadline.style.opacity = String(headlineOpacity)
  el.shedMetaLeft.style.opacity = String(headlineOpacity)
  el.shedMetaRight.style.opacity = String(headlineOpacity)
  el.shedRailBar.style.opacity = String(barOpacity)

  if (!el.detailCol.hidden) {
    el.detailCol.style.opacity = String(detailOpacity)
    el.hangBackBtn.style.opacity = String(detailOpacity)
  }

  shedItems.forEach((item, idx) => {
    const box = layout.garmentBoxes[idx]
    if (!box || !item.btn) return

    if (item.hiddenForTote) {
      item.btn.style.opacity = '0'
      item.btn.style.pointerEvents = 'none'
      return
    }

    let x = box.x + rail.x
    let y = box.y
    let w = box.w
    let h = box.h
    let rot = item.angle
    let opacity = 1
    let zIndex = 10

    // Entrance drop from above the screen (.9s each, starting at .1s and .075s apart)
    if (!rail.entranceDone) {
      if (!rail.entranceStarted) {
        opacity = 0
        y = -h - 80
      } else {
        const startAt = 0.1 + idx * 0.075
        const ep = clamp((rail.entranceT - startAt) / 0.9, 0, 1)
        const eased = EASE_DROP(ep)
        y = lerp(-h - 100, box.y, eased)
        opacity = ep > 0 ? 1 : 0
      }
    }

    // Drop back onto hanger after tote animation (.45s)
    if (item.dropBackAnim) {
      const dp = EASE_DROP(clamp(item.dropBackAnim.t / 0.45, 0, 1))
      y += lerp(-48 * layout.u, 0, dp)
      opacity *= dp
    }

    if (isOpen) {
      if (idx === rail.openIndex) {
        x = lerp(box.x + rail.x, box.openX, openMoveP)
        y = lerp(box.y, box.openY, openMoveP)
        w = lerp(box.w, box.openW, openMoveP)
        h = lerp(box.h, box.openH, openMoveP)
        const travelLean =
          Math.sin(openMoveP * Math.PI) * (box.openX >= box.x + rail.x ? -5 : 5)
        rot = item.angle + travelLean
        zIndex = 22

        // Front <-> back flip blur (.24s)
        if (rail.flipAnim) {
          const fp = clamp(rail.flipAnim.t / 0.24, 0, 1)
          const bell = Math.sin(fp * Math.PI)
          const blur = 5 * layout.u * bell
          item.btn.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : ''
          const backOp = rail.flipAnim.toBack ? fp : 1 - fp
          item.frontCanvas.style.opacity = String(1 - backOp)
          item.backCanvas.style.opacity = String(backOp)
        }
      } else {
        const sitsBehindDetail = !layout.compact && x + w > detailLeftEdge - 20 * layout.u
        opacity *= sitsBehindDetail ? behindDetailOpacity : otherOpacity
      }
    }

    item.btn.style.width = `${w}px`
    item.btn.style.height = `${h}px`
    item.btn.style.opacity = String(opacity)
    item.btn.style.pointerEvents = isOpen && idx !== rail.openIndex ? 'none' : 'auto'
    item.btn.style.zIndex = String(zIndex)
    item.btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(3)}deg)`
  })
}

function snapAllInstant() {
  if (rail.entranceStarted) {
    rail.entranceDone = true
    el.shedHeadline.style.opacity = rail.openState === 'closed' ? '1' : '0'
    el.shedMetaLeft.style.opacity = rail.openState === 'closed' ? '1' : '0'
    el.shedMetaRight.style.opacity = rail.openState === 'closed' ? '1' : '0'
  }
  shedItems.forEach((it) => {
    it.angle = 0
    it.vel = 0
    it.dropBackAnim = null
  })
  looksState.panelGarments.forEach((pg) => {
    pg.angle = 0
    pg.vel = 0
    pg.dropBackAnim = null
  })
  renderShedFrame()
  renderLooksModels()
  positionPanelGarments()
}

// ============================================================================
// 11. Single Shared Animation Loop (Capped at 34 ms, Auto-Sleep When Idle)
// ============================================================================

function stepPendulum(obj, push, dt) {
  if (prefersReducedMotion) {
    obj.angle = 0
    obj.vel = 0
    return false
  }
  obj.vel += (-68 * obj.angle - 7.2 * obj.vel + push) * dt
  obj.angle += obj.vel * dt
  if (obj.angle > 11) {
    obj.angle = 11
    if (obj.vel > 0) obj.vel = 0
  } else if (obj.angle < -11) {
    obj.angle = -11
    if (obj.vel < 0) obj.vel = 0
  }
  if (Math.abs(obj.angle) < 0.015 && Math.abs(obj.vel) < 0.06 && Math.abs(push) < 0.1) {
    obj.angle = 0
    obj.vel = 0
    return false
  }
  return true
}

function tick(now) {
  rafId = 0
  const dt = Math.min((now - lastTs) / 1000, 0.034)
  lastTs = now
  let needsNextFrame = false

  // 1. Shed rail horizontal smoothing & momentum
  const prevRailX = rail.x
  if (rail.dragging) {
    rail.x += (rail.targetX - rail.x) * (1 - Math.exp(-26 * dt))
    needsNextFrame = true
  } else {
    if (Math.abs(rail.vel) > 1) {
      rail.targetX = clamp(rail.targetX + rail.vel * dt, -layout.maxRailScroll, 0)
      rail.vel *= Math.exp(-3.4 * dt)
      if (rail.targetX === 0 || rail.targetX === -layout.maxRailScroll) rail.vel *= 0.4
      needsNextFrame = true
    } else {
      rail.vel = 0
    }
    const diff = rail.targetX - rail.x
    if (Math.abs(diff) > 0.25) {
      rail.x += diff * (1 - Math.exp(-14 * dt))
      needsNextFrame = true
    } else {
      rail.x = rail.targetX
    }
  }

  const railSpeedU = dt > 0 ? (rail.x - prevRailX) / dt / Math.max(0.5, layout.u) : 0
  const railPush = clamp(railSpeedU * 0.62, -520, 520)

  // 2. Entrance timeline
  if (rail.entranceStarted && !rail.entranceDone) {
    rail.entranceT += dt
    shedItems.forEach((it, idx) => {
      const landAt = 0.1 + idx * 0.075 + 0.9
      if (!it.landed && rail.entranceT >= landAt) {
        it.landed = true
        it.vel += (idx % 2 === 0 ? 1 : -1) * 44
      }
    })
    const totalEntrance = 0.1 + 11 * 0.075 + 0.95
    if (rail.entranceT >= totalEntrance) {
      rail.entranceDone = true
    } else {
      needsNextFrame = true
    }
  }

  // 3. Open / close garment timeline
  if (rail.openState === 'opening') {
    rail.openT += dt
    if (rail.openT >= 1.02) {
      rail.openState = 'open'
      rail.openT = 1.02
      if (!prefersReducedMotion && shedItems[rail.openIndex]) {
        shedItems[rail.openIndex].vel += 32
      }
    }
    needsNextFrame = true
  } else if (rail.openState === 'closing') {
    rail.openT += dt
    if (rail.openT >= 1.32) {
      finishClosePiece()
    } else {
      needsNextFrame = true
    }
  }

  // 4. Open garment flip blur (.24s)
  if (rail.flipAnim) {
    rail.flipAnim.t += dt
    if (rail.flipAnim.t >= 0.24) {
      const item = shedItems[rail.openIndex]
      if (item) {
        item.btn.style.filter = ''
        item.frontCanvas.style.opacity = rail.flipAnim.toBack ? '0' : '1'
        item.backCanvas.style.opacity = rail.flipAnim.toBack ? '1' : '0'
      }
      rail.flipAnim = null
    } else {
      needsNextFrame = true
    }
  }

  // 5. Shed pendulums + drop-back animations
  for (let i = 0; i < shedItems.length; i += 1) {
    const it = shedItems[i]
    const activePush = rail.openState === 'closed' ? railPush : 0
    if (stepPendulum(it, activePush, dt)) needsNextFrame = true
    if (it.dropBackAnim) {
      it.dropBackAnim.t += dt
      if (it.dropBackAnim.t >= 0.45) it.dropBackAnim = null
      else needsNextFrame = true
    }
  }

  renderShedFrame()

  // 6. Looks transition, drag return, flip, panel rail & autoplay
  if (looksState.transition) {
    const tr = looksState.transition
    tr.t += dt
    // Panel text fades out & swaps within .36s
    const textFadeP = clamp(tr.t / 0.18, 0, 1)
    if (!tr.swappedPanel) {
      el.looksColumns.style.opacity = String(1 - textFadeP)
      if (tr.t >= 0.18) {
        tr.swappedPanel = true
        looksState.index = tr.to
        renderLooksPanel(tr.to, { animateDrop: true })
        el.looksColumns.style.opacity = '0'
      }
    } else {
      el.looksColumns.style.opacity = String(clamp((tr.t - 0.18) / 0.18, 0, 1))
    }

    if (tr.t >= tr.duration) {
      looksState.index = tr.to
      looksState.transition = null
      el.looksColumns.style.opacity = '1'
      if (looksState.queuedDir) {
        const nextDir = looksState.queuedDir
        looksState.queuedDir = 0
        stepLook(nextDir, false)
      }
    }
    needsNextFrame = true
  } else if (looksState.returnAnim) {
    looksState.returnAnim.t += dt
    if (looksState.returnAnim.t >= looksState.returnAnim.duration) {
      looksState.returnAnim = null
      looksState.dragProgress = 0
    } else {
      needsNextFrame = true
    }
  }

  if (looksState.flipAnim) {
    looksState.flipAnim.t += dt
    if (looksState.flipAnim.t >= 0.24) {
      const node = looksState.modelNodes[looksState.index]
      node.btn.style.filter = ''
      node.frontCanvas.style.opacity = looksState.flipAnim.toBack ? '0' : '1'
      node.backCanvas.style.opacity = looksState.flipAnim.toBack ? '1' : '0'
      looksState.flipAnim = null
    } else {
      needsNextFrame = true
    }
  }

  // Panel rail drop/fall animation
  if (looksState.panelDropAnim) {
    const pda = looksState.panelDropAnim
    pda.t += dt
    if (pda.phase === 'fall') {
      const fp = clamp(pda.t / 0.36, 0, 1)
      const eased = EASE_OPEN(fp)
      for (const pg of looksState.panelGarments) {
        pg.btn.style.opacity = String(1 - fp)
        pg.btn.style.transform = `translate3d(${pg.x}px, ${pg.y + eased * 180 * layout.u}px, 0)`
      }
      if (fp >= 1) looksState.panelDropAnim = null
      else needsNextFrame = true
    } else if (pda.phase === 'drop') {
      let anyDropping = false
      looksState.panelGarments.forEach((pg, idx) => {
        const startAt = 0.04 + idx * 0.09
        const dp = clamp((pda.t - startAt) / 0.5, 0, 1)
        const eased = EASE_DROP(dp)
        if (dp < 1) anyDropping = true
        else if (pg.vel === 0 && pda.t - startAt < 0.55) pg.vel += (idx % 2 === 0 ? 1 : -1) * 34
        pg.btn.style.opacity = dp > 0 ? '1' : '0'
        pg.btn.style.transform = `translate3d(${pg.x}px, ${lerp(-pg.h - 40, pg.y, eased)}px, 0) rotate(${pg.angle.toFixed(2)}deg)`
      })
      if (!anyDropping) looksState.panelDropAnim = null
      else needsNextFrame = true
    }
  } else {
    let anyPanelPendulum = false
    for (const pg of looksState.panelGarments) {
      if (stepPendulum(pg, 0, dt)) anyPanelPendulum = true
      if (pg.dropBackAnim) {
        pg.dropBackAnim.t += dt
        if (pg.dropBackAnim.t >= 0.45) pg.dropBackAnim = null
        else anyPanelPendulum = true
      }
    }
    if (anyPanelPendulum) {
      positionPanelGarments()
      needsNextFrame = true
    }
  }

  // Looks autoplay (holds 1s, waits while off-screen, hovered, turned, tote busy, or 2.5s after manual)
  if (
    !prefersReducedMotion &&
    looksState.inViewport &&
    !looksState.panelHovered &&
    !looksState.frontFlipped &&
    !looksState.transition &&
    !looksState.dragActive &&
    !toteAnim.active &&
    !drawerOpen
  ) {
    looksState.autoTimer += dt
    if (looksState.autoTimer >= looksState.autoDelay) {
      looksState.autoTimer = 0
      looksState.autoDelay = 1.0
      stepLook(1, false)
    }
    needsNextFrame = true
  }

  renderLooksModels()

  // 7. Tote sequence
  if (stepToteAnim(dt) || toteAnim.counterPopT >= 0) {
    needsNextFrame = true
  }

  // 8. Cursor label smooth trail (1 - e^(-13 dt))
  if (cursorState.hasPointer) {
    const k = 1 - Math.exp(-13 * dt)
    cursorState.x += (cursorState.tx - cursorState.x) * k
    cursorState.y += (cursorState.ty - cursorState.y) * k
    el.cursorPill.style.transform = `translate3d(${(cursorState.x - 34).toFixed(1)}px, ${(cursorState.y - 34).toFixed(1)}px, 0)`
    if (Math.hypot(cursorState.tx - cursorState.x, cursorState.ty - cursorState.y) > 0.4) {
      needsNextFrame = true
    }
  }

  // Deferred resize rebuild only when no movement is in flight
  if (
    resizePending &&
    !rail.dragging &&
    rail.openState !== 'opening' &&
    rail.openState !== 'closing' &&
    !looksState.transition &&
    !toteAnim.active
  ) {
    resizePending = false
    computeLayout()
    renderShedFrame()
    renderLooksPanel(looksState.index, { animateDrop: false })
    renderLooksModels()
  }

  if (needsNextFrame) {
    rafId = requestAnimationFrame(tick)
  }
}

// ============================================================================
// 12. Pointer, Wheel, Keyboard & Cursor Interactions
// ============================================================================

function setCursor(label, accent) {
  if (cursorState.label === label && cursorState.accent === accent && cursorState.visible === Boolean(label)) {
    return
  }
  cursorState.label = label
  cursorState.accent = accent
  cursorState.visible = Boolean(label)
  el.cursorPill.textContent = label
  el.cursorPill.classList.toggle('is-visible', cursorState.visible)
  el.cursorPill.classList.toggle('is-accent', accent)
}

function bindInteractions() {
  // Trailing mouse cursor
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    if (!cursorState.hasPointer) {
      cursorState.x = e.clientX
      cursorState.y = e.clientY
      cursorState.hasPointer = true
    }
    cursorState.tx = e.clientX
    cursorState.ty = e.clientY
    wakeLoop()

    const target = e.target
    if (
      target.closest('.nav') ||
      target.closest('.nav-dropdown') ||
      target.closest('.detail-col') ||
      target.closest('.hang-back-btn') ||
      target.closest('.tote-drawer') ||
      target.closest('.look-col') ||
      target.closest('.kit-btn') ||
      target.closest('.looks-caption')
    ) {
      setCursor('', false)
    } else if (target.closest('.panel-garment-btn')) {
      setCursor('ADD', true)
    } else if (target.closest('.garment-btn')) {
      const id = Number(target.closest('.garment-btn').dataset.garmentId)
      if (rail.openIndex === id && rail.openState === 'open') setCursor('TURN', false)
      else setCursor('VIEW', true)
    } else if (target.closest('.model-btn')) {
      // Handled per-model pointerenter
    } else if (target.closest('.shed-stage') && rail.openState === 'closed') {
      setCursor('DRAG', false)
    } else if (target.closest('.looks-stage')) {
      setCursor('DRAG', false)
    } else {
      setCursor('', false)
    }
  })

  document.addEventListener('pointerleave', () => setCursor('', false))

  // Navbar Menu toggle
  el.navMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    setMenuOpen(!menuOpen)
  })

  el.navDropdown.querySelectorAll('.nav-drop-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault()
      const targetId = link.dataset.scrollTarget
      setMenuOpen(false)
      document.getElementById(targetId)?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      })
    })
  })

  el.navBrand.addEventListener('click', (e) => {
    e.preventDefault()
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
  })

  // Shed Rail Dragging (and open-piece sideways flip drag)
  let openFlipDragStartX = null
  let openFlipTriggered = false

  el.shedStage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if (rail.openState === 'open') {
      if (e.target.closest('.garment-btn')) {
        openFlipDragStartX = e.clientX
        openFlipTriggered = false
      }
      return
    }
    if (rail.openState !== 'closed') return

    rail.pointerId = e.pointerId
    rail.dragging = true
    rail.dragMoved = false
    rail.dragStartX = e.clientX
    rail.dragStartY = e.clientY
    rail.dragOriginTarget = rail.targetX
    rail.lastPointerX = e.clientX
    rail.vel = 0
  })

  window.addEventListener('pointermove', (e) => {
    if (openFlipDragStartX !== null && !openFlipTriggered) {
      if (Math.abs(e.clientX - openFlipDragStartX) > 36) {
        openFlipTriggered = true
        rail.dragMoved = true
        flipOpenPiece()
      }
    }

    if (!rail.dragging || e.pointerId !== rail.pointerId) return
    const dx = e.clientX - rail.dragStartX
    const dy = e.clientY - rail.dragStartY

    if (!rail.dragMoved) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        // Vertical page scroll wins
        rail.dragging = false
        rail.pointerId = null
        return
      }
      if (Math.abs(dx) > 6) {
        rail.dragMoved = true
        if (!rail.hasDraggedOnce) {
          rail.hasDraggedOnce = true
          el.mobileDragPill.classList.add('is-dismissed')
        }
      }
    }

    if (rail.dragMoved) {
      const stepDx = e.clientX - rail.lastPointerX
      rail.vel = stepDx * 55
      rail.targetX = clamp(rail.dragOriginTarget + dx * 1.15, -layout.maxRailScroll, 0)
      rail.lastPointerX = e.clientX
      wakeLoop()
    }
  })

  const endRailDrag = () => {
    if (openFlipDragStartX !== null) {
      openFlipDragStartX = null
      window.setTimeout(() => {
        rail.dragMoved = false
      }, 40)
    }
    if (!rail.dragging) return
    rail.dragging = false
    rail.pointerId = null
    if (rail.dragMoved) {
      wakeLoop()
      window.setTimeout(() => {
        rail.dragMoved = false
      }, 40)
    }
  }
  window.addEventListener('pointerup', endRailDrag)
  window.addEventListener('pointercancel', endRailDrag)

  // Horizontal wheel scroll on The Shed rail (vertical wheel scrolls page normally)
  el.shedStage.addEventListener(
    'wheel',
    (e) => {
      if (rail.openState !== 'closed') return
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        e.preventDefault()
        rail.targetX = clamp(rail.targetX - e.deltaX * 1.15, -layout.maxRailScroll, 0)
        if (!rail.hasDraggedOnce) {
          rail.hasDraggedOnce = true
          el.mobileDragPill.classList.add('is-dismissed')
        }
        wakeLoop()
      }
    },
    { passive: false },
  )

  // Click on empty space hangs piece back
  el.shed.addEventListener('click', (e) => {
    if (rail.openState === 'open' && !e.target.closest('.garment-btn') && !e.target.closest('.detail-col') && !e.target.closest('.hang-back-btn')) {
      closePiece()
    }
  })

  el.hangBackBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    closePiece()
  })

  el.detailFlipBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    flipOpenPiece()
  })

  el.detailAddBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    if (rail.openIndex < 0) return
    enqueueToteItems([
      {
        section: 'shed',
        garmentId: rail.openIndex,
        size: selectedSizes[rail.openIndex],
        triggerBtn: el.detailAddBtn,
      },
    ])
  })

  // Looks Stage Drag / Swipe & Horizontal Wheel
  el.looksStage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if (looksState.transition) return
    looksState.dragPointerId = e.pointerId
    looksState.dragActive = true
    looksState.dragMoved = false
    looksState.dragStartX = e.clientX
    looksState.dragStartY = e.clientY
    looksState.dragProgress = 0
    looksState.returnAnim = null
  })

  window.addEventListener('pointermove', (e) => {
    if (!looksState.dragActive || e.pointerId !== looksState.dragPointerId) return
    const dx = e.clientX - looksState.dragStartX
    const dy = e.clientY - looksState.dragStartY
    if (!looksState.dragMoved) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        looksState.dragActive = false
        looksState.dragPointerId = null
        return
      }
      if (Math.abs(dx) > 6) {
        looksState.dragMoved = true
      }
    }
    if (looksState.dragMoved) {
      looksState.dragProgress = clamp(dx / Math.max(160, layout.looksStageW * 0.55), -1, 1)
      wakeLoop()
    }
  })

  const endLooksDrag = () => {
    if (!looksState.dragActive) return
    looksState.dragActive = false
    looksState.dragPointerId = null
    if (looksState.dragMoved) {
      const p = looksState.dragProgress
      looksState.dragProgress = 0
      if (Math.abs(p) > 0.16) {
        stepLook(p < 0 ? 1 : -1, true)
      } else {
        looksState.returnAnim = { fromProgress: p, t: 0, duration: 0.55 }
        wakeLoop()
      }
      window.setTimeout(() => {
        looksState.dragMoved = false
      }, 40)
    }
  }
  window.addEventListener('pointerup', endLooksDrag)
  window.addEventListener('pointercancel', endLooksDrag)

  let looksWheelCooldown = 0
  el.looksStage.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 12) {
        e.preventDefault()
        const now = performance.now()
        if (now - looksWheelCooldown > 360) {
          looksWheelCooldown = now
          stepLook(e.deltaX > 0 ? 1 : -1, true)
        }
      }
    },
    { passive: false },
  )

  el.looksPanel.addEventListener('pointerenter', () => {
    looksState.panelHovered = true
  })
  el.looksPanel.addEventListener('pointerleave', () => {
    looksState.panelHovered = false
    wakeLoop()
  })

  // ADD THE WHOLE KIT
  el.kitBtn.addEventListener('click', () => {
    looksState.autoDelay = 2.5
    looksState.autoTimer = 0
    const look = LOOKS[looksState.index]
    const items = look.pieces.map((garmentId, idx) => ({
      section: 'looks',
      garmentId,
      size: selectedSizes[garmentId],
      triggerBtn: el.kitBtn,
      panelGarment: looksState.panelGarments[idx],
      isKit: true,
    }))
    enqueueToteItems(items)
  })

  // Global Click & Keyboard Shortcuts
  document.addEventListener('click', (e) => {
    if (menuOpen && !e.target.closest('.nav-dropdown') && !e.target.closest('.nav-menu-btn')) {
      setMenuOpen(false)
    }
  })

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (drawerOpen) {
        setDrawerOpen(false)
        return
      }
      if (menuOpen) {
        setMenuOpen(false)
        return
      }
      if (rail.openState === 'open' || rail.openState === 'opening') {
        closePiece()
      }
      return
    }

    if (drawerOpen) return
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return

    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const shedRect = el.shed.getBoundingClientRect()
      const looksRect = el.looks.getBoundingClientRect()
      if (looksRect.top < layout.vh * 0.5 && looksRect.bottom > layout.vh * 0.3) {
        e.preventDefault()
        stepLook(e.key === 'ArrowRight' ? 1 : -1, true)
      } else if (shedRect.bottom > layout.vh * 0.3 && rail.openState === 'closed') {
        e.preventDefault()
        const delta = (e.key === 'ArrowRight' ? -260 : 260) * layout.u
        rail.targetX = clamp(rail.targetX + delta, -layout.maxRailScroll, 0)
        wakeLoop()
      }
    }
  })

  // IntersectionObserver for Looks autoplay
  const looksObserver = new IntersectionObserver(
    (entries) => {
      looksState.inViewport = Boolean(entries[0]?.isIntersecting)
      if (looksState.inViewport) {
        looksState.autoTimer = 0
        wakeLoop()
      }
    },
    { threshold: 0.35 },
  )
  looksObserver.observe(el.looks)

  // Real Resize handling (never rebuild mid-move)
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      if (Math.abs(window.innerWidth - layout.vw) < 2 && Math.abs(window.innerHeight - layout.vh) < 2) {
        return
      }
      resizePending = true
      wakeLoop()
    }, 120)
  })
}

function setMenuOpen(open) {
  menuOpen = open
  el.navMenuBtn.classList.toggle('is-open', open)
  el.navMenuBtn.setAttribute('aria-expanded', String(open))
  el.navMenuBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu')
  if (open) {
    el.navDropdown.hidden = false
    requestAnimationFrame(() => el.navDropdown.classList.add('is-open'))
  } else {
    el.navDropdown.classList.remove('is-open')
    window.setTimeout(() => {
      if (!menuOpen) el.navDropdown.hidden = true
    }, 260)
  }
}

// ============================================================================
// 13. LOAMY Tote Drawer & Shared TRAMA Backend Checkout
// ============================================================================

function setDrawerOpen(open) {
  drawerOpen = open
  el.navToteBtn.setAttribute('aria-expanded', String(open))
  el.drawerBackdrop.hidden = !open
  el.toteDrawer.hidden = !open
  if (open) {
    drawerOpenedAt = Date.now()
    renderDrawer()
  } else {
    wakeLoop()
  }
}

function renderDrawer() {
  el.drawerList.innerHTML = ''
  if (!cart.length) {
    const empty = document.createElement('li')
    empty.className = 'drawer-item'
    empty.innerHTML = '<p class="cap">YOUR TOTE IS EMPTY. PICK A PIECE FROM THE SHED.</p>'
    el.drawerList.appendChild(empty)
  } else {
    cart.forEach((entry, idx) => {
      const g = GARMENTS[entry.garmentId]
      const li = document.createElement('li')
      li.className = 'drawer-item'
      li.innerHTML = `
        <div>
          <p class="drawer-item-title">${g.name}</p>
          <p class="drawer-item-meta">Size ${entry.size} · ${formatEur(g.price)} each</p>
        </div>
        <div class="drawer-item-controls">
          <button type="button" class="drawer-qty-btn" data-act="dec" data-idx="${idx}" aria-label="Decrease quantity">−</button>
          <span class="cap">${entry.qty}</span>
          <button type="button" class="drawer-qty-btn" data-act="inc" data-idx="${idx}" aria-label="Increase quantity">+</button>
        </div>
      `
      el.drawerList.appendChild(li)
    })
  }

  const subtotal = cart.reduce((sum, entry) => sum + GARMENTS[entry.garmentId].price * entry.qty, 0)
  const discountAmt = appliedCoupon ? subtotal * (appliedCoupon.discountPercent / 100) : 0
  const total = Math.max(0, subtotal - discountAmt)

  el.drawerSubtotal.textContent = formatEur(subtotal)
  el.drawerDiscountRow.hidden = !appliedCoupon
  el.drawerDiscount.textContent = `−${formatEur(discountAmt)}`
  el.drawerTotal.textContent = formatEur(total)
  el.drawerSubmitBtn.disabled = !cart.length
}

async function syncWithSharedBackend() {
  try {
    const data = await loamyApi.listProducts()
    const products = Array.isArray(data?.products) ? data.products : []
    backendState.connected = true
    backendState.products = products
    backendState.byGarmentId.clear()

    // Match LOAMY garments to shared PostgreSQL products by slug/name, or fallback to live backend catalog items
    GARMENTS.forEach((g, idx) => {
      const exact = products.find(
        (p) =>
          p.slug?.toLowerCase() === g.slug ||
          p.name?.toLowerCase() === g.name.toLowerCase(),
      )
      if (exact) {
        backendState.byGarmentId.set(g.id, exact)
      } else if (products.length > 0) {
        backendState.byGarmentId.set(g.id, products[idx % products.length])
      }
    })

    el.backendSyncStatus.textContent = products.length
      ? `CONNECTED TO SHARED BACKEND · ${products.length} LIVE CATALOG ${products.length === 1 ? 'ITEM' : 'ITEMS'}`
      : 'CONNECTED TO SHARED BACKEND · READY'
  } catch {
    backendState.connected = false
    el.backendSyncStatus.textContent = 'SHARED BACKEND OFFLINE · LOCAL TOTE ACTIVE'
  }
}

function bindDrawer() {
  el.navToteBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    setDrawerOpen(!drawerOpen)
  })
  el.drawerCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    setDrawerOpen(false)
  })
  el.drawerBackdrop.addEventListener('click', (e) => {
    e.stopPropagation()
    setDrawerOpen(false)
  })

  el.drawerList.addEventListener('click', (e) => {
    const btn = e.target.closest('.drawer-qty-btn')
    if (!btn) return
    const idx = Number(btn.dataset.idx)
    const entry = cart[idx]
    if (!entry) return
    if (btn.dataset.act === 'inc') entry.qty += 1
    else {
      entry.qty -= 1
      if (entry.qty <= 0) cart.splice(idx, 1)
    }
    updateToteCounterDOM(false)
    renderDrawer()
  })

  el.drawerPromoBtn.addEventListener('click', async () => {
    const code = el.drawerPromoInput.value.trim().toUpperCase()
    if (!code) return
    el.drawerPromoMsg.textContent = 'VERIFYING…'
    try {
      const res = await loamyApi.validateCoupon(code)
      if (res.valid) {
        appliedCoupon = { code: res.code, discountPercent: res.discountPercent }
        el.drawerPromoMsg.textContent = `${res.code} APPLIED · ${res.discountPercent}% OFF`
      } else {
        appliedCoupon = null
        el.drawerPromoMsg.textContent = 'CODE NOT ACTIVE'
      }
    } catch (err) {
      appliedCoupon = null
      el.drawerPromoMsg.textContent = (err.message || 'UNABLE TO VERIFY CODE').toUpperCase()
    }
    renderDrawer()
  })

  el.drawerCheckoutForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!cart.length) return
    el.drawerFeedback.hidden = true
    el.drawerFeedback.classList.remove('is-ok')
    el.drawerSubmitBtn.disabled = true
    el.drawerSubmitBtn.textContent = 'PLACING ORDER…'

    const fd = new FormData(e.currentTarget)
    const read = (k) => String(fd.get(k) ?? '').trim()

    try {
      if (!backendState.products.length) {
        await syncWithSharedBackend()
      }
      if (!backendState.products.length) {
        throw new Error(
          'No active products exist in the shared PostgreSQL database yet. Add at least one product in Studio Admin to submit live orders.',
        )
      }

      // Map tote items to valid in-stock backend product variants so PostgreSQL order creation succeeds cleanly
      const mappedItems = cart.map((entry) => {
        const bp = backendState.byGarmentId.get(entry.garmentId) || backendState.products[0]
        const availableVariant =
          (bp.variants || []).find((v) => v.size === entry.size && v.stock >= entry.qty) ||
          (bp.variants || []).find((v) => v.stock >= entry.qty) ||
          (bp.variants || [])[0]

        return {
          productId: bp.id,
          color: availableVariant?.color || bp.colors?.[0] || 'Charcoal',
          size: availableVariant?.size || 'M',
          qty: entry.qty,
        }
      })

      const res = await loamyApi.placeOrder(
        {
          customerName: read('name'),
          customerEmail: read('email'),
          customerPhone: read('phone'),
          shippingAddress: read('address'),
          shippingCity: read('city'),
          deliveryNotes: `LOAMY Tote: ${cart.map((c) => `${GARMENTS[c.garmentId].name} (${c.size}) x${c.qty}`).join(', ')}`,
          paymentMethod: 'Cash on Delivery',
          couponCode: appliedCoupon?.code || '',
          website: read('website'),
          items: mappedItems,
        },
        Date.now() - drawerOpenedAt,
      )

      cart.length = 0
      appliedCoupon = null
      el.drawerPromoInput.value = ''
      el.drawerPromoMsg.textContent = ''
      e.currentTarget.reset()
      updateToteCounterDOM(true)
      renderDrawer()

      el.drawerFeedback.textContent = `Order #${res.order.orderNumber} saved in the shared backend database.`
      el.drawerFeedback.classList.add('is-ok')
      el.drawerFeedback.hidden = false
    } catch (err) {
      el.drawerFeedback.textContent = err.message || 'Could not place order.'
      el.drawerFeedback.hidden = false
    } finally {
      el.drawerSubmitBtn.textContent = 'PLACE ORDER'
      el.drawerSubmitBtn.disabled = !cart.length
    }
  })
}

// ============================================================================
// 14. Boot
// ============================================================================

function boot() {
  computeLayout()
  buildShedDOM()
  buildLooksDOM()
  renderShedFrame()
  renderLooksPanel(0, { animateDrop: false })
  renderLooksModels()
  updateToteCounterDOM(false)
  bindInteractions()
  bindDrawer()
  startProgressiveAssetLoad()
  syncWithSharedBackend()
}

boot()
