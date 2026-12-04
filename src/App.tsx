import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ERPProvider } from '@/store/ERPContext'
import { AppShell } from '@/components/layout/AppShell'
import { ToastContainer } from '@/components/shared/ToastContainer'

import { DashboardPage } from '@/pages/DashboardPage'
import { SalesOrdersPage } from '@/pages/sales/SalesOrdersPage'
import { QuotationsPage } from '@/pages/sales/QuotationsPage'
import { DispatchPage } from '@/pages/sales/DispatchPage'
import { SalesInvoicesPage } from '@/pages/sales/SalesInvoicesPage'
import { SalesReturnsPage } from '@/pages/sales/SalesReturnsPage'
import { CreditNotesPage } from '@/pages/sales/CreditNotesPage'

import { SuppliersPage } from '@/pages/purchase/SuppliersPage'
import { PurchaseOrdersPage } from '@/pages/purchase/PurchaseOrdersPage'
import { GoodsReceiptPage } from '@/pages/purchase/GoodsReceiptPage'
import { PurchaseInvoicesPage } from '@/pages/purchase/PurchaseInvoicesPage'
import { PurchaseReturnsPage } from '@/pages/purchase/PurchaseReturnsPage'

import { ProductsPage } from '@/pages/inventory/ProductsPage'
import { ProductDetailPage } from '@/pages/inventory/ProductDetailPage'
import { StockOverviewPage } from '@/pages/inventory/StockOverviewPage'
import { BatchesExpiryPage } from '@/pages/inventory/BatchesExpiryPage'
import { StockLedgerPage } from '@/pages/inventory/StockLedgerPage'
import { StockAdjustmentsPage } from '@/pages/inventory/StockAdjustmentsPage'
import { StockTransfersPage } from '@/pages/inventory/StockTransfersPage'

import { CustomerLedgerPage } from '@/pages/accounts/CustomerLedgerPage'
import { SupplierLedgerPage } from '@/pages/accounts/SupplierLedgerPage'
import { ReceiptEntryPage } from '@/pages/accounts/ReceiptEntryPage'
import { PaymentEntryPage } from '@/pages/accounts/PaymentEntryPage'
import { OutstandingReceivablesPage } from '@/pages/accounts/OutstandingReceivablesPage'
import { OutstandingPayablesPage } from '@/pages/accounts/OutstandingPayablesPage'
import { CashBankPage } from '@/pages/accounts/CashBankPage'

import { SalesReportsPage } from '@/pages/reports/SalesReportsPage'
import { PurchaseReportsPage } from '@/pages/reports/PurchaseReportsPage'
import { StockReportsPage } from '@/pages/reports/StockReportsPage'
import { ProfitLossPage } from '@/pages/reports/ProfitLossPage'
import { TrialBalancePage } from '@/pages/reports/TrialBalancePage'
import { BalanceSheetPage } from '@/pages/reports/BalanceSheetPage'
import { GSTReportsPage } from '@/pages/reports/GSTReportsPage'
import { TallyExportPage } from '@/pages/reports/TallyExportPage'

import { CustomersPage } from '@/pages/masters/CustomersPage'
import { CustomerDetailPage } from '@/pages/masters/CustomerDetailPage'
import {
  CategoriesMasterPage,
  PriceListsPage,
  TaxHSNPage,
  WarehousesPage,
} from '@/pages/masters/MastersSubPages'

import {
  CompanyProfilePage,
  FinancialYearPage,
  InvoiceConfigPage,
  UsersPermissionsPage,
} from '@/pages/settings/SettingsPages'

export function App() {
  return (
    <ERPProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />

            {/* Sales & Orders */}
            <Route path="/sales/orders" element={<SalesOrdersPage />} />
            <Route path="/sales/quotations" element={<QuotationsPage />} />
            <Route path="/sales/dispatch" element={<DispatchPage />} />
            <Route path="/sales/invoices" element={<SalesInvoicesPage />} />
            <Route path="/sales/returns" element={<SalesReturnsPage />} />
            <Route path="/sales/credit-notes" element={<CreditNotesPage />} />

            {/* Purchase */}
            <Route path="/purchase/suppliers" element={<SuppliersPage />} />
            <Route path="/purchase/orders" element={<PurchaseOrdersPage />} />
            <Route path="/purchase/grn" element={<GoodsReceiptPage />} />
            <Route path="/purchase/invoices" element={<PurchaseInvoicesPage />} />
            <Route path="/purchase/returns" element={<PurchaseReturnsPage />} />

            {/* Inventory */}
            <Route path="/inventory/products" element={<ProductsPage />} />
            <Route path="/inventory/products/:id" element={<ProductDetailPage />} />
            <Route path="/inventory/stock" element={<StockOverviewPage />} />
            <Route path="/inventory/batches" element={<BatchesExpiryPage />} />
            <Route path="/inventory/ledger" element={<StockLedgerPage />} />
            <Route path="/inventory/adjustments" element={<StockAdjustmentsPage />} />
            <Route path="/inventory/transfers" element={<StockTransfersPage />} />

            {/* Accounts */}
            <Route path="/accounts/customer-ledger" element={<CustomerLedgerPage />} />
            <Route path="/accounts/supplier-ledger" element={<SupplierLedgerPage />} />
            <Route path="/accounts/receipts" element={<ReceiptEntryPage />} />
            <Route path="/accounts/payments" element={<PaymentEntryPage />} />
            <Route path="/accounts/receivables" element={<OutstandingReceivablesPage />} />
            <Route path="/accounts/payables" element={<OutstandingPayablesPage />} />
            <Route path="/accounts/cash-bank" element={<CashBankPage />} />

            {/* Reports */}
            <Route path="/reports/sales" element={<SalesReportsPage />} />
            <Route path="/reports/purchase" element={<PurchaseReportsPage />} />
            <Route path="/reports/stock" element={<StockReportsPage />} />
            <Route path="/reports/profit-loss" element={<ProfitLossPage />} />
            <Route path="/reports/trial-balance" element={<TrialBalancePage />} />
            <Route path="/reports/balance-sheet" element={<BalanceSheetPage />} />
            <Route path="/reports/gst" element={<GSTReportsPage />} />
            <Route path="/reports/tally-export" element={<TallyExportPage />} />

            {/* Masters */}
            <Route path="/masters/customers" element={<CustomersPage />} />
            <Route path="/masters/customers/:id" element={<CustomerDetailPage />} />
            <Route path="/masters/suppliers" element={<SuppliersPage />} />
            <Route path="/masters/categories" element={<CategoriesMasterPage />} />
            <Route path="/masters/price-lists" element={<PriceListsPage />} />
            <Route path="/masters/tax-hsn" element={<TaxHSNPage />} />
            <Route path="/masters/warehouses" element={<WarehousesPage />} />

            {/* Settings */}
            <Route path="/settings/company" element={<CompanyProfilePage />} />
            <Route path="/settings/invoice" element={<InvoiceConfigPage />} />
            <Route path="/settings/users" element={<UsersPermissionsPage />} />
            <Route path="/settings/financial-year" element={<FinancialYearPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
        <ToastContainer />
      </BrowserRouter>
    </ERPProvider>
  )
}

export default App
