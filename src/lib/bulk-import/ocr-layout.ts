export type OcrPositionedLine = {
  text: string
  y0: number
  y1: number
  ym: number
}

const SHOPEE_LAYOUT_NOISE_RE =
  /^(transaction\s*total|convert\s*bnpl|instalments|installments|spaylater|my\s*purchases|order\s*received|buy\s*again|contact\s*seller|view\s*shop|shopee\s*guarantee|\d+%\s*cashback|cashback)\b/i

export function parseRightColumnPrice(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null

  // Match optional leading noise, digits with optional commas/decimals, optional trailing >
  const match = trimmed.match(/^[^0-9]*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(>?)$/)
  if (!match) return null

  const numStr = match[1]
  const hasChevron = match[2] === '>'
  const hasDecimalOrComma = /\.\d{1,2}$/.test(numStr) || numStr.includes(',')

  // Reject bare integers without decimals/commas AND without '>' (e.g. "0504" from "05 Nov - 04 Dec")
  if (!hasDecimalOrComma && !hasChevron) {
    return null
  }

  const parsed = Number(numStr.replace(/,/g, ''))
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return Number(parsed.toFixed(2))
}

export function isShopeeLayoutNoise(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.length <= 1) return true
  if (SHOPEE_LAYOUT_NOISE_RE.test(trimmed)) return true
  if (/\bbnpl\b/i.test(trimmed) && trimmed.length <= 16) return true
  if (/^\d{1,2}\s+[a-z]{3}\s*[-–]\s*\d{1,2}\s+[a-z]{3}$/i.test(trimmed)) return true
  return false
}

export function pairColumnOcrLines(
  leftLines: OcrPositionedLine[],
  rightLines: OcrPositionedLine[],
  imageHeight: number
): string[] {
  const anchors = rightLines
    .map((line) => ({
      ym: line.ym,
      price: parseRightColumnPrice(line.text),
    }))
    .filter((a): a is { ym: number; price: number } => a.price !== null)
    .sort((a, b) => a.ym - b.ym)

  if (anchors.length < 2) {
    return []
  }

  const spacings: number[] = []
  for (let i = 1; i < anchors.length; i++) {
    const gap = anchors[i].ym - anchors[i - 1].ym
    if (gap > 0) spacings.push(gap)
  }
  spacings.sort((a, b) => a - b)
  const medianSpacing =
    spacings.length > 0 ? spacings[Math.floor(spacings.length / 2)] : imageHeight * 0.12

  const maxDy = Math.min(imageHeight * 0.085, medianSpacing * 0.48)

  const buckets: OcrPositionedLine[][] = anchors.map(() => [])
  const cleanLeft = leftLines
    .filter((l) => !isShopeeLayoutNoise(l.text))
    .sort((a, b) => a.ym - b.ym)

  for (const left of cleanLeft) {
    let bestIdx = -1
    let bestDist = Infinity
    for (let i = 0; i < anchors.length; i++) {
      const dist = Math.abs(left.ym - anchors[i].ym)
      if (dist <= maxDy && dist < bestDist) {
        bestDist = dist
        bestIdx = i
      }
    }
    if (bestIdx !== -1) {
      buckets[bestIdx].push(left)
    }
  }

  const paired: string[] = []
  for (let i = 0; i < anchors.length; i++) {
    const group = buckets[i]
    if (group.length === 0) continue

    const desc = group
      .map((l) => l.text.trim())
      .join(' ')
      .replace(/\s+/g, ' ')
      .replace(/[|]+$/g, '')
      .trim()

    if (!desc || !/[a-z]/i.test(desc)) continue
    paired.push(`${desc} - ₱${anchors[i].price.toFixed(2)}`)
  }

  return paired.length >= 2 ? paired : []
}

export function normalizeForOverlapCheck(description: string): string {
  return description
    .toLowerCase()
    .replace(/[\[\]【】().,…!?/\\\-_:+*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
