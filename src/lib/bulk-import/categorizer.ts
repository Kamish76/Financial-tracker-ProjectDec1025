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

export function prepareHistorySamples(
  samples: HistorySample[]
): Array<HistorySample & { tokens: string[] }> {
  return samples.map((s) => ({
    ...s,
    tokens: s.tokens ?? tokenizeDescription(s.description),
  }))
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
])

const BUILTIN_KEYWORD_GROUPS: Array<{
  keywords: string[]
  categoryStems: string[]
}> = [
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
    ],
    categoryStems: ['equipment', 'hardware', 'tech', 'electronics', 'office'],
  },
  {
    keywords: ['paper', 'bond paper', 'pen', 'marker', 'folder', 'binder', 'ink', 'toner'],
    categoryStems: ['office supplies', 'supplies', 'stationery', 'office'],
  },
]

export function tokenizeDescription(text: string): string[] {
  if (!text) return []
  const cleaned = text
    .toLowerCase()
    .replace(/\b\d+(?:pcs?|pc|ml|g|kg|cm|mm|m|oz|l|pack|packs|x)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')

  const unique = new Set<string>()
  for (const raw of cleaned.split(/\s+/)) {
    const token = raw.trim()
    if (token.length < 2) continue
    if (/^\d+$/.test(token)) continue
    if (STOP_WORDS.has(token)) continue
    unique.add(token)
  }
  return Array.from(unique)
}

function resolveOrgCategory(candidate: string, orgCategories: string[]): string | null {
  const target = candidate.trim().toLowerCase()
  if (!target) return null
  const exact = orgCategories.find((c) => c.trim().toLowerCase() === target)
  return exact ?? null
}

export function suggestCategory(
  description: string,
  ctx: {
    orgCategories: string[]
    savedRules: CategoryRule[]
    historySamples: HistorySample[]
    txKind: 'income' | 'expense'
  }
): CategorySuggestion {
  const { orgCategories, savedRules, historySamples, txKind } = ctx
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

  // Tier 2: Org historical transaction description similarity
  const descTokens = tokenizeDescription(descLower)
  if (descTokens.length > 0 && historySamples.length > 0) {
    const descSet = new Set(descTokens)
    const categoryScores = new Map<string, { score: number; topToken: string }>()

    for (const sample of historySamples) {
      if (!sample.category || !sample.description) continue
      const sampleIsIncome = sample.type === 'income'
      if ((txKind === 'income') !== sampleIsIncome) continue

      const sampleTokens = sample.tokens ?? tokenizeDescription(sample.description)
      if (sampleTokens.length === 0) continue

      const shared = sampleTokens.filter((t) => descSet.has(t))
      if (shared.length === 0) continue

      const hasStrongToken = shared.some((t) => t.length >= 4) || shared.length >= 2
      if (!hasStrongToken) continue

      const similarity = shared.length / Math.sqrt(descTokens.length * sampleTokens.length)
      if (similarity < 0.35) continue

      const canonical = resolveOrgCategory(sample.category, orgCategories) || sample.category.trim()
      const current = categoryScores.get(canonical)
      const longestShared = shared.slice().sort((a, b) => b.length - a.length)[0]
      if (!current) {
        categoryScores.set(canonical, { score: similarity, topToken: longestShared })
      } else {
        categoryScores.set(canonical, {
          score: current.score + similarity * 0.5,
          topToken: current.topToken,
        })
      }
    }

    if (categoryScores.size > 0) {
      const sorted = Array.from(categoryScores.entries()).sort((a, b) => b[1].score - a[1].score)
      const [bestCat, meta] = sorted[0]
      return {
        category: bestCat,
        source: 'history',
        matchedOn: meta.topToken,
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
