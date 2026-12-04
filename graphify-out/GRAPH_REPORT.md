# Graph Report - Financial-tracker-ProjectDec1025  (2026-12-04)

## Corpus Check
- 202 files · ~116,284 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .csv 1)

## Summary
- 1066 nodes · 3828 edges · 49 communities (44 shown, 5 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ea5532df`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- categories.ts
- wallet-records-view.tsx
- privacy/page.tsx
- createAdminClient
- [id]/actions.ts
- 🚀 Implementation Roadmap
- cn
- Vercel Cron Job Keep-Alive Setup Guide
- records/actions.ts
- members/actions.ts
- database.types.ts
- categorizer.ts
- organization-settings.tsx
- components.json
- package.json
- compilerOptions
- dependencies
- server.ts
- finance-client.ts
- app/page.tsx
- bulk-import/actions.ts
- PageSkeleton
- next
- devDependencies
- isWalletOrganization
- Card
- scripts
- middleware.ts
- User Accountability System - Implementation Summary
- Added
- postcss.config.mjs
- styles.d.ts
- empty.ts
- vercel.json
- hero.tsx
- Database Schema & Policies (Supabase)
- auth/page.tsx
- parser.ts
- eslint.config.mjs
- GEMINI.md
- lib/utils.ts
- invite.ts
- bulk-import-client.tsx
- CardDescription
- finance.ts
- finance_calculations.test.ts
- organizations/page.tsx
- supabaseClient.ts

## God Nodes (most connected - your core abstractions)
1. `Button` - 109 edges
2. `createAdminClient()` - 92 edges
3. `cn()` - 82 edges
4. `next` - 74 edges
5. `react` - 73 edges
6. `lucide-react` - 61 edges
7. `Input` - 58 edges
8. `Card` - 57 edges
9. `CardHeader` - 55 edges
10. `CardContent` - 55 edges

## Surprising Connections (you probably didn't know these)
- `Wallet Sub-Accounts Management` --references--> `AccountsClient()`  [INFERRED]
  CHANGELOG.md → src/app/(authenticated)/organizations/[id]/accounts/accounts-client.tsx
- `Core Platform & Authentication` --references--> `requireOrgMembership()`  [INFERRED]
  CHANGELOG.md → src/lib/auth/guards.ts
- `Recent Enhancements (`wallet-app/setup` Branch)` --references--> `AuthenticatedLayout()`  [INFERRED]
  README.md → src/app/(authenticated)/layout.tsx
- `2. **Personal Wallet Mode (Single-Tenant Tracking)**` --references--> `AppSidebar()`  [INFERRED]
  README.md → src/components/app-sidebar.tsx
- `Recent Enhancements (`wallet-app/setup` Branch)` --references--> `AppSidebar()`  [INFERRED]
  README.md → src/components/app-sidebar.tsx

## Import Cycles
- None detected.

## Communities (49 total, 5 thin omitted)

### Community 0 - "Button"
Cohesion: 0.12
Nodes (29): lucide-react, react, AddExpenseSheet(), AddExpenseSheetProps, AddIncomeSheet(), AddIncomeSheetProps, CustomizableDashboard(), DashboardSection (+21 more)

### Community 1 - "categories.ts"
Cohesion: 0.19
Nodes (18): AddTransactionModal(), AddTransactionModalProps, getDisplayBalance(), TabType, authorizeOrgAction(), addOrganizationCategory(), deleteOrganizationCategory(), formatCategoryName() (+10 more)

### Community 2 - "wallet-records-view.tsx"
Cohesion: 0.09
Nodes (63): AccountsClientProps, CreateAccountSheet(), CreateAccountSheetProps, EditAccountSheet(), EditAccountSheetProps, fetchOrganizationCategories(), fetchOrganizationMembers(), fetchWalletSummary() (+55 more)

### Community 3 - "privacy/page.tsx"
Cohesion: 0.19
Nodes (14): Home(), metadata, PrivacyPage(), metadata, sections, TermsPage(), BrandLogo(), BrandLogoProps (+6 more)

### Community 4 - "createAdminClient"
Cohesion: 0.19
Nodes (18): AccountsPage(), Props, mapMemberProfiles(), MemberRow, MembersPage(), PageProps, PageProps, RecordsPage() (+10 more)

### Community 5 - "[id]/actions.ts"
Cohesion: 0.11
Nodes (29): GET(), runtime, addExpense(), addExpenseForMember(), AddExpenseForMemberInput, AddExpenseInput, addIncome(), addIncomeForMember() (+21 more)

### Community 6 - "🚀 Implementation Roadmap"
Cohesion: 0.04
Nodes (47): 1. **Multi-Tenancy (Organizations)**, 2. **Personal Wallet Mode (Single-Tenant Tracking)**, 3. **Advanced Financial Logic**, 4. **Database Keep-Alive System**, 5. **Modern UI/UX**, Branching Strategy, 🤝 Contributing, 🏗️ Core Architecture: Database Keep-Alive System (+39 more)

### Community 7 - "cn"
Cohesion: 0.10
Nodes (35): @radix-ui/react-dropdown-menu, @radix-ui/react-separator, AuthenticatedLayout(), metadata, AppSidebar(), CardFooter, DropdownMenuCheckboxItem(), DropdownMenuRadioItem() (+27 more)

### Community 8 - "Vercel Cron Job Keep-Alive Setup Guide"
Cohesion: 0.07
Nodes (28): Cost Analysis, Cron Job Not Running, Current Setup (Free), Daily Execution Flow, Database Still Pausing, Error: "Server configuration error", Error: "Unauthorized", Files Created (+20 more)

### Community 9 - "records/actions.ts"
Cohesion: 0.27
Nodes (11): fetchTransactionAggregates(), fetchTransactions(), fetchTransactionsWithFilters(), fetchOrganizationCategories(), fetchOrganizationMembers(), fetchTransactionAggregates(), FetchTransactionsResult, fetchTransactionsWithFilters() (+3 more)

### Community 10 - "members/actions.ts"
Cohesion: 0.24
Nodes (13): createInviteCode(), deactivateMember(), leaveOrganization(), revokeInviteCode(), updateMemberRole(), OrganizationSection, revalidateOrganizationMembers(), revalidateOrganizationOverview() (+5 more)

### Community 11 - "database.types.ts"
Cohesion: 0.09
Nodes (21): Database, Enums, FundedByType, InvitationsTable, InviteCode, Json, KeepAliveLog, KeepAliveStatus (+13 more)

### Community 12 - "categorizer.ts"
Cohesion: 0.05
Nodes (38): tesseract.js, vitest, __dirname, supabase, testUser, buildHistoryAffinityIndex(), BUILTIN_KEYWORD_GROUPS, CategoryRule (+30 more)

### Community 13 - "organization-settings.tsx"
Cohesion: 0.06
Nodes (99): deleteTransaction(), updateTransaction(), RulesDialog(), RulesDialogProps, SavedRule, getInviteCodes(), reactivateMember(), ChangeRoleDialog() (+91 more)

### Community 14 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 15 - "package.json"
Cohesion: 0.11
Nodes (18): name, private, version, class-variance-authority, clsx, @radix-ui/react-dialog, @radix-ui/react-select, @radix-ui/react-slot (+10 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, class-variance-authority, clsx, lucide-react, next, @radix-ui/react-dialog, @radix-ui/react-dropdown-menu, @radix-ui/react-select (+10 more)

### Community 18 - "server.ts"
Cohesion: 0.11
Nodes (19): @supabase/supabase-js, admin, AccountDeletionPage(), metadata, DELETE(), POST(), RouteContext, DeleteAccountPage() (+11 more)

### Community 19 - "finance-client.ts"
Cohesion: 0.16
Nodes (21): Financial Statistics & Analytics, DashboardClientWrapper(), DashboardClientWrapperProps, formatDateRange(), PeriodStatsCard(), PeriodStatsCardProps, FilteredStatsCard(), FilteredStatsCardProps (+13 more)

### Community 20 - "app/page.tsx"
Cohesion: 0.14
Nodes (16): metadata, metadata, structuredData, robots(), LAST_MODIFIED, sitemap(), HOME_FAQ_ITEMS, buildPageMetadata() (+8 more)

### Community 21 - "bulk-import/actions.ts"
Cohesion: 0.20
Nodes (17): commitBulkTransactions(), deleteCategoryKeywordRule(), fetchBulkImportContext(), isMissingRulesTableError(), saveCategoryKeywordRule(), SPLITTABLE_TYPES, SplitTransactionInfo, deleteTransaction() (+9 more)

### Community 22 - "PageSkeleton"
Cohesion: 0.27
Nodes (7): Loading(), Loading(), Loading(), Loading(), Loading(), Loading(), PageSkeleton()

### Community 23 - "next"
Cohesion: 0.18
Nodes (6): nextConfig, next, metadata, alt, contentType, size

### Community 24 - "devDependencies"
Cohesion: 0.20
Nodes (10): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+2 more)

### Community 25 - "isWalletOrganization"
Cohesion: 0.29
Nodes (10): Recent Enhancements (`wallet-app/setup` Branch), PATCH(), RouteContext, createOrganization(), createWallet(), dynamic, SettingsPage(), requireUser() (+2 more)

### Community 26 - "Card"
Cohesion: 0.15
Nodes (31): ResetPasswordForm(), ResetPasswordPage(), CreateOrganizationPage(), AccountsClient(), BulkImportPage(), PageProps, WalletFilteredStatsCard(), WalletFilteredStatsCardProps (+23 more)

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

### Community 35 - "hero.tsx"
Cohesion: 0.39
Nodes (6): fetchHeroStatisticsCached, getHeroStatistics(), HeroStats, formatNumber(), Hero(), previewTransactions

### Community 36 - "Database Schema & Policies (Supabase)"
Cohesion: 0.18
Nodes (10): Applying the Schema, Auth Redirect URIs, Core Tables, Data Integrity & Accountability, Database Schema & Policies (Supabase), Financial Tracking Tables, Notes, RLS Highlights (+2 more)

### Community 37 - "auth/page.tsx"
Cohesion: 0.22
Nodes (13): getSafeRedirect(), signInWithEmailPassword(), AuthForm(), AuthMode, AuthPage(), signUpWithEmailPassword(), getServerSnapshot(), getSnapshot() (+5 more)

### Community 38 - "parser.ts"
Cohesion: 0.25
Nodes (19): cleanDescription(), extractDateFromText(), extractInlinePrice(), hasUpcomingStandalonePrice(), isStandaloneNoiseLine(), makeId(), MONTHS, ParseBillResult (+11 more)

### Community 39 - "eslint.config.mjs"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

### Community 41 - "lib/utils.ts"
Cohesion: 0.22
Nodes (14): dateFormatter, formatAmount(), getCachedAllWalletAccounts, getCachedOrgStats, getCachedWalletAccounts, MemberBalancesSection(), OverviewStatsSection(), RawTransactionRow (+6 more)

### Community 42 - "invite.ts"
Cohesion: 0.25
Nodes (11): joinWithInviteCode(), JoinOrganizationPage(), cleanInviteCode(), formatRemainingUses(), getRemainingUses(), InviteCode, InviteCodeWithCreator, InviteStats (+3 more)

### Community 43 - "bulk-import-client.tsx"
Cohesion: 0.23
Nodes (12): BulkCommitItemInput, BulkImportContext, BulkImportTxType, BulkImportClient(), makeRowId(), SavedRule, toLocalNoonIso(), StagedRow (+4 more)

### Community 44 - "CardDescription"
Cohesion: 0.45
Nodes (9): BillInputCard(), BillInputCardProps, MemberList(), MemberListProps, CardDescription, Tabs(), TabsContent(), TabsList() (+1 more)

### Community 45 - "finance.ts"
Cohesion: 0.24
Nodes (9): HoldingsPage(), requireOrgRole(), getOrganizationStats(), MemberBalance, MemberRow, OrganizationStats, ReimbursementRow, Totals (+1 more)

### Community 46 - "finance_calculations.test.ts"
Cohesion: 0.36
Nodes (6): DELETE(), DeletionRequestBody, GET(), handleCancellation(), PATCH(), POST()

### Community 47 - "organizations/page.tsx"
Cohesion: 0.43
Nodes (5): OrganizationLinkButton(), OrganizationLinkButtonProps, dynamic, OrganizationsPage(), RoleBadge()

### Community 48 - "supabaseClient.ts"
Cohesion: 0.47
Nodes (4): @supabase/ssr, AuthCallbackPage(), CallbackInner(), supabase

## Knowledge Gaps
- **7 isolated node(s):** `react-dom`, `@tailwindcss/postcss`, `@types/node`, `@types/react`, `@types/react-dom` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 416 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `Button`, `categories.ts`, `wallet-records-view.tsx`, `privacy/page.tsx`, `createAdminClient`, `[id]/actions.ts`, `cn`, `members/actions.ts`, `organization-settings.tsx`, `package.json`, `server.ts`, `app/page.tsx`, `isWalletOrganization`, `Card`, `middleware.ts`, `hero.tsx`, `auth/page.tsx`, `lib/utils.ts`, `invite.ts`, `bulk-import-client.tsx`, `finance.ts`, `finance_calculations.test.ts`, `organizations/page.tsx`, `supabaseClient.ts`?**
  _High betweenness centrality (0.159) - this node is a cross-community bridge._
- **What connects `react-dom`, `@tailwindcss/postcss`, `@types/node` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.12121212121212122 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `categories.ts`, `wallet-records-view.tsx`, `auth/page.tsx`, `cn`, `lib/utils.ts`, `invite.ts`, `bulk-import-client.tsx`, `CardDescription`, `organization-settings.tsx`, `package.json`, `supabaseClient.ts`, `server.ts`, `finance-client.ts`, `isWalletOrganization`, `Card`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `wallet-records-view.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08581752484191509 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `Button` to `wallet-records-view.tsx`, `privacy/page.tsx`, `hero.tsx`, `auth/page.tsx`, `cn`, `lib/utils.ts`, `invite.ts`, `bulk-import-client.tsx`, `CardDescription`, `organization-settings.tsx`, `organizations/page.tsx`, `finance-client.ts`, `Card`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `[id]/actions.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10984848484848485 - nodes in this community are weakly interconnected._