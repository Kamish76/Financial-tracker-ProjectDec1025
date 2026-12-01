import { describe, it, expect } from 'vitest'
import { parseBulkBillText } from '@/lib/bulk-import/parser'
import {
  prepareHistorySamples,
  suggestCategory,
  tokenizeDescription,
} from '@/lib/bulk-import/categorizer'
import { extractClipboardImageFiles } from '@/lib/bulk-import/ocr'
import { pairColumnOcrLines, normalizeForOverlapCheck } from '@/lib/bulk-import/ocr-layout'

describe('parseBulkBillText', () => {
  it('parses Shopee multi-line blocks, strips UI noise, propagates dates, and extracts Order Total', () => {
    const raw = `
      My Purchases
      12 Nov 2026
      Order Received
      A6 Thermal Waybill Stickers 500pcs
      Variation: 100x150mm
      x2
      ₱245.00
      Buy Again
      Contact Seller
      Bubble Wrap Roll 50cm x 100m
      ₱380.00
      Shop Voucher -₱30.00
      Order Total: ₱595.00
    `

    const res = parseBulkBillText(raw)
    expect(res.items).toHaveLength(2)
    expect(res.items[0]).toMatchObject({
      description: 'A6 Thermal Waybill Stickers 500pcs',
      amount: 245,
      quantity: 2,
      occurredDate: '2026-11-12',
    })
    expect(res.items[1]).toMatchObject({
      description: 'Bubble Wrap Roll 50cm x 100m',
      amount: 380,
      occurredDate: '2026-11-12',
    })
    expect(res.detectedTotal).toBe(595)
    expect(res.warnings.length).toBe(1)
  })

  it('parses freeform lists with dashes, quantities @ unit price, bullets, and OCR P-prefix', () => {
    const raw = `
      - Thermal paper - 450
      2. 3x Packing Tape @ 55
      • P1,250.00 Barcode Scanner
      USB Hub: PHP 320.50
    `

    const res = parseBulkBillText(raw)
    expect(res.items).toHaveLength(4)
    expect(res.items[0]).toMatchObject({ description: 'Thermal paper', amount: 450 })
    expect(res.items[1]).toMatchObject({ description: 'Packing Tape', amount: 165, quantity: 3 })
    expect(res.items[2]).toMatchObject({ description: 'Barcode Scanner', amount: 1250 })
    expect(res.items[3]).toMatchObject({ description: 'USB Hub', amount: 320.5 })
  })

  it('parses TSV and CSV spreadsheet pastes with headers', () => {
    const tsv = `Date\tItem\tQty\tTotal\n2026-11-15\tKraft Mailer Box\t10\t₱420.00\n2026-11-16\tFragile Stickers\t2\t85.50`
    const res = parseBulkBillText(tsv)
    expect(res.items).toHaveLength(2)
    expect(res.items[0]).toMatchObject({
      description: 'Kraft Mailer Box',
      amount: 420,
      quantity: 10,
      occurredDate: '2026-11-15',
    })
    expect(res.items[1]).toMatchObject({
      description: 'Fragile Stickers',
      amount: 85.5,
      occurredDate: '2026-11-16',
    })
  })

  it('returns empty items cleanly for blank or noise-only input', () => {
    const res = parseBulkBillText('Order Received\nBuy Again\n   \n')
    expect(res.items).toHaveLength(0)
    expect(res.detectedTotal).toBeNull()
  })

  it('does not steal trailing model numbers when the price is on the next line', () => {
    const raw = `
      HP DeskJet 2320
      ₱3,499.00
      iPhone 15
      x2
      ₱45,000.00
    `
    const res = parseBulkBillText(raw)
    expect(res.items).toHaveLength(2)
    expect(res.items[0]).toMatchObject({ description: 'HP DeskJet 2320', amount: 3499 })
    expect(res.items[1]).toMatchObject({ description: 'iPhone 15', amount: 45000, quantity: 2 })
  })

  it('sums repeated Order Total lines across multiple orders unless Grand/Bill Total is present', () => {
    const multiOrder = `
      Item A - 250
      Order Total: ₱250.00
      Item B - 380
      Order Total: ₱380.00
      Item C - 120
      Order Total: ₱120.00
    `
    expect(parseBulkBillText(multiOrder).detectedTotal).toBe(750)

    const withGrandTotal = `${multiOrder}\nGrand Total: ₱700.00`
    expect(parseBulkBillText(withGrandTotal).detectedTotal).toBe(700)
  })
})

