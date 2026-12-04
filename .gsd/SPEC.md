# Fredna Dental Systems — Simple ERP Demo Specification

Status: FINALIZED

## Objective
Streamlined, client-presentation-ready, interactive ERP demo for **Fredna Dental Systems** focusing strictly on the 6 core operational modules without unnecessary sub-modules or excessive settings.

## Navigation (6 Simple Modules + Demo Reset)
1. **Dashboard** (`/`)
2. **Products & Stock** (`/products`)
3. **Orders & Sales** (`/orders`)
4. **Invoice & Billing** (`/invoices`)
5. **Customers & Payments** (`/customers`)
6. **Reports** (`/reports`)
- Quick `Reset Demo Data` action in sidebar footer.
- Legacy routes (`/sales/*`, `/inventory/*`, `/accounts/*`, `/reports/*`, `/masters/*`, `/settings/*`) redirect cleanly to the corresponding streamlined module.

## Module Requirements
1. **Dashboard**: Total Sales, Total Orders, Total Outstanding, Total Stock, Monthly Sales Chart, Low Stock Products, Near Expiry Products, Recent Invoices, Recent Orders.
2. **Products & Stock**: ~85 dental products showing Product Name, SKU, Category, Purchase Price, Selling Price, Available Stock, Batch Number, Expiry Date, Stock Status; plus product search, Add/Edit product, Stock Inward modal, and Expiry Alerts filter.
3. **Orders & Sales**: Create customer orders, select products & quantities, auto-calculate totals, show available stock, track Pending vs Completed orders, 1-click Convert to Invoice.
4. **Invoice & Billing**: GST invoice creation & printing (Customer details, GSTIN, Product details, Qty & price, Discount, GST calculation, Grand Total, Invoice # & date, Payment status: Paid / Partially Paid / Unpaid), Invoice preview, A4 print layout, PDF download.
5. **Customers & Payments**: Customer Name, Contact, GSTIN, Total Sales, Total Paid, Outstanding Balance; Add/Edit customer; Record Payment (Cash, Bank Transfer, UPI, Cheque) updating outstanding balances immediately; Transaction history modal.
6. **Reports**: Clean tabbed hub with Date Filters, Print, and Excel Export for: Sales Report, Purchase Report, Stock Report, Expiry Report, Customer Outstanding Report, Profit & Loss, Trial Balance, and Tally-Style Excel Export.
