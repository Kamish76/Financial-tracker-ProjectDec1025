export type CategoryRule = {
  id?: string
  keyword: string
  category_name: string
  tx_type?: 'income' | 'expense'
}

export type HistorySample = {
  description: string
  category: string
  type?: string
  tokens?: string[]
}

export type HistoryAffinityIndex = {
  tokenCatCounts: Map<string, Map<string, number>>
  tokenTotals: Map<string, number>
}

export type CategorySuggestion = {
  category: string
  source: 'rule' | 'history' | 'builtin' | 'none'
  matchedOn?: string
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'that',
  'this',
  'item',
  'items',
  'order',
  'orders',
  'shopee',
  'spaylater',
  'cod',
  'set',
  'pack',
  'packs',
  'pcs',
  'pc',
  'piece',
  'pieces',
  'new',
  'original',
  'quality',
  'high',
  'sale',
  'promo',
  'bundle',
  'buy',
  'basic',
  'official',
  'store',
  'built',
  'diy',
])

const BUILTIN_KEYWORD_GROUPS: Array<{
  keywords: string[]
  categoryStems: string[]
}> = [
  {
    keywords: ['filament', 'pla', 'petg', 'tpu', 'abs', 'refilament'],
    categoryStems: ['filament', 'materials', 'supplies'],
  },
  {
    keywords: [
      'bubble wrap',
      'pouch',
      'mailer',
      'polymailer',
      'waybill',
      'thermal',
      'sticker',
      'tape',
      'carton',
      'corrugated',
      'box',
      'packaging',
      'kraft',
      'label',
      'stretch film',
    ],
    categoryStems: ['packaging', 'supplies', 'office supplies', 'materials', 'operations'],
  },
  {
    keywords: [
      'shipping',
      'delivery',
      'courier',
      'lalamove',
      'grab',
      'j&t',
      'jnt',
      'flash express',
      'freight',
      'gas',
      'fuel',
      'toll',
      'parking',
    ],
    categoryStems: ['shipping', 'transportation', 'delivery', 'logistics', 'travel'],
  },
  {
    keywords: [
      'coffee',
      'meal',
      'lunch',
      'dinner',
      'snack',
      'drinks',
      'water',
      'pantry',
      'grocery',
      'food',
    ],
    categoryStems: ['food & dining', 'food', 'meals', 'pantry', 'dining'],
  },
  {
    keywords: [
      'internet',
      'wifi',
      'fiber',
      'electric',
      'meralco',
      'water bill',
      'load',
      'mobile data',
      'utility',
      'utilities',
    ],
    categoryStems: ['utilities', 'internet', 'bills'],
  },
  {
    keywords: [
      'printer',
      'scanner',
      'keyboard',
      'mouse',
      'cable',
      'charger',
      'usb',
      'adapter',
      'laptop',
      'monitor',
      'ssd',
      'router',
      'battery',
      'lifepo4',
      'ups',
      'dryer',
      'power meter',
    ],
    categoryStems: ['equipment', 'hardware', 'tech', 'electronics', 'office'],
  },
  {
    keywords: ['paper', 'bond paper', 'pen', 'marker', 'folder', 'binder', 'ink', 'toner'],
    categoryStems: ['office supplies', 'supplies', 'stationery', 'office'],
  },
]

function stemToken(token: string): string {
  if (token.length >= 5 && (token.endsWith('ches') || token.endsWith('shes'))) {
    return token.slice(0, -2)
  }
  if (
    token.length >= 4 &&
    token.endsWith('s') &&
    !token.endsWith('ss') &&
    !token.endsWith('us')
  ) {
    return token.slice(0, -1)
  }
  return token
}

export function tokenizeDescription(text: string): string[] {
  if (!text) return []
  const cleaned = text
    .toLowerCase()
    .replace(
      /\b\d+(?:\.\d+)?(?:pcs?|pc|ml|g|kg|cm|mm|m|oz|l|ah|v|w|mah|gb|mb|pack|packs|x)\b/g,
      ' '
    )
    .replace(/[^a-z0-9\s]/g, ' ')

  const unique = new Set<string>()
  for (const raw of cleaned.split(/\s+/)) {
    const trimmed = raw.trim()
    if (trimmed.length < 2) continue
    if (/^\d+$/.test(trimmed)) continue
    if (STOP_WORDS.has(trimmed)) continue
    const token = stemToken(trimmed)
    if (token.length < 2 || STOP_WORDS.has(token)) continue
    unique.add(token)
  }
  return Array.from(unique)
}

export function prepareHistorySamples(
  samples: HistorySample[]
): Array<HistorySample & { tokens: string[] }> {
  return samples.map((s) => ({
    ...s,
    tokens: s.tokens ?? tokenizeDescription(s.description),
  }))
}

function resolveOrgCategory(candidate: string, orgCategories: string[]): string | null {
  const target = candidate.trim().toLowerCase()
  if (!target) return null
  const exact = orgCategories.find((c) => c.trim().toLowerCase() === target)
  return exact ?? null
}

