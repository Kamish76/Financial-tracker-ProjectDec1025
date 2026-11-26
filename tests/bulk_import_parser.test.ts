import { describe, it, expect } from 'vitest'
import { parseBulkBillText } from '@/lib/bulk-import/parser'
import {
  prepareHistorySamples,
  suggestCategory,
  tokenizeDescription,
} from '@/lib/bulk-import/categorizer'
import { extractClipboardImageFiles } from '@/lib/bulk-import/ocr'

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
