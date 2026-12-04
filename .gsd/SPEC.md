# Fredna Dental Systems ERP — Interactive Demo Specification

Status: FINALIZED

## Overview
Build a fully interactive, client-ready ERP demo web application for **Fredna Dental Systems** (Dental Business Management ERP), demonstrating complete business operations for dental caps, teeth aligners, crowns, zirconia/ceramic products, implants, consumables, and accessories.

## Design & Branding
- **Brand**: FREDNA DENTAL SYSTEMS — Dental Business Management ERP
- **Demo Marker**: Visible `DEMO ENVIRONMENT` badge in header; simulated features clearly marked; no real/statutory claims.
- **Visual Theme**: White & light grey backgrounds (`#F8FAFC`, `#FFFFFF`), Deep Navy Blue primary (`#0F172A`, `#1E3A8A`), Blue accents (`#2563EB`), Semantic status colors (Green `#16A34A`, Orange `#D97706`, Red `#DC2626`).
- **Shell**: Responsive expandable sidebar across 8 modules (Dashboard, Sales & Orders, Purchase, Inventory, Accounts, Reports, Masters, Settings), top bar with global search, company/branch selector, notifications popover, user profile.

## Architecture & Business Logic Layer (`src/lib/` & `src/store/`)
- **Persistent Demo Store**: `localStorage`-backed React context store with `resetDemoData()` in Settings.
- **Reusable Calculation Engine (`src/lib/erp-engine.ts`)**:
  - `calculateGST()` — intra-state (CGST + SGST) vs inter-state (IGST) based on company state vs place of supply.
  - `calculateInvoiceTotals()` — line discounts, taxable value, CGST/SGST/IGST, round-off, grand total, Indian Rupee amount in words (`numberToWordsINR`).
  - `allocatePayment()` — full/partial/advance/multi-invoice allocation, updating invoice status, paid amount, customer outstanding, ledger entries.
  - `calculateStockAvailability()` & `suggestFEFOBatches()` — FEFO batch allocation excluding expired batches.
  - `getExpiryStatus()` — Expired, Expiring in 30/60/90 Days, Good Stock.
  - `computeFinancialReports()` — Trial Balance, Profit & Loss, Balance Sheet, Day Book, Ageing (0–30, 31–60, 61–90, 90+ days), GST Summary & HSN Summary connected directly to live demo transactions.

## Seed Demo Data (`src/data/seed.ts`)
- 85 realistic dental products across 8 categories (Dental Crowns, Dental Caps, Teeth Aligners, Zirconia Products, Ceramic Products, Dental Implants, Dental Consumables, Dental Accessories).
- 20 Maharashtra & India-based dental clinics, hospitals, dealers, distributors, and dentists with placeholder GSTINs.
- 10 dental suppliers.
- 50 sales orders across all statuses (Draft → Confirmed → Processing → Dispatched → Invoiced → Completed).
- 60 sales invoices (Paid, Partially Paid, Unpaid, Overdue, Cancelled).
- 30 purchase invoices, purchase orders, and GRNs.
- 40 receipt transactions + supplier payments + sales returns + credit notes + stock transfers + stock adjustments.
- 15+ product batches with varying expiry dates (including expired, <30d, <60d, <90d, and good stock).
- INR (`₹`) currency formatting (`en-IN` lakhs/crores formatting).

## Core Modules & Pages
All 8 main navigation sections and every sub-item route to complete interactive pages:
1. **Dashboard**: Date range filters (Today, Week, Month, Quarter, Custom), 8 KPI cards, 5 Recharts visualizations, 5 interactive tables.
2. **Sales & Orders**: Sales Orders (creation with customer credit check, reserve stock, confirm, dispatch, convert to invoice, delivery challan), Quotations (convert to order), Delivery/Dispatch (FEFO batch selector blocking expired stock), Sales Invoices (create/edit/view/duplicate/cancel, A4 Standard GST Tax Invoice & Compact Thermal Invoice print views, real PDF download, Excel export, simulated Share modal), Sales Returns & Credit Notes.
3. **Purchase**: Suppliers, Purchase Orders, Goods Receipt (auto-updates batches & stock ledger), Purchase Invoices (with supplier payment), Purchase Returns.
4. **Inventory**: Product Master (85 products, search/filters, Add/Edit modals, Excel import/export, Product Details page with inventory/purchase/sales history), Stock Overview, Batch & Expiry, Stock Ledger (running balance), Stock Adjustment, Stock Transfer.
5. **Accounts**: Customer Ledger (print/Excel), Supplier Ledger, Receipt Entry (multi-invoice allocation, advance/partial/full), Payment Entry, Outstanding Receivables (Ageing), Outstanding Payables, Cash & Bank.
6. **Reports**: Sales Reports (by Date, Product, Customer, Category, Salesperson), Purchase Reports, Stock Reports (Valuation, Movement, Expiry, Low Stock), Profit & Loss, Trial Balance, Balance Sheet, GST Reports (Sales/Purchase/CGST-SGST-IGST/HSN), Tally Export (Day Book, Registers, simulated Tally XML export).
7. **Masters**: Customers (20 records + detail page), Suppliers, Products & Categories, Price Lists, Tax & HSN, Warehouses.
8. **Settings**: Company Profile (with Reset Demo Data), Invoice Configuration, Users & Permissions, Financial Year.