describe('suggestCategory', () => {
  const orgCategories = ['Packaging', 'Transportation', 'Food & Dining', 'Utilities', 'Other Expense']

  it('prioritizes Tier 1 saved rules and picks longest matching keyword', () => {
    const suggestion = suggestCategory('A6 Thermal Waybill Sticker Roll', {
      orgCategories,
      savedRules: [
        { keyword: 'sticker', category_name: 'Other Expense', tx_type: 'expense' },
        { keyword: 'thermal waybill', category_name: 'Packaging', tx_type: 'expense' },
      ],
      historySamples: [{ description: 'Thermal sticker', category: 'Utilities', type: 'expense_business' }],
      txKind: 'expense',
    })

    expect(suggestion).toEqual({
      category: 'Packaging',
      source: 'rule',
      matchedOn: 'thermal waybill',
    })
  })

  it('matches Tier 2 org history using token overlap while ignoring units and noise words', () => {
    expect(tokenizeDescription('500pcs Thermal Waybill Roll Shopee')).toEqual([
      'thermal',
      'waybill',
      'roll',
    ])

    const prepared = prepareHistorySamples([
      { description: 'A6 Thermal Waybill Paper', category: 'Packaging', type: 'expense_business' },
    ])
    const suggestion = suggestCategory('500pcs Thermal Waybill Roll', {
      orgCategories,
      savedRules: [],
      historySamples: prepared,
      txKind: 'expense',
    })

    expect(suggestion.category).toBe('Packaging')
    expect(suggestion.source).toBe('history')
  })

  it('falls back to Tier 3 built-in heuristics only when matching an existing org category', () => {
    const suggestion = suggestCategory('J&T Courier Fee', {
      orgCategories: ['Transportation', 'Other Expense'],
      savedRules: [],
      historySamples: [],
      txKind: 'expense',
    })

    expect(suggestion.category).toBe('Transportation')
    expect(suggestion.source).toBe('builtin')

    const unmatched = suggestCategory('Mystery Gadget XYZ', {
      orgCategories,
      savedRules: [],
      historySamples: [],
      txKind: 'expense',
    })
    expect(unmatched).toEqual({ category: '', source: 'none' })
  })

  it('matches verbose Shopee titles via Token-Affinity pooling and stemming on KYUBI-like history', () => {
    const kyubiCats = ['Filament', 'Materials', 'Equipment', 'Maintenance', 'Other Expense']
    const kyubiHistory = prepareHistorySamples([
      { description: 'cheap petg, black and whitee', category: 'Filament', type: 'expense_business' },
      { description: 'SUNLU pla+ yellow white', category: 'Filament', type: 'expense_business' },
      { description: 'keychain ring', category: 'Materials', type: 'expense_business' },
      { description: '100pcs NFC tags', category: 'Materials', type: 'expense_business' },
      { description: 'UPS AWP AID1000 PRO LCD 600w 1000VA', category: 'Equipment', type: 'expense_business' },
    ])

    const petg = suggestCategory('Bambu Lab PETG Basic Refilament 1.75mm 1kg for 3D...', {
      orgCategories: kyubiCats,
      savedRules: [],
      historySamples: kyubiHistory,
      txKind: 'expense',
    })
    expect(petg.category).toBe('Filament')
    expect(petg.source).toBe('history')

    const keychains = suggestCategory(
      '100Pcs Swivel Clasp Hooks with Round Loop for DIY Keychains...',
      {
        orgCategories: kyubiCats,
        savedRules: [],
        historySamples: kyubiHistory,
        txKind: 'expense',
      }
    )
    expect(keychains.category).toBe('Materials')
    expect(keychains.source).toBe('history')

    const battery = suggestCategory('[Official Store] PowMr 12V 30Ah LiFePO4 Battery Built-in...', {
      orgCategories: kyubiCats,
      savedRules: [],
      historySamples: kyubiHistory,
      txKind: 'expense',
    })
    expect(battery.category).toBe('Equipment')
    expect(battery.source).toBe('builtin')

    const shortFood = suggestCategory('Grab Food Lunch', {
      orgCategories: ['Food', 'Gas', 'Rent'],
      savedRules: [],
      historySamples: [],
      txKind: 'expense',
    })
    expect(shortFood.category).toBe('Food')
    expect(shortFood.source).toBe('history')

    const shortGas = suggestCategory('Petron Gas', {
      orgCategories: ['Food', 'Gas', 'Rent'],
      savedRules: [],
      historySamples: [],
      txKind: 'expense',
    })
    expect(shortGas.category).toBe('Gas')
    expect(shortGas.source).toBe('history')
  })
})

