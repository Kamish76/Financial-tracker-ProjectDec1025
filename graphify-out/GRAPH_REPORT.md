# Graph Report - Financial-tracker-ProjectDec1025  (2026-11-29)

## Corpus Check
- 193 files · ~113,210 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .csv 1)

## Summary
- 1028 nodes · 3735 edges · 35 communities (29 shown, 6 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dc80d4a4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- invite-code-manager.tsx
- react
- cn
- createAdminClient
- [id]/actions.ts
- 🚀 Implementation Roadmap
- middleware.ts
- Vercel Cron Job Keep-Alive Setup Guide
- app/layout.tsx
- isWalletOrganization
- database.types.ts
- bulk-import-client.tsx
- org-transaction-modal.tsx
- components.json
- package.json
- compilerOptions
- dependencies
- server.ts
- records/utils.ts
- members/actions.ts
- callback/page.tsx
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

## Communities (35 total, 6 thin omitted)

### Community 0 - "Button"
Cohesion: 0.06
Nodes (88): nextConfig, lucide-react, next, AuthForm(), AuthPage(), signUpWithEmailPassword(), CreateOrganizationPage(), AccountsClient() (+80 more)

### Community 1 - "invite-code-manager.tsx"
Cohesion: 0.13
Nodes (25): BillInputCard(), BillInputCardProps, getInviteCodes(), InviteCodeManager(), InviteCodeManagerProps, MemberList(), MemberListProps, Tabs() (+17 more)

### Community 2 - "react"
Cohesion: 0.07
Nodes (89): react, CreateAccountSheet(), CreateAccountSheetProps, EditAccountSheet(), EditAccountSheetProps, updateTransaction(), RulesDialog(), RulesDialogProps (+81 more)

### Community 3 - "cn"
Cohesion: 0.08
Nodes (46): AuthenticatedLayout(), Home(), metadata, PrivacyPage(), AppSidebar(), BrandLogo(), BrandLogoProps, OrgFinanceLogoMark() (+38 more)

### Community 4 - "createAdminClient"
Cohesion: 0.16
Nodes (26): fetchHeroStatisticsCached, getHeroStatistics(), HeroStats, AccountsPage(), Props, fetchBulkImportContext(), fetchWalletSummary(), PageProps (+18 more)

### Community 5 - "[id]/actions.ts"
Cohesion: 0.12
Nodes (41): addExpense(), addExpenseForMember(), AddExpenseForMemberInput, AddExpenseInput, addIncome(), addIncomeForMember(), AddIncomeForMemberInput, AddIncomeInput (+33 more)

### Community 6 - "🚀 Implementation Roadmap"
Cohesion: 0.04
Nodes (46): 1. **Multi-Tenancy (Organizations)**, 3. **Advanced Financial Logic**, 4. **Database Keep-Alive System**, 5. **Modern UI/UX**, Branching Strategy, 🤝 Contributing, 🏗️ Core Architecture: Database Keep-Alive System, **Core Design Principles** (+38 more)

### Community 7 - "middleware.ts"
Cohesion: 0.32
Nodes (4): authRoutes, publicRoutes, updateSession(), proxy()

### Community 8 - "Vercel Cron Job Keep-Alive Setup Guide"
Cohesion: 0.07
Nodes (28): Cost Analysis, Cron Job Not Running, Current Setup (Free), Daily Execution Flow, Database Still Pausing, Error: "Server configuration error", Error: "Unauthorized", Files Created (+20 more)

### Community 10 - "isWalletOrganization"
Cohesion: 0.15
Nodes (20): 2. **Personal Wallet Mode (Single-Tenant Tracking)**, Recent Enhancements (`wallet-app/setup` Branch), DELETE(), PATCH(), RouteContext, POST(), RouteContext, createOrganization() (+12 more)

### Community 11 - "database.types.ts"
Cohesion: 0.09
Nodes (21): Database, Enums, FundedByType, InvitationsTable, InviteCode, Json, KeepAliveLog, KeepAliveStatus (+13 more)

### Community 12 - "bulk-import-client.tsx"
Cohesion: 0.05
Nodes (81): tesseract.js, BulkCommitItemInput, BulkImportContext, BulkImportTxType, deleteCategoryKeywordRule(), isMissingRulesTableError(), saveCategoryKeywordRule(), SPLITTABLE_TYPES (+73 more)

### Community 13 - "org-transaction-modal.tsx"
Cohesion: 0.07
Nodes (67): @radix-ui/react-dropdown-menu, deleteTransaction(), ChangeRoleDialog(), ChangeRoleDialogProps, DeactivateMemberDialog(), DeactivateMemberDialogProps, MemberCard(), MemberCardProps (+59 more)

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

### Community 18 - "server.ts"
Cohesion: 0.10
Nodes (20): @supabase/supabase-js, admin, AccountDeletionPage(), metadata, GET(), runtime, HoldingsPage(), DeleteAccountPage() (+12 more)

### Community 19 - "records/utils.ts"
Cohesion: 0.05
Nodes (44): Financial Statistics & Analytics, vitest, __dirname, supabase, testUser, DELETE(), DeletionRequestBody, GET() (+36 more)

### Community 20 - "members/actions.ts"
Cohesion: 0.27
Nodes (11): createInviteCode(), deactivateMember(), leaveOrganization(), reactivateMember(), revokeInviteCode(), updateMemberRole(), OrganizationSection, revalidateOrganizationMembers() (+3 more)

### Community 21 - "callback/page.tsx"
Cohesion: 0.47
Nodes (4): @supabase/ssr, AuthCallbackPage(), CallbackInner(), supabase

### Community 22 - "PageSkeleton"
Cohesion: 0.23
Nodes (7): Loading(), Loading(), Loading(), Loading(), Loading(), Loading(), PageSkeleton()

### Community 23 - "finance.ts"
Cohesion: 0.25
Nodes (7): Props, MemberBalance, MemberRow, OrganizationStats, ReimbursementRow, Totals, TransactionRow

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
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Button` to `react`, `cn`, `createAdminClient`, `[id]/actions.ts`, `middleware.ts`, `app/layout.tsx`, `isWalletOrganization`, `bulk-import-client.tsx`, `org-transaction-modal.tsx`, `package.json`, `server.ts`, `records/utils.ts`, `members/actions.ts`, `callback/page.tsx`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **What connects `react-dom`, `@tailwindcss/postcss`, `@types/node` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.06359821662732756 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `Button`, `invite-code-manager.tsx`, `cn`, `bulk-import-client.tsx`, `org-transaction-modal.tsx`, `package.json`, `server.ts`, `records/utils.ts`, `callback/page.tsx`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `invite-code-manager.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12878787878787878 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Button` to `invite-code-manager.tsx`, `react`, `cn`, `bulk-import-client.tsx`, `org-transaction-modal.tsx`, `package.json`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.07127335940895263 - nodes in this community are weakly interconnected._