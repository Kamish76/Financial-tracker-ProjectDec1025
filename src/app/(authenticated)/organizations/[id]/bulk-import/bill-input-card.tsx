'use client'

import {
  ClipboardPaste,
  ImagePlus,
  Loader2,
  RefreshCw,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { OcrProgress } from '@/lib/bulk-import/ocr'

type BillInputCardProps = {
  activeInputTab: 'text' | 'ocr'
  onTabChange: (tab: 'text' | 'ocr') => void
  rawText: string
  onRawTextChange: (val: string) => void
  expectedTotalInput: string
  onExpectedTotalChange: (val: string) => void
  hasRows: boolean
  onClear: () => void
  onParse: (mode: 'replace' | 'append') => void
  onOcrFiles: (files: FileList | null) => void
  onClipboardButtonClick: () => void
  isOcrRunning: boolean
  ocrProgress: OcrProgress | null
  ocrScreenshotCount: number
  showRawOcr: boolean
  onToggleRawOcr: () => void
  parseWarnings: string[]
}

export function BillInputCard({
  activeInputTab,
  onTabChange,
  rawText,
  onRawTextChange,
  expectedTotalInput,
  onExpectedTotalChange,
  hasRows,
  onClear,
  onParse,
  onOcrFiles,
  onClipboardButtonClick,
  isOcrRunning,
  ocrProgress,
  ocrScreenshotCount,
  showRawOcr,
  onToggleRawOcr,
  parseWarnings,
}: BillInputCardProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">1. Import Bill or Purchase List</CardTitle>
        <CardDescription>
          Nothing is saved yet — parsing only populates the review table below.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs
          value={activeInputTab}
          onValueChange={(v) => onTabChange(v as 'text' | 'ocr')}
        >
          <TabsList>
            <TabsTrigger value="text" className="gap-1.5">
              <ClipboardPaste className="h-4 w-4" />
              Paste Text / List
            </TabsTrigger>
            <TabsTrigger value="ocr" className="gap-1.5">
              <ImagePlus className="h-4 w-4" />
              Screenshots (Free OCR)
            </TabsTrigger>
          </TabsList>

          <TabsContent value="text" className="space-y-3 pt-3">
            <Textarea
              rows={7}
              value={rawText}
              onChange={(e) => onRawTextChange(e.target.value)}
              placeholder={`Paste Shopee / SPayLater orders, notes, or spreadsheet rows. Examples:\n12 Nov 2026\nA6 Thermal Waybill Stickers 500pcs - ₱245.00\n2x Bubble Wrap Roll @ 180\nPacking Tape 6pcs ₱150.00\nOrder Total: ₱755.00`}
              className="font-mono text-xs sm:text-sm"
            />
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="w-full sm:w-56">
                <Label htmlFor="expected-total" className="text-xs text-muted-foreground">
                  Expected Bill Total (optional check)
                </Label>
                <Input
                  id="expected-total"
                  type="number"
                  step="0.01"
                  value={expectedTotalInput}
                  onChange={(e) => onExpectedTotalChange(e.target.value)}
                  placeholder="e.g. 1450.00"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {rawText && (
                  <Button type="button" variant="ghost" size="sm" onClick={onClear}>
                    Clear
                  </Button>
                )}
                {hasRows && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onParse('append')}
                    disabled={!rawText.trim()}
                  >
                    Parse &amp; Append
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={() => onParse('replace')}
                  disabled={!rawText.trim()}
                  className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none"
                >
                  {hasRows ? 'Parse & Replace List' : 'Parse Items'}
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="ocr" className="space-y-3 pt-3">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:bg-muted/40 transition-colors">
              <ImagePlus className="h-8 w-8 text-muted-foreground mb-2" />
              <span className="text-sm font-medium text-foreground">
                {isOcrRunning
                  ? 'Reading screenshots locally in your browser...'
                  : 'Click to select screenshots, or press Cmd+V / Ctrl+V anywhere to paste'}
              </span>
              <span className="text-xs text-muted-foreground mt-1">
                100% local via Tesseract.js — no images leave your device, no AI API cost.
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={isOcrRunning}
                onChange={(e) => {
                  onOcrFiles(e.target.files)
                  e.target.value = ''
                }}
                className="hidden"
              />
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              {ocrScreenshotCount > 0 ? (
                <p className="text-xs text-muted-foreground">
                  <strong>{ocrScreenshotCount}</strong> screenshot
                  {ocrScreenshotCount === 1 ? '' : 's'} scanned — scroll down in Shopee and press{' '}
                  <kbd className="px-1 py-0.5 rounded bg-muted border border-border text-[11px]">
                    Cmd+V
                  </kbd>{' '}
                  /{' '}
                  <kbd className="px-1 py-0.5 rounded bg-muted border border-border text-[11px]">
                    Ctrl+V
                  </kbd>{' '}
                  to append the next part (overlapping items are auto-unchecked).
                </p>
              ) : (
                <span />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isOcrRunning}
                onClick={onClipboardButtonClick}
                className="gap-1.5 shrink-0 self-end sm:self-auto"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste Screenshot from Clipboard
              </Button>
            </div>

            {isOcrRunning && ocrProgress && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Image {ocrProgress.fileIndex + 1} of {ocrProgress.totalFiles}:{' '}
                    {ocrProgress.fileName}
                  </span>
                  <span className="text-muted-foreground">
                    {ocrProgress.status} ({ocrProgress.progress}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${ocrProgress.progress}%` }}
                  />
                </div>
              </div>
            )}

            {rawText && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={onToggleRawOcr}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {showRawOcr ? 'Hide extracted OCR text' : 'Inspect / edit extracted OCR text'}
                  </button>
                  {showRawOcr && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onParse('replace')}
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                      Re-parse Text
                    </Button>
                  )}
                </div>
                {showRawOcr && (
                  <Textarea
                    rows={5}
                    value={rawText}
                    onChange={(e) => onRawTextChange(e.target.value)}
                    className="font-mono text-xs"
                  />
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {parseWarnings.length > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 space-y-1">
            {parseWarnings.map((w, idx) => (
              <p key={idx} className="text-xs text-amber-800 dark:text-amber-300">
                • {w}
              </p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
