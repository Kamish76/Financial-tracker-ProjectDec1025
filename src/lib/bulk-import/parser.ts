export type ParsedLineItem = {
  id: string
  description: string
  amount: number
  occurredDate: string | null
  rawLine: string
  quantity?: number
  isAdjustment?: boolean
  confidence: 'high' | 'medium' | 'low'
}

export type ParseBillResult = {
  items: ParsedLineItem[]
  detectedTotal: number | null
  skippedLines: string[]
  warnings: string[]
}

const SHOPEE_NOISE_EXACT = new Set([
  'order received',
  'completed',
  'to receive',
  'to ship',
  'to pay',
  'cancelled',
  'return/refund',
  'buy again',
  'contact seller',
  'rate',
  'rate now',
  'shopee guarantee',
  'my purchases',
  'view shop',
  'chat',
  'chat now',
  'preferred',
  'preferred+',
  'mall',
  'shopee mall',
  'fulfilled by shopee',
  'free shipping',
  'cod',
  'cash on delivery',
  'spaylater',
  'shopeepay',
  'delivered',
  'parcel has been delivered',
  'extend shopee guarantee',
  'view order details',
  'bnpl',
  'convert bnpl into instalments',
  'convert bnpl into installments',
])

const SHOPEE_NOISE_PREFIX =
  /^(order\s*(id|sn|no\.?|number)|tracking\s*(no\.?|number|#)?|payment\s*method|shipping\s*information|delivery\s*address|buyer\s*note|variation\s*:?\s*$|shop\s*voucher|platform\s*voucher|coins?\s*redeemed|transaction\s*total\s*:|\d+%\s*cashback)/i

const SUMMARY_TOTAL_RE =
  /^(order\s*total|total\s*payment|bill\s*total|grand\s*total|amount\s*due|total\s*amount|total\s*bill|merchandise\s*subtotal|subtotal)\b/i

const BILL_TOTAL_RE = /^(bill\s*total|grand\s*total|amount\s*due|total\s*bill)\b/i
const ORDER_TOTAL_RE = /^(order\s*total|total\s*payment|total\s*amount)\b/i
const SUBTOTAL_RE = /^(merchandise\s*subtotal|subtotal)\b/i

const CURRENCY_TOKEN_RE = /(?:₱|php|ph[p\s]|(?<![a-z])[prfb](?=\s?\d{1,3}(?:,\d{3})*\.\d{2}\b)|(?<![a-z])p(?=\s?\d))/i

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2))
}

function makeId(index: number): string {
  return `parsed-${index + 1}-${Math.random().toString(36).slice(2, 7)}`
}

function stripBulletPrefix(line: string): string {
  return line
    .replace(/^(?:[-*•▪◦]+|\d+[.)])\s+/, '')
    .replace(/\s*>\s*$/, '')
    .trim()
}

function cleanDescription(text: string): string {
  return text
    .replace(/^[-:|•–—\s]+/, '')
    .replace(/[-:|•–—\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null
  }
  const d = new Date(Date.UTC(year, month - 1, day))
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function extractDateFromText(text: string): { date: string | null; cleaned: string } {
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/)
  if (isoMatch) {
    const iso = toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
    if (iso) {
      return { date: iso, cleaned: text.replace(isoMatch[0], ' ').replace(/\s+/g, ' ').trim() }
    }
  }

  const dmyMonthMatch = text.match(
    /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(20\d{2})\b/i
  )
  if (dmyMonthMatch) {
    const m = MONTHS[dmyMonthMatch[2].toLowerCase()]
    const iso = m ? toIsoDate(Number(dmyMonthMatch[3]), m, Number(dmyMonthMatch[1])) : null
    if (iso) {
      return { date: iso, cleaned: text.replace(dmyMonthMatch[0], ' ').replace(/\s+/g, ' ').trim() }
    }
  }

  const mdyMonthMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/i
  )
  if (mdyMonthMatch) {
    const m = MONTHS[mdyMonthMatch[1].toLowerCase()]
    const iso = m ? toIsoDate(Number(mdyMonthMatch[3]), m, Number(mdyMonthMatch[2])) : null
    if (iso) {
      return { date: iso, cleaned: text.replace(mdyMonthMatch[0], ' ').replace(/\s+/g, ' ').trim() }
    }
  }

  const slashMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/)
  if (slashMatch) {
    const first = Number(slashMatch[1])
    const second = Number(slashMatch[2])
    const year = Number(slashMatch[3])
    // Prefer MM/DD/YYYY unless first > 12 (DD/MM/YYYY)
    const iso =
      first > 12 ? toIsoDate(year, second, first) : toIsoDate(year, first, second)
    if (iso) {
      return { date: iso, cleaned: text.replace(slashMatch[0], ' ').replace(/\s+/g, ' ').trim() }
    }
  }

  return { date: null, cleaned: text }
}

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/\s+/g, '').trim()
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num <= 0) return null
  return roundMoney(num)
}

