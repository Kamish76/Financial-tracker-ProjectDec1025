'use client'

export type OcrProgress = {
  fileIndex: number
  totalFiles: number
  fileName: string
  status: string
  progress: number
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
        status: 'reading image',
        progress: 0,
      })

      const result = await worker.recognize(files[i])
      const text = result.data.text?.trim()
      if (text) {
        blocks.push(text)
      }
    }

    return blocks.join('\n\n')
  } finally {
    await worker.terminate()
  }
}
