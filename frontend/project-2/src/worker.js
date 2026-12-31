// Web Worker for fetching transparent WebP sheets with CORS and cropping bitmaps off the main thread.
// Falls back cleanly if used on the main thread when Workers/OffscreenCanvas are blocked.

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  }
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function applyHangerClip(ctx, clip, drawX, drawY, drawW, drawH, drawFn) {
  if (!clip) {
    drawFn()
    return
  }
  const s = drawW / 460
  if (clip.type === 'poly') {
    ctx.save()
    ctx.beginPath()
    clip.points.forEach(([px, py], i) => {
      const x = drawX + px * s
      const y = drawY + py * s
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.closePath()
    ctx.clip()
    drawFn()
    ctx.restore()
    return
  }

  drawFn()

  if (clip.type === 'flat') {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = '#000'
    ctx.fillRect(drawX - 2, drawY - 2, drawW + 4, clip.y * s + 2)
    ctx.restore()
    return
  }

  if (clip.type === 'neck') {
    const leftX = drawX + clip.left * s
    const rightX = drawX + clip.right * s
    const midX = (leftX + rightX) * 0.5
    const sideY = drawY + clip.sideLow * s
    const centreY = drawY + clip.centre * s

    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.moveTo(leftX, drawY - 2)
    ctx.lineTo(rightX, drawY - 2)
    ctx.lineTo(rightX, sideY)
    ctx.quadraticCurveTo(midX, centreY, leftX, sideY)
    ctx.closePath()
    ctx.fill()
    // Also clear any hook pixels directly above the collar line
    ctx.fillRect(leftX, drawY - 2, rightX - leftX, Math.max(0, centreY - drawY))
    ctx.restore()
  }
}

export async function processSheetBatch(sheetBitmap, sheetMeta, jobs, useHalf = false) {
  const scaleCoord = useHalf && sheetMeta.halfW ? sheetMeta.halfW / sheetMeta.w : 1
  const results = []

  for (const job of jobs) {
    const [x1, y1, x2, y2] = job.box
    const sx = x1 * scaleCoord
    const sy = y1 * scaleCoord
    const sw = (x2 - x1) * scaleCoord
    const sh = (y2 - y1) * scaleCoord

    const targetH = Math.max(16, Math.round(job.targetHeightPx))
    const targetW = Math.max(16, Math.round((sw / sh) * targetH))

    const padL = job.shadow ? Math.ceil(job.shadow.padL) : 0
    const padT = job.shadow ? Math.ceil(job.shadow.padT) : 0
    const padR = job.shadow ? Math.ceil(job.shadow.padR) : 0
    const padB = job.shadow ? Math.ceil(job.shadow.padB) : 0

    const outW = targetW + padL + padR
    const outH = targetH + padT + padB
    const canvas = makeCanvas(outW, outH)
    const ctx = canvas.getContext('2d')

    const renderSource = () => {
      ctx.drawImage(sheetBitmap, sx, sy, sw, sh, padL, padT, targetW, targetH)
    }

    if (job.toteFront) {
      // Front copy of the tote: keep ONLY the front canvas below the rim (39.2% of tote height)
      // so clothes physically drop behind the front canvas while staying in front of the back wall & handles.
      const rimY = padT + targetH * 0.392
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, rimY, outW, outH - rimY)
      ctx.clip()
      renderSource()
      ctx.restore()
    } else if (job.shadow) {
      // Draw garment clipped (if needed) to an intermediate canvas first so shadow applies cleanly to clipped shape
      const tmp = makeCanvas(targetW, targetH)
      const tctx = tmp.getContext('2d')
      applyHangerClip(tctx, job.clip, 0, 0, targetW, targetH, () => {
        tctx.drawImage(sheetBitmap, sx, sy, sw, sh, 0, 0, targetW, targetH)
      })
      ctx.save()
      ctx.shadowColor = job.shadow.color
      ctx.shadowBlur = job.shadow.blur
      ctx.shadowOffsetX = job.shadow.ox
      ctx.shadowOffsetY = job.shadow.oy
      ctx.drawImage(tmp, padL, padT)
      ctx.restore()
    } else {
      applyHangerClip(ctx, job.clip, padL, padT, targetW, targetH, renderSource)
    }

    let bitmap = null
    if (typeof canvas.transferToImageBitmap === 'function') {
      bitmap = canvas.transferToImageBitmap()
    } else if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(canvas)
    } else {
      bitmap = canvas
    }

    results.push({
      key: job.key,
      quality: job.quality || 'full',
      bitmap,
      width: outW,
      height: outH,
      contentW: targetW,
      contentH: targetH,
      padL,
      padT,
      padR,
      padB,
    })
  }

  return results
}

if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async (event) => {
    const { batchId, url, sheetMeta, jobs, useHalf } = event.data
    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const blob = await response.blob()
      const sheetBitmap = await createImageBitmap(blob)
      const results = await processSheetBatch(sheetBitmap, sheetMeta, jobs, useHalf)
      sheetBitmap.close()
      const transferables = results.map((r) => r.bitmap).filter((b) => b && typeof b.close === 'function')
      self.postMessage({ batchId, ok: true, results }, transferables)
    } catch (err) {
      self.postMessage({ batchId, ok: false, error: err?.message || 'Sheet load failed' })
    }
  }
}
