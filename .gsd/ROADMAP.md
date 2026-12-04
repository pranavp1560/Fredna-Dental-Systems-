# Roadmap — Fredna Dental Systems ERP

## Phase 1: Project Scaffold & Core Architecture
- Initialize Vite + React + TypeScript + Tailwind CSS + shadcn/ui components + Lucide + Recharts + React Router + xlsx + jspdf.
- Define comprehensive TypeScript domain models (`src/types/erp.ts`).
- Implement reusable ERP calculation engine (`src/lib/erp-engine.ts`) & formatters (`src/lib/formatters.ts`).

## Phase 2: Realistic Demo Seed Data & State Store
- Build deterministic, coherent Indian dental business seed data (`src/data/seed.ts`): 85 products, 20 customers, 10 suppliers, 50 orders, 60 invoices, 30 purchase invoices, 40 receipts, 15+ batches, ledger entries.
- Build `ERPContext` (`src/store/ERPContext.tsx`) with `localStorage` persistence, full CRUD/workflow mutations, toast notifications, and `resetDemoData()`.

## Phase 3: App Shell, Dashboard & Masters
- Build responsive sidebar + topbar shell (`src/components/layout/AppShell.tsx`) with global search, notifications, branch selector, `DEMO ENVIRONMENT` badge.
- Build interactive Dashboard with date range filtering, 8 KPI cards, 5 Recharts charts, 5 live tables.
- Build Masters pages (Customers + Customer Detail, Suppliers, Categories, Price Lists, Tax & HSN, Warehouses) and Settings pages.

## Phase 4: Sales, GST Invoicing & A4/Thermal Printing
- Build Sales Orders, Quotations, Delivery/Dispatch (with FEFO batch enforcement).
- Build GST Invoice creation, preview, payment recording, PDF download, Excel export, share modal, and dedicated `@media print` A4 Standard GST Tax Invoice & Compact Thermal Invoice layouts.
- Build Sales Returns & Credit Notes.

## Phase 5: Purchase & Inventory Management
- Build Product Master (85 products, Add/Edit, Excel import/export, Product Details).
- Build Stock Overview, Batch & Expiry, Stock Ledger, Stock Adjustment, Stock Transfer.
- Build Purchase Orders, Goods Receipt (auto-creates batches & stock ledger), Purchase Invoices, Purchase Returns.

## Phase 6: Accounts, Tally-Style Accounting & Reports
- Build Customer Ledger, Supplier Ledger, Receipt Entry, Payment Entry, Outstanding Receivables/Payables, Cash & Bank.
- Build Sales/Purchase/Stock Reports, Trial Balance, Profit & Loss, Balance Sheet, GST Reports, Tally Export (Day Book, Registers, simulated Tally XML).

## Phase 7: Verification & Polish
- TypeScript check (`npx tsc --noEmit`), production build (`npm run build`), and interactive browser verification of the 14-step presentation workflow.
