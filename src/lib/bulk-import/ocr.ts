'use client'

import { pairColumnOcrLines, type OcrPositionedLine } from './ocr-layout'

export type OcrProgress = {
  fileIndex: number
  totalFiles: number
  fileName: string
  status: string
  progress: number
}

export function extractClipboardImageFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return []

  const fromItems: File[] = []
  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i]
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) fromItems.push(file)
      }
    }
  }

  if (fromItems.length > 0) {
    return fromItems
  }

  if (clipboardData.files && clipboardData.files.length > 0) {
    return Array.from(clipboardData.files).filter((f) => f.type.startsWith('image/'))
  }

  return []
}

async function renderPreprocessedCrop(
  bitmap: ImageBitmap,
  crop: { x: number; y: number; w: number; h: number },
  scale: number
): Promise<Blob> {
  const targetW = Math.max(1, Math.round(crop.w * scale))
  const targetH = Math.max(1, Math.round(crop.h * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable')
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, targetW, targetH)

  // Grayscale + gentle linear contrast (1.2x - 25) matching empirical Shopee OCR tuning
  const imgData = ctx.getImageData(0, 0, targetW, targetH)
  const d = imgData.data
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    const v = Math.max(0, Math.min(255, Math.round(gray * 1.2 - 25)))
    d[i] = v
    d[i + 1] = v
    d[i + 2] = v
  }
  ctx.putImageData(imgData, 0, 0)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Failed to encode preprocessed image'))
    }, 'image/png')
  })
}

type TesseractBlocksData = {
  blocks?: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        text: string
        bbox: { y0: number; y1: number }
      }>
    }>
  }> | null
}

function extractBlocksToLines(data: TesseractBlocksData, scale: number): OcrPositionedLine[] {
  const lines: OcrPositionedLine[] = []
  for (const block of data.blocks || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        const text = line.text?.trim()
        if (!text) continue
        const y0 = line.bbox.y0 / scale
        const y1 = line.bbox.y1 / scale
        lines.push({
          text,
          y0,
          y1,
          ym: (y0 + y1) / 2,
        })
      }
    }
  }
  return lines
}

export async function extractTextFromImages(
  files: File[],
  onProgress?: (progress: OcrProgress) => void
): Promise<string> {
  if (!files || files.length === 0) return ''

  const { createWorker } = await import('tesseract.js')

  let activeIndex = 0
  let activeName = files[0]?.name || 'image'

  const worker = await createWorker('eng', 1, {
    logger: (msg) => {
      if (!onProgress) return
      const pct = typeof msg.progress === 'number' ? Math.round(msg.progress * 100) : 0
      onProgress({
        fileIndex: activeIndex,
        totalFiles: files.length,
        fileName: activeName,
        status: msg.status || 'recognizing text',
        progress: pct,
      })
    },
  })

  try {
    const blocks: string[] = []

    for (let i = 0; i < files.length; i++) {
      activeIndex = i
      activeName = files[i].name
      onProgress?.({
        fileIndex: i,
        totalFiles: files.length,
        fileName: activeName,
        status: 'preprocessing image',
        progress: 0,
      })

      await worker.setParameters({ tessedit_char_whitelist: '' })

      const bitmap = await createImageBitmap(files[i])
      try {
        let recognizedText = ''

        if (bitmap.height >= bitmap.width * 0.85) {
          const leftScale = 2
          const rightScale = 3

          const [leftBlob, rightBlob] = await Promise.all([
            renderPreprocessedCrop(
              bitmap,
              { x: 0, y: 0, w: Math.round(bitmap.width * 0.68), h: bitmap.height },
              leftScale
            ),
            renderPreprocessedCrop(
              bitmap,
              {
                x: Math.round(bitmap.width * 0.65),
                y: 0,
                w: Math.round(bitmap.width * 0.3),
                h: bitmap.height,
              },
              rightScale
            ),
          ])

          const leftRes = await worker.recognize(leftBlob, {}, { blocks: true })
          await worker.setParameters({ tessedit_char_whitelist: '0123456789.,>' })
          const rightRes = await worker.recognize(rightBlob, {}, { blocks: true })
          await worker.setParameters({ tessedit_char_whitelist: '' })

          const leftLines = extractBlocksToLines(leftRes.data, leftScale)
          const rightLines = extractBlocksToLines(rightRes.data, rightScale)
          const paired = pairColumnOcrLines(leftLines, rightLines, bitmap.height)

          if (paired.length >= 2) {
            recognizedText = paired.join('\n')
          }
        }

        if (!recognizedText) {
          const maxDim = Math.max(bitmap.width, bitmap.height)
          const fallbackScale = maxDim > 0 ? Math.min(2, 2800 / maxDim) : 1
          const fullBlob = await renderPreprocessedCrop(
            bitmap,
            { x: 0, y: 0, w: bitmap.width, h: bitmap.height },
            fallbackScale
          )
          const result = await worker.recognize(fullBlob)
          recognizedText = result.data.text?.trim() || ''
        }

        if (recognizedText) {
          blocks.push(recognizedText)
        }
      } finally {
        bitmap.close()
      }
    }

    return blocks.join('\n\n')
  } finally {
    await worker.terminate()
  }
}