function isStandaloneNoiseLine(line: string): boolean {
  const lower = line.toLowerCase().replace(/\s+/g, ' ').trim()
  if (!lower) return true
  if (SHOPEE_NOISE_EXACT.has(lower)) return true
  if (SHOPEE_NOISE_PREFIX.test(lower)) return true
  if (/^variation\s*:/i.test(lower)) return true
  if (/^\d+\s+items?$/i.test(lower)) return true
  return false
}

function parseQuantityOnlyLine(line: string): number | null {
  const m = line.match(/^(?:qty\s*:?\s*)?x?\s*(\d{1,4})\s*x?$/i)
  if (!m) return null
  if (!/x|qty/i.test(line)) return null
  const qty = Number(m[1])
  return Number.isFinite(qty) && qty > 0 ? qty : null
}

function parseStandalonePriceLine(line: string): number | null {
  const trimmed = line.trim()
  // Reject unit measurements like "500ml", "100pcs"
  if (/\d+\s*(?:pcs?|ml|g|kg|cm|mm|oz|l|gb|mb|mah|w|v)\b/i.test(trimmed)) {
    return null
  }

  // Currency-prefixed standalone price (including cautious OCR P/F/R before decimal price)
  const currencyMatch = trimmed.match(
    /^(?:₱|php|p\b|p(?=\d)|[fr](?=\s?\d{1,3}(?:,\d{3})*\.\d{2}$))\s*([0-9][0-9,]*(?:\.\d{1,2})?)$/i
  )
  if (currencyMatch) {
    return parseNumericToken(currencyMatch[1])
  }

  // Plain decimal or comma-formatted standalone price like "1,250.00" or "250.00"
  const plainMoneyMatch = trimmed.match(/^([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})|[0-9]+\.[0-9]{2})$/)
  if (plainMoneyMatch) {
    return parseNumericToken(plainMoneyMatch[1])
  }

  return null
}

