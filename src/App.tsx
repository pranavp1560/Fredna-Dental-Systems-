import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ERPProvider } from '@/store/ERPContext'
import { AppShell } from '@/components/layout/AppShell'
import { ToastContainer } from '@/components/shared/ToastContainer'

import { DashboardPage } from '@/pages/DashboardPage'
import { ProductsStockPage } from '@/pages/simple/ProductsStockPage'
import { OrdersSalesPage } from '@/pages/simple/OrdersSalesPage'
import { InvoiceBillingPage } from '@/pages/simple/InvoiceBillingPage'
import { CustomersPaymentsPage } from '@/pages/simple/CustomersPaymentsPage'
import { SimpleReportsPage } from '@/pages/simple/SimpleReportsPage'
import { TallyReportPage } from '@/pages/simple/TallyReportPage'
import { UsersRolesPage } from '@/pages/admin/UsersRolesPage'
import { RoleManagementPage } from '@/pages/admin/RoleManagementPage'
import { ChannelPricingPage } from '@/pages/admin/ChannelPricingPage'
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage'

export function App() {
  return (
    <ERPProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/products" element={<ProductsStockPage />} />
            <Route path="/orders" element={<OrdersSalesPage />} />
            <Route path="/invoices" element={<InvoiceBillingPage />} />
            <Route path="/customers" element={<CustomersPaymentsPage />} />
            <Route path="/reports" element={<SimpleReportsPage />} />
            <Route path="/tally-report" element={<TallyReportPage />} />

            {/* Administration */}
            <Route path="/admin/users" element={<UsersRolesPage />} />
            <Route path="/admin/roles" element={<RoleManagementPage />} />
            <Route path="/admin/channel-pricing" element={<ChannelPricingPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />

            {/* Clean redirects from legacy URLs */}
            <Route path="/sales/orders" element={<Navigate to="/orders" replace />} />
            <Route path="/sales/invoices" element={<Navigate to="/invoices" replace />} />
            <Route path="/inventory/products" element={<Navigate to="/products" replace />} />
            <Route path="/inventory/batches" element={<Navigate to="/products?tab=expiry" replace />} />
            <Route path="/inventory/stock" element={<Navigate to="/products" replace />} />
            <Route path="/accounts/receipts" element={<Navigate to="/customers?pay=1" replace />} />
            <Route path="/masters/customers" element={<Navigate to="/customers" replace />} />
            <Route path="/masters/price-lists" element={<Navigate to="/admin/channel-pricing" replace />} />
            <Route path="/settings/users" element={<Navigate to="/admin/users" replace />} />
            <Route path="/settings/*" element={<Navigate to="/admin/settings" replace />} />
            <Route path="/reports/tally" element={<Navigate to="/tally-report" replace />} />
            <Route path="/reports/*" element={<Navigate to="/reports" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
        <ToastContainer />
      </BrowserRouter>
    </ERPProvider>
  )
}

export default App
