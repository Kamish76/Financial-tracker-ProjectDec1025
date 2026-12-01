# Graph Report - Financial-tracker-ProjectDec1025  (2026-12-01)

## Corpus Check
- 194 files · ~113,790 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .csv 1)

## Summary
- 1034 nodes · 3747 edges · 37 communities (32 shown, 5 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `949fc8a1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- wallet-records-view.tsx
- organization-settings.tsx
- next
- createAdminClient
- [id]/actions.ts
- 🚀 Implementation Roadmap
- sidebar.tsx
- Vercel Cron Job Keep-Alive Setup Guide
- cn
- [id]/route.ts
- database.types.ts
- bulk-import-client.tsx
- Label
- components.json
- package.json
- compilerOptions
- dependencies
- guards.ts
- records/utils.ts
- authorizeOrgAction
- bulk-import/actions.ts
- PageSkeleton
- categories.ts
- devDependencies
- (authenticated)/layout.tsx
- create-test-user.mjs
- scripts
- lib/utils.ts
- User Accountability System - Implementation Summary
- Added
- postcss.config.mjs
- styles.d.ts
- empty.ts
- vercel.json
- Database Schema & Policies (Supabase)
- GEMINI.md

## God Nodes (most connected - your core abstractions)
1. `Button` - 107 edges
2. `createAdminClient()` - 92 edges
3. `cn()` - 82 edges
4. `react` - 72 edges
5. `next` - 66 edges
6. `lucide-react` - 61 edges
7. `Card` - 57 edges
8. `Input` - 56 edges
9. `CardTitle` - 55 edges
10. `CardContent` - 55 edges

## Surprising Connections (you probably didn't know these)
- `Wallet Sub-Accounts Management` --references--> `AccountsClient()`  [INFERRED]
  Financial-tracker-ProjectDec1025/CHANGELOG.md → Financial-tracker-ProjectDec1025/src/app/(authenticated)/organizations/[id]/accounts/accounts-client.tsx
- `Core Platform & Authentication` --references--> `requireOrgMembership()`  [INFERRED]
  Financial-tracker-ProjectDec1025/CHANGELOG.md → Financial-tracker-ProjectDec1025/src/lib/auth/guards.ts
- `Financial Statistics & Analytics` --references--> `PeriodStatsCard()`  [INFERRED]
  Financial-tracker-ProjectDec1025/CHANGELOG.md → Financial-tracker-ProjectDec1025/src/app/(authenticated)/organizations/[id]/period-stats-card.tsx
- `Financial Statistics & Analytics` --references--> `FilteredStatsCard()`  [INFERRED]
  Financial-tracker-ProjectDec1025/CHANGELOG.md → Financial-tracker-ProjectDec1025/src/app/(authenticated)/organizations/[id]/records/filtered-stats-card.tsx
- `Recent Enhancements (`wallet-app/setup` Branch)` --references--> `createOrganization()`  [INFERRED]
  Financial-tracker-ProjectDec1025/README.md → Financial-tracker-ProjectDec1025/src/app/(authenticated)/organizations/create/actions.ts

## Import Cycles
- None detected.

## Communities (37 total, 5 thin omitted)

### Community 0 - "Button"
Cohesion: 0.06
Nodes (102): lucide-react, react, AuthForm(), AuthPage(), signUpWithEmailPassword(), createOrganization(), createWallet(), CreateOrganizationPage() (+94 more)

### Community 1 - "wallet-records-view.tsx"
Cohesion: 0.11
Nodes (32): fetchOrganizationCategories(), fetchOrganizationMembers(), fetchTransactionAggregates(), fetchTransactionsWithFilters(), fetchWalletSummary(), Category, Member, OrganizationRecordsView() (+24 more)

### Community 2 - "organization-settings.tsx"
Cohesion: 0.13
Nodes (44): CreateAccountSheet(), CreateAccountSheetProps, EditAccountSheet(), EditAccountSheetProps, StagingTableProps, AddInitialValueSheet(), AddInitialValueSheetProps, Member (+36 more)

### Community 3 - "next"
Cohesion: 0.06
Nodes (36): nextConfig, next, @supabase/ssr, fetchHeroStatisticsCached, getHeroStatistics(), HeroStats, AuthCallbackPage(), CallbackInner() (+28 more)

### Community 4 - "createAdminClient"
Cohesion: 0.13
Nodes (32): AccountsPage(), Props, mapMemberProfiles(), MemberRow, MembersPage(), PageProps, deleteTransaction(), fetchTransactions() (+24 more)

### Community 5 - "[id]/actions.ts"
Cohesion: 0.10
Nodes (38): addExpense(), addExpenseForMember(), AddExpenseForMemberInput, AddExpenseInput, addIncome(), addIncomeForMember(), AddIncomeForMemberInput, AddIncomeInput (+30 more)

### Community 6 - "🚀 Implementation Roadmap"
Cohesion: 0.04
Nodes (48): 1. **Multi-Tenancy (Organizations)**, 2. **Personal Wallet Mode (Single-Tenant Tracking)**, 3. **Advanced Financial Logic**, 4. **Database Keep-Alive System**, 5. **Modern UI/UX**, Branching Strategy, 🤝 Contributing, 🏗️ Core Architecture: Database Keep-Alive System (+40 more)

### Community 7 - "sidebar.tsx"
Cohesion: 0.21
Nodes (16): @radix-ui/react-slot, AppSidebar(), OrgFinanceLogoMark(), Sidebar, SidebarContent, SidebarContext, SidebarFooter, SidebarGroup (+8 more)

### Community 8 - "Vercel Cron Job Keep-Alive Setup Guide"
Cohesion: 0.07
Nodes (28): Cost Analysis, Cron Job Not Running, Current Setup (Free), Daily Execution Flow, Database Still Pausing, Error: "Server configuration error", Error: "Unauthorized", Files Created (+20 more)

### Community 9 - "cn"
Cohesion: 0.15
Nodes (12): @radix-ui/react-dropdown-menu, CardFooter, DropdownMenuCheckboxItem(), DropdownMenuRadioItem(), DropdownMenuShortcut(), DropdownMenuSubContent(), DropdownMenuSubTrigger(), SelectLabel (+4 more)

### Community 10 - "[id]/route.ts"
Cohesion: 0.33
Nodes (7): DELETE(), PATCH(), RouteContext, POST(), RouteContext, assertOrgRoleForAction(), encodeWalletDescription()

### Community 11 - "database.types.ts"
Cohesion: 0.09
Nodes (21): Database, Enums, FundedByType, InvitationsTable, InviteCode, Json, KeepAliveLog, KeepAliveStatus (+13 more)

### Community 12 - "bulk-import-client.tsx"
Cohesion: 0.06
Nodes (58): tesseract.js, BulkCommitItemInput, BulkImportContext, BulkImportTxType, makeRowId(), SavedRule, toLocalNoonIso(), StagedRow (+50 more)

### Community 13 - "Label"
Cohesion: 0.05
Nodes (96): deleteTransaction(), updateTransaction(), RulesDialog(), RulesDialogProps, SavedRule, ChangeRoleDialog(), ChangeRoleDialogProps, DeactivateMemberDialog() (+88 more)

### Community 14 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 15 - "package.json"
Cohesion: 0.11
Nodes (18): eslintConfig, name, private, version, class-variance-authority, eslint, eslint-config-next, @radix-ui/react-dialog (+10 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, class-variance-authority, clsx, lucide-react, next, @radix-ui/react-dialog, @radix-ui/react-dropdown-menu, @radix-ui/react-select (+10 more)

### Community 18 - "guards.ts"
Cohesion: 0.12
Nodes (17): @supabase/supabase-js, admin, AccountDeletionPage(), metadata, GET(), runtime, DeleteAccountPage(), metadata (+9 more)

### Community 19 - "records/utils.ts"
Cohesion: 0.05
Nodes (42): Added, Core Platform & Authentication, Database & System Infrastructure, Financial Statistics & Analytics, User Accountability & Reimbursement System, DELETE(), DeletionRequestBody, GET() (+34 more)

### Community 20 - "authorizeOrgAction"
Cohesion: 0.28
Nodes (13): createInviteCode(), deactivateMember(), getInviteCodes(), reactivateMember(), revokeInviteCode(), updateMemberRole(), authorizeOrgAction(), OrganizationSection (+5 more)

### Community 21 - "bulk-import/actions.ts"
Cohesion: 0.24
Nodes (11): vitest, deleteCategoryKeywordRule(), fetchBulkImportContext(), isMissingRulesTableError(), saveCategoryKeywordRule(), SPLITTABLE_TYPES, SplitTransactionInfo, DEFAULT_EXPENSE_CATEGORIES (+3 more)

### Community 22 - "PageSkeleton"
Cohesion: 0.27
Nodes (7): Loading(), Loading(), Loading(), Loading(), Loading(), Loading(), PageSkeleton()

### Community 23 - "categories.ts"
Cohesion: 0.33
Nodes (13): ManageCategoriesDialog(), ManageCategoriesDialogProps, addOrganizationCategory(), deleteOrganizationCategory(), formatCategoryName(), getCategoryType(), getOrganizationCategoriesByType(), getOrganizationCategoryHealth() (+5 more)

### Community 24 - "devDependencies"
Cohesion: 0.20
Nodes (10): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+2 more)

### Community 25 - "(authenticated)/layout.tsx"
Cohesion: 0.31
Nodes (7): Recent Enhancements (`wallet-app/setup` Branch), AuthenticatedLayout(), Separator(), SidebarInset, SidebarProvider, SidebarTrigger, useIsMobile()

### Community 26 - "create-test-user.mjs"
Cohesion: 0.22
Nodes (3): __dirname, supabase, testUser

### Community 27 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 28 - "lib/utils.ts"
Cohesion: 0.29
Nodes (4): clsx, @radix-ui/react-tooltip, tailwind-merge, TooltipContent

### Community 29 - "User Accountability System - Implementation Summary"
Cohesion: 0.10
Nodes (20): 1. Enhanced Transactions Table, 1. Update Transaction Form, 2. Create User Balance View, 2. New Tables Created, 3. Reimbursement Management, 3. Security & Indexes, 4. Balance Calculation Service, 4. Documentation Updated (+12 more)

### Community 30 - "Added"
Cohesion: 0.12
Nodes (15): [1.0.0] - 2026-01-07, [1.1.0] - 2026-07-29, Added, Added, Category Management System, Changed, Changelog, Dashboard & Navigation (+7 more)

### Community 36 - "Database Schema & Policies (Supabase)"
Cohesion: 0.18
Nodes (10): Applying the Schema, Auth Redirect URIs, Core Tables, Data Integrity & Accountability, Database Schema & Policies (Supabase), Financial Tracking Tables, Notes, RLS Highlights (+2 more)

## Knowledge Gaps
- **7 isolated node(s):** `react-dom`, `@tailwindcss/postcss`, `@types/node`, `@types/react`, `@types/react-dom` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 403 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `Button`, `wallet-records-view.tsx`, `organization-settings.tsx`, `createAdminClient`, `[id]/actions.ts`, `sidebar.tsx`, `[id]/route.ts`, `bulk-import-client.tsx`, `Label`, `package.json`, `guards.ts`, `records/utils.ts`, `authorizeOrgAction`, `bulk-import/actions.ts`, `categories.ts`, `(authenticated)/layout.tsx`?**
  _High betweenness centrality (0.106) - this node is a cross-community bridge._
- **What connects `react-dom`, `@tailwindcss/postcss`, `@types/node` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.0591983556012333 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `wallet-records-view.tsx`, `organization-settings.tsx`, `next`, `createAdminClient`, `sidebar.tsx`, `cn`, `bulk-import-client.tsx`, `Label`, `package.json`, `guards.ts`, `categories.ts`, `(authenticated)/layout.tsx`, `lib/utils.ts`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Should `wallet-records-view.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10810810810810811 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `Button` to `wallet-records-view.tsx`, `organization-settings.tsx`, `next`, `sidebar.tsx`, `cn`, `bulk-import-client.tsx`, `Label`, `categories.ts`, `(authenticated)/layout.tsx`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `organization-settings.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13278688524590163 - nodes in this community are weakly interconnected._