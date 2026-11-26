# Graph Report - Financial-tracker-ProjectDec1025  (2026-11-27)

## Corpus Check
- 193 files · ~112,815 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .csv 1)

## Summary
- 1027 nodes · 3730 edges · 34 communities (29 shown, 5 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1de247e0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- members/page.tsx
- organization-settings.tsx
- cn
- createAdminClient
- 🚀 Implementation Roadmap
- middleware.ts
- Vercel Cron Job Keep-Alive Setup Guide
- next
- guards.ts
- database.types.ts
- bulk-import-client.tsx
- invite-code-manager.tsx
- components.json
- package.json
- compilerOptions
- dependencies
- server-context.ts
- finance-client.ts
- server.ts
- finance_calculations.test.ts
- PageSkeleton
- finance.ts
- devDependencies
- scripts
- eslint.config.mjs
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
5. `next` - 65 edges
6. `lucide-react` - 61 edges
7. `Card` - 57 edges
8. `Input` - 56 edges
9. `CardTitle` - 55 edges
10. `CardContent` - 55 edges

## Surprising Connections (you probably didn't know these)
- `Wallet Sub-Accounts Management` --references--> `AccountsClient()`  [INFERRED]
  CHANGELOG.md → src/app/(authenticated)/organizations/[id]/accounts/accounts-client.tsx
- `Core Platform & Authentication` --references--> `requireOrgMembership()`  [INFERRED]
  CHANGELOG.md → src/lib/auth/guards.ts
- `Recent Enhancements (`wallet-app/setup` Branch)` --references--> `AuthenticatedLayout()`  [INFERRED]
  README.md → src/app/(authenticated)/layout.tsx
- `Financial Statistics & Analytics` --references--> `FilteredStatsCard()`  [INFERRED]
  CHANGELOG.md → src/app/(authenticated)/organizations/[id]/records/filtered-stats-card.tsx
- `2. **Personal Wallet Mode (Single-Tenant Tracking)**` --references--> `AppSidebar()`  [INFERRED]
  README.md → src/components/app-sidebar.tsx

## Import Cycles
- None detected.

## Communities (34 total, 5 thin omitted)

### Community 0 - "Button"
Cohesion: 0.06
Nodes (106): 2. **Personal Wallet Mode (Single-Tenant Tracking)**, Recent Enhancements (`wallet-app/setup` Branch), lucide-react, react, PATCH(), AuthForm(), AuthPage(), signUpWithEmailPassword() (+98 more)

### Community 1 - "members/page.tsx"
Cohesion: 0.50
Nodes (4): mapMemberProfiles(), MemberRow, MembersPage(), PageProps

### Community 2 - "organization-settings.tsx"
Cohesion: 0.07
Nodes (86): AccountsClientProps, CreateAccountSheet(), CreateAccountSheetProps, EditAccountSheet(), EditAccountSheetProps, updateTransaction(), RulesDialog(), RulesDialogProps (+78 more)

### Community 3 - "cn"
Cohesion: 0.06
Nodes (53): fetchHeroStatisticsCached, getHeroStatistics(), HeroStats, AuthCallbackPage(), CallbackInner(), AuthenticatedLayout(), Home(), metadata (+45 more)

### Community 5 - "createAdminClient"
Cohesion: 0.05
Nodes (102): AccountsPage(), Props, addExpense(), addExpenseForMember(), AddExpenseForMemberInput, AddExpenseInput, addIncome(), addIncomeForMember() (+94 more)

### Community 6 - "🚀 Implementation Roadmap"
Cohesion: 0.04
Nodes (46): 1. **Multi-Tenancy (Organizations)**, 3. **Advanced Financial Logic**, 4. **Database Keep-Alive System**, 5. **Modern UI/UX**, Branching Strategy, 🤝 Contributing, 🏗️ Core Architecture: Database Keep-Alive System, **Core Design Principles** (+38 more)

### Community 7 - "middleware.ts"
Cohesion: 0.28
Nodes (5): @supabase/ssr, authRoutes, publicRoutes, updateSession(), proxy()

### Community 8 - "Vercel Cron Job Keep-Alive Setup Guide"
Cohesion: 0.07
Nodes (28): Cost Analysis, Cron Job Not Running, Current Setup (Free), Daily Execution Flow, Database Still Pausing, Error: "Server configuration error", Error: "Unauthorized", Files Created (+20 more)

### Community 9 - "next"
Cohesion: 0.17
Nodes (6): nextConfig, next, GET(), runtime, SettingsPageProps, metadata

### Community 10 - "guards.ts"
Cohesion: 0.23
Nodes (9): DELETE(), RouteContext, POST(), RouteContext, ActionAuthFailure, ActionAuthResult, ActionAuthSuccess, assertOrgRoleForAction() (+1 more)

### Community 11 - "database.types.ts"
Cohesion: 0.09
Nodes (21): Database, Enums, FundedByType, InvitationsTable, InviteCode, Json, KeepAliveLog, KeepAliveStatus (+13 more)

### Community 12 - "bulk-import-client.tsx"
Cohesion: 0.06
Nodes (66): tesseract.js, BulkCommitItemInput, BulkImportContext, BulkImportTxType, deleteCategoryKeywordRule(), isMissingRulesTableError(), saveCategoryKeywordRule(), SPLITTABLE_TYPES (+58 more)

### Community 13 - "invite-code-manager.tsx"
Cohesion: 0.05
Nodes (79): @radix-ui/react-dropdown-menu, deleteTransaction(), ChangeRoleDialog(), ChangeRoleDialogProps, DeactivateMemberDialog(), DeactivateMemberDialogProps, InviteCodeManager(), InviteCodeManagerProps (+71 more)

### Community 14 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 15 - "package.json"
Cohesion: 0.10
Nodes (19): name, private, version, class-variance-authority, clsx, @radix-ui/react-dialog, @radix-ui/react-select, @radix-ui/react-separator (+11 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, class-variance-authority, clsx, lucide-react, next, @radix-ui/react-dialog, @radix-ui/react-dropdown-menu, @radix-ui/react-select (+10 more)

### Community 18 - "server-context.ts"
Cohesion: 0.24
Nodes (9): AccountDeletionPage(), metadata, DeleteAccountPage(), metadata, AuthContext, getAuthContext, OrganizationRole, OrgMembership (+1 more)

### Community 19 - "finance-client.ts"
Cohesion: 0.08
Nodes (26): Financial Statistics & Analytics, vitest, __dirname, supabase, testUser, DashboardClientWrapper(), DashboardClientWrapperProps, formatDateRange() (+18 more)

### Community 20 - "server.ts"
Cohesion: 0.29
Nodes (3): @supabase/supabase-js, admin, getCachedClient

### Community 21 - "finance_calculations.test.ts"
Cohesion: 0.28
Nodes (9): DELETE(), DeletionRequestBody, GET(), handleCancellation(), PATCH(), POST(), getSafeRedirect(), signInWithEmailPassword() (+1 more)

### Community 22 - "PageSkeleton"
Cohesion: 0.23
Nodes (7): Loading(), Loading(), Loading(), Loading(), Loading(), Loading(), PageSkeleton()

### Community 23 - "finance.ts"
Cohesion: 0.21
Nodes (10): HoldingsPage(), Props, requireOrgRole(), getOrganizationStats(), MemberBalance, MemberRow, OrganizationStats, ReimbursementRow (+2 more)

### Community 24 - "devDependencies"
Cohesion: 0.20
Nodes (10): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+2 more)

### Community 27 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 28 - "eslint.config.mjs"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

### Community 29 - "User Accountability System - Implementation Summary"
Cohesion: 0.10
Nodes (20): 1. Enhanced Transactions Table, 1. Update Transaction Form, 2. Create User Balance View, 2. New Tables Created, 3. Reimbursement Management, 3. Security & Indexes, 4. Balance Calculation Service, 4. Documentation Updated (+12 more)

### Community 30 - "Added"
Cohesion: 0.10
Nodes (19): [1.0.0] - 2026-01-07, [1.1.0] - 2026-07-29, Added, Added, Added, Category Management System, Changed, Changelog (+11 more)

### Community 36 - "Database Schema & Policies (Supabase)"
Cohesion: 0.18
Nodes (10): Applying the Schema, Auth Redirect URIs, Core Tables, Data Integrity & Accountability, Database Schema & Policies (Supabase), Financial Tracking Tables, Notes, RLS Highlights (+2 more)

## Knowledge Gaps
- **7 isolated node(s):** `react-dom`, `@tailwindcss/postcss`, `@types/node`, `@types/react`, `@types/react-dom` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 399 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `Button`, `members/page.tsx`, `organization-settings.tsx`, `cn`, `createAdminClient`, `middleware.ts`, `guards.ts`, `bulk-import-client.tsx`, `invite-code-manager.tsx`, `package.json`, `server-context.ts`, `server.ts`, `finance_calculations.test.ts`, `finance.ts`?**
  _High betweenness centrality (0.106) - this node is a cross-community bridge._
- **What connects `react-dom`, `@tailwindcss/postcss`, `@types/node` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.057375478927203065 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Button` to `organization-settings.tsx`, `cn`, `createAdminClient`, `bulk-import-client.tsx`, `invite-code-manager.tsx`, `package.json`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Should `organization-settings.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07405682347461574 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `organization-settings.tsx`, `cn`, `createAdminClient`, `bulk-import-client.tsx`, `invite-code-manager.tsx`, `package.json`, `server-context.ts`, `finance-client.ts`, `server.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.0649452269170579 - nodes in this community are weakly interconnected._