function extractInlinePrice(line: string): {
  description: string
  amount: number
  quantity?: number
  confidence: 'high' | 'medium'
  weakTrailingNumber?: boolean
} | null {
  // 1. Quantity x Item @ UnitPrice OR Item x2 @ 120
  const qtyAtFront = line.match(
    /^(\d{1,4})\s*[x×]\s+(.+?)\s*@\s*(?:₱|php|p(?=\s?\d))?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/i
  )
  if (qtyAtFront) {
    const qty = Number(qtyAtFront[1])
    const unit = parseNumericToken(qtyAtFront[3])
    if (qty > 0 && unit !== null) {
      return {
        description: cleanDescription(qtyAtFront[2]),
        amount: roundMoney(qty * unit),
        quantity: qty,
        confidence: 'high',
      }
    }
  }

  const qtyAtMiddle = line.match(
    /^(.+?)\s+[x×](\d{1,4})\s*@\s*(?:₱|php|p(?=\s?\d))?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/i
  )
  if (qtyAtMiddle) {
    const qty = Number(qtyAtMiddle[2])
    const unit = parseNumericToken(qtyAtMiddle[3])
    if (qty > 0 && unit !== null) {
      return {
        description: cleanDescription(qtyAtMiddle[1]),
        amount: roundMoney(qty * unit),
        quantity: qty,
        confidence: 'high',
      }
    }
  }

  // 2. Trailing price with explicit separator or currency symbol: "Item - ₱250.00" or "Item: 250" or "Item ₱250.00"
  const trailingCurrency = line.match(
    /^(.+?)\s*(?:[-–—:|]\s*)?(?:₱|php|(?<![a-z])[pfr](?=\s?\d{1,3}(?:,\d{3})*\.\d{2}\b)|(?<![a-z])p(?=\s?\d))\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/i
  )
  if (trailingCurrency) {
    const amount = parseNumericToken(trailingCurrency[2])
    const desc = cleanDescription(trailingCurrency[1])
    if (amount !== null && desc.length > 0 && /[a-z]/i.test(desc)) {
      return { description: desc, amount, confidence: 'high' }
    }
  }

  // 3. Trailing plain number separated by dash/colon/whitespace: "Thermal paper - 450" or "Thermal paper 450.00"
  const trailingPlain = line.match(
    /^(.+?)(?:\s*[-–—:|]\s*|\s{1,})([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/
  )
  if (trailingPlain) {
    const rawDesc = trailingPlain[1]
    const rawNum = trailingPlain[2]
    // Avoid grabbing trailing model/year numbers unless separated by delimiter or formatted as money
    const hasDelimiter = /[-–—:|]\s*$/.test(rawDesc) || /\s[-–—:|]\s*$/.test(line.slice(0, line.length - rawNum.length))
    const looksLikeMoney = /\.\d{2}$/.test(rawNum) || /,/.test(rawNum)
    const numVal = parseNumericToken(rawNum)
    const desc = cleanDescription(rawDesc)
    if (
      numVal !== null &&
      desc.length > 0 &&
      /[a-z]/i.test(desc) &&
      (hasDelimiter || looksLikeMoney || numVal >= 10)
    ) {
      // Do not treat "Order 2026" as price 2026 unless formatted as money or separated
      if (!hasDelimiter && !looksLikeMoney && /^20\d{2}$/.test(rawNum)) {
        return null
      }
      return {
        description: desc,
        amount: numVal,
        confidence: hasDelimiter || looksLikeMoney ? 'high' : 'medium',
        weakTrailingNumber: !hasDelimiter && !looksLikeMoney,
      }
    }
  }

  // 4. Leading price: "₱450.00 Thermal paper" or "450 Thermal paper"
  const leadingPrice = line.match(
    /^(?:₱|php|p(?=\s?\d))?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s+(?:[-–—:]\s*)?(.+)$/i
  )
  if (leadingPrice) {
    const amount = parseNumericToken(leadingPrice[1])
    const desc = cleanDescription(leadingPrice[2])
    const hasCurrency = CURRENCY_TOKEN_RE.test(line.slice(0, 8))
    const looksLikeMoney = /\.\d{2}$/.test(leadingPrice[1]) || /,/.test(leadingPrice[1])
    if (
      amount !== null &&
      desc.length > 0 &&
      /[a-z]/i.test(desc) &&
      (hasCurrency || looksLikeMoney || amount >= 10)
    ) {
      return {
        description: desc,
        amount,
        confidence: hasCurrency || looksLikeMoney ? 'high' : 'medium',
      }
    }
  }

  return null
}

function splitDelimitedLine(line: string, delimiter: '\t' | ','): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((cell) => cell.trim())
  }
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function tryParseDelimitedTable(lines: string[]): ParseBillResult | null {
  const tsvCount = lines.filter((l) => l.includes('\t')).length
  const delimiter: '\t' | ',' | null =
    tsvCount >= 2
      ? '\t'
      : lines.length >= 2 &&
        lines[0].includes(',') &&
        /item|description|product|name/i.test(lines[0]) &&
        /amount|price|total|cost/i.test(lines[0])
      ? ','
      : null

  if (!delimiter) return null

  const rows = lines.map((l) => splitDelimitedLine(l, delimiter))
  const header = rows[0].map((h) => h.toLowerCase())

  let descIdx = header.findIndex((h) => /item|description|product|name|title/.test(h))
  let amountIdx = header.findIndex((h) => /total|amount|price|cost|subtotal/.test(h))
  let qtyIdx = header.findIndex((h) => /qty|quantity/.test(h))
  let dateIdx = header.findIndex((h) => /date|time|occurred/.test(h))
  const hasHeader = descIdx !== -1 && amountIdx !== -1

  if (!hasHeader) {
    // Infer columns from first data row
    const sample = rows[0]
    amountIdx = sample.findIndex((c) => parseStandalonePriceLine(c) !== null || /^\d+(?:\.\d{1,2})?$/.test(c))
    dateIdx = sample.findIndex((c) => extractDateFromText(c).date !== null)
    descIdx = sample.findIndex((_, idx) => idx !== amountIdx && idx !== dateIdx)
    qtyIdx = -1
  }

  if (descIdx === -1 || amountIdx === -1) return null

  const items: ParsedLineItem[] = []
  const skippedLines: string[] = []
  const startRow = hasHeader ? 1 : 0

  for (let i = startRow; i < rows.length; i++) {
    const row = rows[i]
    const rawLine = lines[i]
    const desc = cleanDescription(row[descIdx] || '')
    const rawAmt = (row[amountIdx] || '').replace(/^[₱p](?=\s?\d)/i, '').replace(/php/i, '').trim()
    const amount = parseNumericToken(rawAmt)

    if (!desc || amount === null) {
      skippedLines.push(rawLine)
      continue
    }

    const qty = qtyIdx !== -1 ? Number(row[qtyIdx]) : undefined
    const dateVal = dateIdx !== -1 ? extractDateFromText(row[dateIdx] || '').date : null

    items.push({
      id: makeId(items.length),
      description: desc,
      amount,
      occurredDate: dateVal,
      rawLine,
      quantity: qty && Number.isFinite(qty) && qty > 0 ? qty : undefined,
      confidence: 'high',
    })
  }

  return {
    items,
    detectedTotal: null,
    skippedLines,
    warnings: [],
  }
}

function hasUpcomingStandalonePrice(lines: string[], startIndex: number): boolean {
  const limit = Math.min(lines.length - 1, startIndex + 3)
  for (let j = startIndex + 1; j <= limit; j++) {
    const candidate = stripBulletPrefix(lines[j])
    if (!candidate || isStandaloneNoiseLine(candidate)) continue
    if (parseQuantityOnlyLine(candidate) !== null) continue
    return parseStandalonePriceLine(candidate) !== null
  }
  return false
}

export function parseBulkBillText(rawText: string): ParseBillResult {
  if (!rawText || !rawText.trim()) {
    return { items: [], detectedTotal: null, skippedLines: [], warnings: [] }
  }

  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (lines.length === 0) {
    return { items: [], detectedTotal: null, skippedLines: [], warnings: [] }
  }

  const tableResult = tryParseDelimitedTable(lines)
  if (tableResult && tableResult.items.length > 0) {
    return tableResult
  }

  const items: ParsedLineItem[] = []
  const skippedLines: string[] = []
  const warnings: string[] = []
  let billTotal: number | null = null
  let orderTotalSum = 0
  let orderTotalCount = 0
  let subtotalFallback: number | null = null
  let currentBlockDate: string | null = null

  let pendingTitle: { text: string; raw: string; date: string | null } | null = null
  let pendingQty: number | undefined

  const flushPendingAsSkipped = () => {
    if (pendingTitle) {
      skippedLines.push(pendingTitle.raw)
      pendingTitle = null
      pendingQty = undefined
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]
    const stripped = stripBulletPrefix(rawLine)

    if (!stripped) {
      continue
    }

    // Check negative discount / voucher lines before noise filtering
    const negativeMatch = stripped.match(/-\s*(?:₱|php|p(?=\s?\d))?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i)
    if (
      negativeMatch &&
      /\b(voucher|discount|coins|rebate|promo|less)\b/i.test(stripped)
    ) {
      const disc = parseNumericToken(negativeMatch[1])
      if (disc !== null) {
        warnings.push(
          `Detected discount/voucher line ("${stripped}") — use the Reconciliation adjustment button if your bill total differs.`
        )
      }
      continue
    }

    if (isStandaloneNoiseLine(stripped)) {
      continue
    }

    // Check summary total lines ("Order Total: ₱1,450.00")
    if (SUMMARY_TOTAL_RE.test(stripped)) {
      const totalMatch = stripped.match(/([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*$/)
      if (totalMatch) {
        const val = parseNumericToken(totalMatch[1])
        if (val !== null) {
          if (BILL_TOTAL_RE.test(stripped)) {
            billTotal = val
          } else if (ORDER_TOTAL_RE.test(stripped)) {
            orderTotalSum = roundMoney(orderTotalSum + val)
            orderTotalCount += 1
          } else if (SUBTOTAL_RE.test(stripped)) {
            subtotalFallback = val
          }
          flushPendingAsSkipped()
          continue
        }
      }
    }

    // Extract date if present
    const { date: lineDate, cleaned: lineWithoutDate } = extractDateFromText(stripped)
    if (lineDate) {
      currentBlockDate = lineDate
      if (!lineWithoutDate || /^(date|ordered\s*on|paid\s*on)\s*:?$/i.test(lineWithoutDate)) {
        continue
      }
    }

    const workingLine = lineDate ? lineWithoutDate : stripped
    if (!workingLine || isStandaloneNoiseLine(workingLine)) {
      continue
    }

    // Standalone quantity line (e.g. "x2")
    const qtyOnly = parseQuantityOnlyLine(workingLine)
    if (qtyOnly !== null) {
      if (pendingTitle) {
        pendingQty = qtyOnly
      }
      continue
    }

    // Standalone price line (e.g. "₱250.00") pairing with pendingTitle
    const standalonePrice = parseStandalonePriceLine(workingLine)
    if (standalonePrice !== null) {
      if (pendingTitle) {
        items.push({
          id: makeId(items.length),
          description: cleanDescription(pendingTitle.text),
          amount: standalonePrice,
          occurredDate: pendingTitle.date ?? currentBlockDate,
          rawLine: `${pendingTitle.raw} | ${rawLine}`,
          quantity: pendingQty,
          confidence: 'medium',
        })
        pendingTitle = null
        pendingQty = undefined
      } else {
        skippedLines.push(rawLine)
      }
      continue
    }

    // Single-line item + price
    const inline = extractInlinePrice(workingLine)
    if (inline && !(inline.weakTrailingNumber && hasUpcomingStandalonePrice(lines, i))) {
      flushPendingAsSkipped()
      items.push({
        id: makeId(items.length),
        description: inline.description,
        amount: inline.amount,
        occurredDate: lineDate ?? currentBlockDate,
        rawLine,
        quantity: inline.quantity,
        confidence: inline.confidence,
      })
      continue
    }

    // Otherwise treat as a potential multi-line Shopee item title if it has letters
    if (/[a-z]/i.test(workingLine) && workingLine.length >= 2) {
      flushPendingAsSkipped()
      pendingTitle = {
        text: workingLine,
        raw: rawLine,
        date: lineDate ?? currentBlockDate,
      }
      pendingQty = undefined
    } else {
      skippedLines.push(rawLine)
    }
  }

  flushPendingAsSkipped()

  const detectedTotal =
    billTotal !== null ? billTotal : orderTotalCount > 0 ? orderTotalSum : subtotalFallback

  return {
    items,
    detectedTotal,
    skippedLines,
    warnings,
  }
}