describe('extractClipboardImageFiles', () => {
  it('extracts image files from clipboardData.items while ignoring text items', () => {
    const imgFile = new File(['img'], 'shot.png', { type: 'image/png' })
    const clipboardData = {
      items: [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        { kind: 'file', type: 'image/png', getAsFile: () => imgFile },
      ],
      files: [imgFile],
    } as unknown as DataTransfer

    const result = extractClipboardImageFiles(clipboardData)
    expect(result).toHaveLength(1)
    expect(result[0]).toBe(imgFile)
  })

  it('falls back to clipboardData.files when items is empty', () => {
    const imgFile = new File(['img'], 'receipt.jpg', { type: 'image/jpeg' })
    const pdfFile = new File(['pdf'], 'bill.pdf', { type: 'application/pdf' })
    const clipboardData = {
      items: [],
      files: [pdfFile, imgFile],
    } as unknown as DataTransfer

    const result = extractClipboardImageFiles(clipboardData)
    expect(result).toHaveLength(1)
    expect(result[0]).toBe(imgFile)
  })
})

describe('pairColumnOcrLines (Shopee BNPL 2-column OCR)', () => {
  it('pairs 2-line wrapped titles with Y-aligned right-column prices and filters BNPL chrome', () => {
    const leftLines = [
      { text: 'Transaction total: 6 items', y0: 24, y1: 38, ym: 31 },
      { text: '©5 BNPL', y0: 86, y1: 118, ym: 102 },
      { text: '[24 Pcs] LED Candle Flameless', y0: 173, y1: 196, ym: 185 },
      { text: 'Light Tea Lamp Family Wedding.', y0: 206, y1: 232, ym: 219 },
      { text: '((200pcs/Pack) 5/6/8/10mm', y0: 293, y1: 319, ym: 306 },
      { text: 'Double Ring diy Connection', y0: 327, y1: 352, ym: 340 },
      { text: '[Official Store] PowMr 12V', y0: 413, y1: 437, ym: 425 },
      { text: '30Ah LiFePO4 Battery Built-in...', y0: 447, y1: 472, ym: 460 },
      { text: 'Bambu Lab PETG Basic', y0: 534, y1: 554, ym: 544 },
      { text: 'Refilament 1.75mm 1kg for 3D...', y0: 567, y1: 592, ym: 580 },
      { text: '100Pcs Swivel Clasp Hooks with', y0: 654, y1: 679, ym: 667 },
      { text: 'Round Loop for DIY Keychains...', y0: 687, y1: 712, ym: 700 },
      { text: 'Bambu Lab PETG Basic', y0: 775, y1: 795, ym: 785 },
      { text: 'Refilament 1.75mm 1kg for 3D...', y0: 807, y1: 833, ym: 820 },
      { text: 'Convert BNPL into instalr', y0: 895, y1: 914, ym: 905 },
    ]
    const rightLines = [
      { text: '0504', y0: 24, y1: 38, ym: 30 },
      { text: '129.08>', y0: 191, y1: 210, ym: 200 },
      { text: '79.1>', y0: 311, y1: 330, ym: 320 },
      { text: '1,886.03>', y0: 431, y1: 454, ym: 443 },
      { text: '718.43>', y0: 551, y1: 571, ym: 561 },
      { text: '438.32>', y0: 671, y1: 691, ym: 681 },
      { text: '359.22', y0: 792, y1: 812, ym: 802 },
    ]

    const paired = pairColumnOcrLines(leftLines, rightLines, 1024)
    expect(paired).toEqual([
      '[24 Pcs] LED Candle Flameless Light Tea Lamp Family Wedding. - ₱129.08',
      '((200pcs/Pack) 5/6/8/10mm Double Ring diy Connection - ₱79.10',
      '[Official Store] PowMr 12V 30Ah LiFePO4 Battery Built-in... - ₱1886.03',
      'Bambu Lab PETG Basic Refilament 1.75mm 1kg for 3D... - ₱718.43',
      '100Pcs Swivel Clasp Hooks with Round Loop for DIY Keychains... - ₱438.32',
      'Bambu Lab PETG Basic Refilament 1.75mm 1kg for 3D... - ₱359.22',
    ])

    const parsed = parseBulkBillText(paired.join('\n'))
    expect(parsed.items).toHaveLength(6)
    expect(parsed.items.map((i) => i.amount)).toEqual([
      129.08, 79.1, 1886.03, 718.43, 438.32, 359.22,
    ])
  })

  it('returns empty array when fewer than 2 right-column prices exist and normalizes overlap keys', () => {
    expect(
      pairColumnOcrLines(
        [{ text: 'Some receipt text', y0: 10, y1: 20, ym: 15 }],
        [{ text: '0504', y0: 10, y1: 20, ym: 15 }],
        800
      )
    ).toEqual([])

    expect(normalizeForOverlapCheck('【24 Pcs】 LED Candle...')).toBe('24 pcs led candle')
  })
})
