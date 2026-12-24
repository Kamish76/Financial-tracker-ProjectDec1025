# Graph Report - Financial-tracker-ProjectDec1025  (2026-12-22)

## Corpus Check
- 225 files · ~145,114 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .csv 1)

## Summary
- 1182 nodes · 4536 edges · 43 communities (36 shown, 7 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `068e4d19`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- wallet-schedules-utils.ts
- supabaseClient.ts
- opengraph-image.tsx
- privacy/page.tsx
- createAdminClient
- [id]/actions.ts
- 🚀 Implementation Roadmap
- cn
- Vercel Cron Job Keep-Alive Setup Guide
- apply-rls-migration.mjs
- authorizeOrgAction
- database.types.ts
- bulk-import-client.tsx
- react
- components.json
- package.json
- compilerOptions
- dependencies
- guards.ts
- next
- server.ts
- dashboard-sections.tsx
- auth/layout.tsx
- devDependencies
- Button
- scripts
- middleware.ts
- User Accountability System - Implementation Summary
- Added
- postcss.config.mjs
- styles.d.ts
- empty.ts
- vercel.json
- app/page.tsx
- Database Schema & Policies (Supabase)
- header.tsx
- wallet-accounts.ts
- eslint.config.mjs
- GEMINI.md
- wallet-records-view.tsx
- invite.ts
- create-test-user.mjs
- finance_calculations.test.ts

## God Nodes (most connected - your core abstractions)
1. `Button` - 125 edges
2. `createAdminClient()` - 124 edges
3. `cn()` - 84 edges
4. `next` - 83 edges
5. `react` - 79 edges
6. `lucide-react` - 68 edges
7. `Input` - 64 edges
8. `Card` - 61 edges
9. `CardHeader` - 59 edges
10. `CardContent` - 59 edges

## Surprising Connections (you probably didn't know these)
- `Wallet Sub-Accounts Management` --references--> `AccountsClient()`  [INFERRED]
  CHANGELOG.md → src/app/(authenticated)/organizations/[id]/accounts/accounts-client.tsx
- `Core Platform & Authentication` --references--> `requireOrgMembership()`  [INFERRED]
  CHANGELOG.md → src/lib/auth/guards.ts
- `Recent Enhancements (`wallet-app/setup` Branch)` --references--> `AuthenticatedLayout()`  [INFERRED]
  README.md → src/app/(authenticated)/layout.tsx
- `Financial Statistics & Analytics` --references--> `PeriodStatsCard()`  [INFERRED]
  CHANGELOG.md → src/app/(authenticated)/organizations/[id]/period-stats-card.tsx
- `Financial Statistics & Analytics` --references--> `FilteredStatsCard()`  [INFERRED]
  CHANGELOG.md → src/app/(authenticated)/organizations/[id]/records/filtered-stats-card.tsx

## Import Cycles
- None detected.

## Communities (43 total, 7 thin omitted)

### Community 0 - "wallet-schedules-utils.ts"
Cohesion: 0.12
Nodes (22): SchedulesClientProps, UpsertWalletScheduleInput, addDaysIso(), BillMode, computeNextScheduleDate(), formatIsoDate(), getDaysInMonth(), NotificationType (+14 more)

### Community 1 - "supabaseClient.ts"
Cohesion: 0.47
Nodes (4): @supabase/ssr, AuthCallbackPage(), CallbackInner(), supabase

### Community 2 - "opengraph-image.tsx"
Cohesion: 0.40
Nodes (3): alt, contentType, size

### Community 3 - "privacy/page.tsx"
Cohesion: 0.20
Nodes (13): Home(), metadata, PrivacyPage(), metadata, sections, TermsPage(), BrandLogo(), BrandLogoProps (+5 more)

### Community 4 - "createAdminClient"
Cohesion: 0.14
Nodes (35): AccountsPage(), Props, PageProps, WalletSchedulesPage(), PageProps, WalletUtangPage(), requireOrgMembership(), addOrganizationCategory() (+27 more)

### Community 5 - "[id]/actions.ts"
Cohesion: 0.09
Nodes (48): vitest, addExpense(), addExpenseForMember(), AddExpenseForMemberInput, AddExpenseInput, addIncome(), addIncomeForMember(), AddIncomeForMemberInput (+40 more)

### Community 6 - "🚀 Implementation Roadmap"
Cohesion: 0.04
Nodes (46): 1. **Multi-Tenancy (Organizations)**, 3. **Advanced Financial Logic**, 4. **Database Keep-Alive System**, 5. **Modern UI/UX**, Branching Strategy, 🤝 Contributing, 🏗️ Core Architecture: Database Keep-Alive System, **Core Design Principles** (+38 more)

### Community 7 - "cn"
Cohesion: 0.05
Nodes (69): @radix-ui/react-dropdown-menu, AuthenticatedLayout(), metadata, MemberCard(), MemberCardProps, AppSidebar(), OrgFinanceLogoMark(), CardFooter (+61 more)

### Community 8 - "Vercel Cron Job Keep-Alive Setup Guide"
Cohesion: 0.07
Nodes (28): Cost Analysis, Cron Job Not Running, Current Setup (Free), Daily Execution Flow, Database Still Pausing, Error: "Server configuration error", Error: "Unauthorized", Files Created (+20 more)

### Community 10 - "authorizeOrgAction"
Cohesion: 0.12
Nodes (27): createInviteCode(), deactivateMember(), getInviteCodes(), reactivateMember(), revokeInviteCode(), updateMemberRole(), deleteSalarySchedule(), getBusinessDateParts() (+19 more)

### Community 11 - "database.types.ts"
Cohesion: 0.08
Nodes (23): Database, Enums, FundedByType, InvitationsTable, InviteCode, Json, KeepAliveLog, KeepAliveStatus (+15 more)

### Community 12 - "bulk-import-client.tsx"
Cohesion: 0.06
Nodes (59): tesseract.js, BulkCommitItemInput, BulkImportContext, BulkImportTxType, BulkImportClient(), makeRowId(), SavedRule, toLocalNoonIso() (+51 more)

### Community 13 - "react"
Cohesion: 0.06
Nodes (116): lucide-react, @radix-ui/react-dialog, react, AccountsClientProps, CreateAccountSheet(), CreateAccountSheetProps, EditAccountSheet(), EditAccountSheetProps (+108 more)

### Community 14 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 15 - "package.json"
Cohesion: 0.11
Nodes (18): name, private, version, class-variance-authority, clsx, @radix-ui/react-select, @radix-ui/react-separator, @radix-ui/react-slot (+10 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, class-variance-authority, clsx, lucide-react, next, @radix-ui/react-dialog, @radix-ui/react-dropdown-menu, @radix-ui/react-select (+10 more)

### Community 18 - "guards.ts"
Cohesion: 0.11
Nodes (22): @supabase/supabase-js, AccountDeletionPage(), metadata, GET(), runtime, DELETE(), PATCH(), RouteContext (+14 more)

### Community 20 - "next"
Cohesion: 0.18
Nodes (14): next, metadata, robots(), LAST_MODIFIED, sitemap(), buildPageMetadata(), BuildPageMetadataInput, buildSocialMetadata() (+6 more)

### Community 21 - "server.ts"
Cohesion: 0.13
Nodes (21): deleteCategoryKeywordRule(), fetchBulkImportContext(), isMissingRulesTableError(), saveCategoryKeywordRule(), SPLITTABLE_TYPES, SplitTransactionInfo, mapMemberProfiles(), MemberRow (+13 more)

### Community 22 - "dashboard-sections.tsx"
Cohesion: 0.06
Nodes (57): Loading(), AddExpenseSheet(), AddExpenseSheetProps, AddIncomeSheet(), AddIncomeSheetProps, CustomizableDashboard(), DashboardSection, LayoutConfig (+49 more)

### Community 24 - "devDependencies"
Cohesion: 0.20
Nodes (10): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+2 more)

### Community 26 - "Button"
Cohesion: 0.07
Nodes (85): 2. **Personal Wallet Mode (Single-Tenant Tracking)**, Recent Enhancements (`wallet-app/setup` Branch), AuthForm(), AuthMode, AuthPage(), ResetPasswordForm(), ResetPasswordPage(), signUpWithEmailPassword() (+77 more)

### Community 27 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 28 - "middleware.ts"
Cohesion: 0.28
Nodes (5): authRoutes, publicRoutes, SEO_PUBLIC_PATHS, updateSession(), proxy()

### Community 29 - "User Accountability System - Implementation Summary"
Cohesion: 0.10
Nodes (20): 1. Enhanced Transactions Table, 1. Update Transaction Form, 2. Create User Balance View, 2. New Tables Created, 3. Reimbursement Management, 3. Security & Indexes, 4. Balance Calculation Service, 4. Documentation Updated (+12 more)

### Community 30 - "Added"
Cohesion: 0.10
Nodes (19): [1.0.0] - 2026-01-07, [1.1.0] - 2026-07-29, Added, Added, Added, Category Management System, Changed, Changelog (+11 more)

### Community 35 - "app/page.tsx"
Cohesion: 0.23
Nodes (10): fetchHeroStatisticsCached, getHeroStatistics(), HeroStats, metadata, structuredData, HOME_FAQ_ITEMS, formatCompactCurrency(), formatNumber() (+2 more)

### Community 36 - "Database Schema & Policies (Supabase)"
Cohesion: 0.18
Nodes (10): Applying the Schema, Auth Redirect URIs, Core Tables, Data Integrity & Accountability, Database Schema & Policies (Supabase), Financial Tracking Tables, Notes, RLS Highlights (+2 more)

### Community 37 - "header.tsx"
Cohesion: 0.39
Nodes (6): navigationLinks, getServerSnapshot(), getSnapshot(), subscribe(), Theme, ThemeToggle()

### Community 38 - "wallet-accounts.ts"
Cohesion: 0.29
Nodes (9): BalanceTxRow, computeAccountBalances(), createWalletAccount(), deleteWalletAccount(), sanitizePostgrestFilter(), toggleArchiveWalletAccount(), updateWalletAccount(), verifyOrgAccess() (+1 more)

### Community 39 - "eslint.config.mjs"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

### Community 41 - "wallet-records-view.tsx"
Cohesion: 0.07
Nodes (39): Financial Statistics & Analytics, DashboardClientWrapperProps, fetchOrganizationCategories(), fetchOrganizationMembers(), fetchTransactionAggregates(), fetchTransactionsWithFilters(), fetchWalletSummary(), OrganizationRecordsView() (+31 more)

### Community 42 - "invite.ts"
Cohesion: 0.19
Nodes (12): CreateInviteInput, formatRemainingUses(), getInviteCodeBadge(), getRemainingUses(), InviteCode, InviteCodeWithCreator, InviteStats, isInviteCodeExhausted() (+4 more)

### Community 44 - "create-test-user.mjs"
Cohesion: 0.22
Nodes (3): __dirname, supabase, testUser

### Community 45 - "finance_calculations.test.ts"
Cohesion: 0.11
Nodes (22): DELETE(), DeletionRequestBody, GET(), handleCancellation(), PATCH(), POST(), getSafeRedirect(), signInWithEmailPassword() (+14 more)

## Knowledge Gaps
- **7 isolated node(s):** `react-dom`, `@tailwindcss/postcss`, `@types/node`, `@types/react`, `@types/react-dom` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 434 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `supabaseClient.ts`, `opengraph-image.tsx`, `privacy/page.tsx`, `createAdminClient`, `[id]/actions.ts`, `cn`, `authorizeOrgAction`, `bulk-import-client.tsx`, `react`, `package.json`, `guards.ts`, `server.ts`, `dashboard-sections.tsx`, `auth/layout.tsx`, `Button`, `middleware.ts`, `app/page.tsx`, `header.tsx`, `wallet-accounts.ts`, `wallet-records-view.tsx`, `finance_calculations.test.ts`?**
  _High betweenness centrality (0.136) - this node is a cross-community bridge._
- **What connects `react-dom`, `@tailwindcss/postcss`, `@types/node` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `wallet-schedules-utils.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1225296442687747 - nodes in this community are weakly interconnected._
- **Why does `createAdminClient()` connect `createAdminClient` to `app/page.tsx`, `[id]/actions.ts`, `wallet-accounts.ts`, `cn`, `wallet-records-view.tsx`, `authorizeOrgAction`, `finance_calculations.test.ts`, `guards.ts`, `server.ts`, `dashboard-sections.tsx`, `Button`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `createAdminClient` be split into smaller, more focused modules?**
  _Cohesion score 0.14268292682926828 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `Button` to `privacy/page.tsx`, `app/page.tsx`, `header.tsx`, `cn`, `wallet-records-view.tsx`, `bulk-import-client.tsx`, `react`, `dashboard-sections.tsx`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Should `[id]/actions.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08735150244584207 - nodes in this community are weakly interconnected._