export function buildHistoryAffinityIndex(
  samples: HistorySample[],
  orgCategories: string[],
  txKind: 'income' | 'expense'
): HistoryAffinityIndex {
  const tokenCatCounts = new Map<string, Map<string, number>>()
  const tokenTotals = new Map<string, number>()

  for (const sample of samples) {
    if (!sample.category || !sample.description) continue
    const sampleIsIncome = sample.type === 'income'
    if ((txKind === 'income') !== sampleIsIncome) continue

    const sampleTokens = sample.tokens ?? tokenizeDescription(sample.description)
    if (sampleTokens.length === 0) continue

    const canonical =
      resolveOrgCategory(sample.category, orgCategories) || sample.category.trim()

    for (const token of sampleTokens) {
      tokenTotals.set(token, (tokenTotals.get(token) ?? 0) + 1)
      let catMap = tokenCatCounts.get(token)
      if (!catMap) {
        catMap = new Map<string, number>()
        tokenCatCounts.set(token, catMap)
      }
      catMap.set(canonical, (catMap.get(canonical) ?? 0) + 1)
    }
  }

  return { tokenCatCounts, tokenTotals }
}

export function suggestCategory(
  description: string,
  ctx: {
    orgCategories: string[]
    savedRules: CategoryRule[]
    historySamples: HistorySample[]
    affinityIndex?: HistoryAffinityIndex
    txKind: 'income' | 'expense'
  }
): CategorySuggestion {
  const { orgCategories, savedRules, historySamples, affinityIndex, txKind } = ctx
  const descLower = description.toLowerCase().trim()
  if (!descLower) {
    return { category: '', source: 'none' }
  }

  // Tier 1: Saved per-org keyword rules (longest keyword match wins)
  const matchingRules = savedRules
    .filter((r) => !r.tx_type || r.tx_type === txKind)
    .filter((r) => {
      const kw = r.keyword.trim().toLowerCase()
      return kw.length > 0 && descLower.includes(kw)
    })
    .sort((a, b) => b.keyword.trim().length - a.keyword.trim().length)

  if (matchingRules.length > 0) {
    const bestRule = matchingRules[0]
    const canonical = resolveOrgCategory(bestRule.category_name, orgCategories)
    return {
      category: canonical || bestRule.category_name,
      source: 'rule',
      matchedOn: bestRule.keyword,
    }
  }

  // Tier 2: Token-Affinity Pooling across org history + direct category stem match
  const descTokens = tokenizeDescription(descLower)
  if (descTokens.length > 0) {
    const index =
      affinityIndex ?? buildHistoryAffinityIndex(historySamples, orgCategories, txKind)
    const categoryScores = new Map<string, { score: number; topToken: string; topWeight: number }>()

    const addScore = (cat: string, weight: number, token: string) => {
      const prev = categoryScores.get(cat)
      if (!prev) {
        categoryScores.set(cat, { score: weight, topToken: token, topWeight: weight })
      } else {
        categoryScores.set(cat, {
          score: prev.score + weight,
          topToken: weight > prev.topWeight ? token : prev.topToken,
          topWeight: Math.max(prev.topWeight, weight),
        })
      }
    }

    for (const token of descTokens) {
      let matchedKey: string | null = index.tokenCatCounts.has(token) ? token : null
      if (!matchedKey && token.length >= 6) {
        for (const known of index.tokenCatCounts.keys()) {
          if (known.length >= 5 && token.includes(known)) {
            matchedKey = known
            break
          }
        }
      }

      if (matchedKey) {
        const total = index.tokenTotals.get(matchedKey) ?? 0
        const catMap = index.tokenCatCounts.get(matchedKey)
        if (total > 0 && catMap) {
          for (const [cat, count] of catMap.entries()) {
            const purity = count / total
            if (purity < 0.5) continue
            const weight = purity * Math.log(1 + count)
            addScore(cat, weight, matchedKey)
          }
        }
      }
    }

    // Direct category name stem match (exact for len >= 3, substring for len >= 5)
    for (const orgCat of orgCategories) {
      const catTokens = tokenizeDescription(orgCat)
      for (const ct of catTokens) {
        if (ct.length < 3) continue
        if (
          descTokens.some(
            (dt) => dt === ct || (ct.length >= 5 && dt.length >= 6 && dt.includes(ct))
          )
        ) {
          addScore(orgCat, 0.75, ct)
          break
        }
      }
    }

    if (categoryScores.size > 0) {
      const sorted = Array.from(categoryScores.entries()).sort((a, b) => b[1].score - a[1].score)
      const [bestCat, meta] = sorted[0]
      const secondScore = sorted[1]?.[1].score ?? 0
      if (meta.score >= 0.55 && (secondScore === 0 || meta.score >= secondScore * 1.35)) {
        return {
          category: bestCat,
          source: 'history',
          matchedOn: meta.topToken,
        }
      }
    }
  }

  // Tier 3: Built-in Shopee/business keyword heuristics mapped ONLY to existing org categories
  if (txKind === 'expense' && orgCategories.length > 0) {
    for (const group of BUILTIN_KEYWORD_GROUPS) {
      const matchedKw = group.keywords.find((kw) => descLower.includes(kw))
      if (!matchedKw) continue

      for (const stem of group.categoryStems) {
        const matchedOrgCat = orgCategories.find((c) => {
          const cLower = c.toLowerCase()
          return cLower === stem || cLower.includes(stem) || stem.includes(cLower)
        })
        if (matchedOrgCat) {
          return {
            category: matchedOrgCat,
            source: 'builtin',
            matchedOn: matchedKw,
          }
        }
      }
    }
  }

  return { category: '', source: 'none' }
}
