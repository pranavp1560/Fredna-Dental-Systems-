import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { ERPProvider, useERP } from '@/store/ERPContext'
import type { ModuleKey } from '@/types/erp'
import { AppShell } from '@/components/layout/AppShell'
import { SalesmanShell } from '@/components/salesman/SalesmanShell'
import { ToastContainer } from '@/components/shared/ToastContainer'
import { BrandLogo } from '@/components/shared/BrandLogo'

import { ERPLoginPage } from '@/pages/auth/ERPLoginPage'
import { SalesmanLoginPage } from '@/pages/auth/SalesmanLoginPage'

import { DashboardPage } from '@/pages/DashboardPage'
import { OrdersPage } from '@/pages/operations/OrdersPage'
import { OrderFormPage } from '@/pages/operations/OrderFormPage'
import { InvoicesPage } from '@/pages/operations/InvoicesPage'
import { SurgicalGuidePage } from '@/pages/operations/SurgicalGuidePage'
import { SurgicalGuideFormPage } from '@/pages/operations/SurgicalGuideFormPage'
import { PurchasesPage } from '@/pages/operations/PurchasesPage'
import { PurchaseFormPage } from '@/pages/operations/PurchaseFormPage'
import { CreditNotesPage } from '@/pages/operations/CreditNotesPage'
import { CreditNoteFormPage } from '@/pages/operations/CreditNoteFormPage'
import { DebitNotesPage } from '@/pages/operations/DebitNotesPage'
import { DebitNoteFormPage } from '@/pages/operations/DebitNoteFormPage'
import { ProductsCatalogPage } from '@/pages/inventory/ProductsCatalogPage'
import { ProductFormPage } from '@/pages/inventory/ProductFormPage'
import { StockMovementPage } from '@/pages/inventory/StockMovementPage'
import { CustomersMasterPage } from '@/pages/masters/CustomersMasterPage'
import { CustomerDetailPage } from '@/pages/masters/CustomerDetailPage'
import { VendorsMasterPage } from '@/pages/masters/VendorsMasterPage'
import { ProductGroupsPage } from '@/pages/masters/ProductGroupsPage'
import { ProductSubgroupsPage } from '@/pages/masters/ProductSubgroupsPage'
import { SurgicalGuideProductsPage } from '@/pages/masters/SurgicalGuideProductsPage'
import {
  CustomerFormPage,
  ProductGroupFormPage,
  ProductSubgroupFormPage,
  SurgicalGuideProductFormPage,
  VendorFormPage,
} from '@/pages/masters/MasterFormPages'
import { ModuleImportPage } from '@/pages/imports/ModuleImportPage'
import { ImportFeedsPage } from '@/pages/ImportFeedsPage'
import { ReportsCenterPage } from '@/pages/reports/ReportsCenterPage'
import { TallyReportsPage } from '@/pages/reports/TallyReportsPage'
import { UserRolePage } from '@/pages/admin/UserRolePage'
import { UserManagementPage } from '@/pages/admin/UserManagementPage'
import { SettingsPage } from '@/pages/admin/SettingsPage'
import { DownloadsPage } from '@/pages/DownloadsPage'

import { SalesmanHomePage } from '@/pages/salesman/SalesmanHomePage'
import { SalesmanCustomersPage } from '@/pages/salesman/SalesmanCustomersPage'
import { SalesmanCustomerDetailPage } from '@/pages/salesman/SalesmanCustomerDetailPage'
import { SalesmanNewOrderPage } from '@/pages/salesman/SalesmanNewOrderPage'
import { SalesmanOrdersPage } from '@/pages/salesman/SalesmanOrdersPage'
import { SalesmanProfilePage } from '@/pages/salesman/SalesmanProfilePage'

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-bg">
      <div className="flex flex-col items-center gap-4 text-center">
        <BrandLogo size="lg" />
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-blue border-t-transparent" />
        <div className="text-xs font-medium text-brand-text-secondary">Restoring secure session...</div>
      </div>
    </div>
  )
}

function RootRedirect() {
  const { authSession, authLoading } = useERP()
  if (authLoading) return <AuthLoadingScreen />
  if (authSession?.authenticated && authSession.portal === 'salesman') {
    return <Navigate to="/salesman/dashboard" replace />
  }
  if (authSession?.authenticated && authSession.portal === 'erp') {
    return <Navigate to="/erp/dashboard" replace />
  }
  return <Navigate to="/erp/login" replace />
}

function ERPRouteGuard({ children }: { children: React.ReactNode }) {
  const { authSession, activeUser, authLoading } = useERP()
  if (authLoading) return <AuthLoadingScreen />
  if (!authSession?.authenticated || !activeUser || activeUser.status !== 'Active') {
    return <Navigate to="/erp/login" replace />
  }
  // Strictly prevent Salesman users from accessing ERP URLs directly
  if (authSession.portal === 'salesman' || activeUser.portalAccess === 'salesman') {
    return <Navigate to="/salesman/dashboard" replace />
  }
  return <AppShell>{children}</AppShell>
}

function SalesmanRouteGuard({ children }: { children: React.ReactNode }) {
  const { authSession, activeUser, authLoading } = useERP()
  if (authLoading) return <AuthLoadingScreen />
  if (!authSession?.authenticated || authSession.portal !== 'salesman' || !activeUser || activeUser.status !== 'Active') {
    return <Navigate to="/salesman/login" replace />
  }
  const eligible =
    activeUser.portalAccess === 'salesman' ||
    activeUser.portalAccess === 'both' ||
    activeUser.role === 'Sales Executive'
  if (!eligible) {
    return <Navigate to="/salesman/login" replace />
  }
  return <SalesmanShell>{children}</SalesmanShell>
}

function PermissionGate({ module, children }: { module: ModuleKey; children: React.ReactNode }) {
  const { can, activeRole } = useERP()
  if (!can(module, 'view')) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">Access Restricted</h2>
        <p className="mt-1 text-xs text-slate-500">
          The active role (<strong>{activeRole?.name}</strong>) does not have view permission for this module. Update role permissions in User Management or switch users in the top header.
        </p>
      </div>
    )
  }
  return <>{children}</>
}

function renderERPPage(module: ModuleKey, element: React.ReactNode) {
  return (
    <ERPRouteGuard>
      <PermissionGate module={module}>{element}</PermissionGate>
    </ERPRouteGuard>
  )
}

export function App() {
  return (
    <ERPProvider>
      <BrowserRouter>
        <Routes>
          {/* Root & Portal Login Routes */}
          <Route path="/" element={<RootRedirect />} />
          <Route path="/erp/login" element={<ERPLoginPage />} />
          <Route path="/salesman/login" element={<SalesmanLoginPage />} />

          {/* Salesman Mobile App Portal */}
          <Route path="/salesman" element={<Navigate to="/salesman/dashboard" replace />} />
          <Route path="/salesman/dashboard" element={<SalesmanRouteGuard><SalesmanHomePage /></SalesmanRouteGuard>} />
          <Route path="/salesman/customers" element={<SalesmanRouteGuard><SalesmanCustomersPage /></SalesmanRouteGuard>} />
          <Route path="/salesman/customers/:id" element={<SalesmanRouteGuard><SalesmanCustomerDetailPage /></SalesmanRouteGuard>} />
          <Route path="/salesman/new-order" element={<SalesmanRouteGuard><SalesmanNewOrderPage /></SalesmanRouteGuard>} />
          <Route path="/salesman/orders" element={<SalesmanRouteGuard><SalesmanOrdersPage /></SalesmanRouteGuard>} />
          <Route path="/salesman/profile" element={<SalesmanRouteGuard><SalesmanProfilePage /></SalesmanRouteGuard>} />

          {/* ERP Portal Dashboard */}
          <Route path="/erp/dashboard" element={renderERPPage('dashboard', <DashboardPage />)} />
          <Route path="/erp" element={<Navigate to="/erp/dashboard" replace />} />

          {/* OPERATIONS */}
          <Route path="/orders" element={renderERPPage('orders', <OrdersPage />)} />
          <Route path="/orders/new" element={renderERPPage('orders', <OrderFormPage />)} />
          <Route path="/orders/:id/edit" element={renderERPPage('orders', <OrderFormPage />)} />
          <Route path="/orders/import" element={renderERPPage('orders', <ModuleImportPage moduleSlug="orders" />)} />

          <Route path="/invoices" element={renderERPPage('invoices', <InvoicesPage />)} />

          <Route path="/surgical-guides" element={renderERPPage('surgicalGuides', <SurgicalGuidePage />)} />
          <Route path="/surgical-guides/new" element={renderERPPage('surgicalGuides', <SurgicalGuideFormPage />)} />
          <Route path="/surgical-guides/:id/edit" element={renderERPPage('surgicalGuides', <SurgicalGuideFormPage />)} />
          <Route path="/surgical-guides/import" element={renderERPPage('surgicalGuides', <ModuleImportPage moduleSlug="surgicalGuides" />)} />

          <Route path="/purchases" element={renderERPPage('purchases', <PurchasesPage />)} />
          <Route path="/purchases/new" element={renderERPPage('purchases', <PurchaseFormPage />)} />
          <Route path="/purchases/:id/edit" element={renderERPPage('purchases', <PurchaseFormPage />)} />
          <Route path="/purchases/import" element={renderERPPage('purchases', <ModuleImportPage moduleSlug="purchases" />)} />

          <Route path="/credit-notes" element={renderERPPage('creditNotes', <CreditNotesPage />)} />
          <Route path="/credit-notes/new" element={renderERPPage('creditNotes', <CreditNoteFormPage />)} />
          <Route path="/credit-notes/import" element={renderERPPage('creditNotes', <ModuleImportPage moduleSlug="creditNotes" />)} />

          <Route path="/debit-notes" element={renderERPPage('debitNotes', <DebitNotesPage />)} />
          <Route path="/debit-notes/new" element={renderERPPage('debitNotes', <DebitNoteFormPage />)} />
          <Route path="/debit-notes/import" element={renderERPPage('debitNotes', <ModuleImportPage moduleSlug="debitNotes" />)} />

          {/* INVENTORY */}
          <Route path="/products" element={renderERPPage('products', <ProductsCatalogPage />)} />
          <Route path="/products/new" element={renderERPPage('products', <ProductFormPage />)} />
          <Route path="/products/:id/edit" element={renderERPPage('products', <ProductFormPage />)} />
          <Route path="/products/import" element={renderERPPage('products', <ModuleImportPage moduleSlug="products" />)} />

          <Route path="/stock-movement" element={renderERPPage('stockMovement', <StockMovementPage />)} />

          {/* MASTERS */}
          <Route path="/customers" element={renderERPPage('customers', <CustomersMasterPage />)} />
          <Route path="/customers/new" element={renderERPPage('customers', <CustomerFormPage />)} />
          <Route path="/customers/import" element={renderERPPage('customers', <ModuleImportPage moduleSlug="customers" />)} />
          <Route path="/customers/:id/edit" element={renderERPPage('customers', <CustomerFormPage />)} />
          <Route path="/customers/:id" element={renderERPPage('customers', <CustomerDetailPage />)} />

          <Route path="/vendors" element={renderERPPage('vendors', <VendorsMasterPage />)} />
          <Route path="/vendors/new" element={renderERPPage('vendors', <VendorFormPage />)} />
          <Route path="/vendors/:id/edit" element={renderERPPage('vendors', <VendorFormPage />)} />
          <Route path="/vendors/import" element={renderERPPage('vendors', <ModuleImportPage moduleSlug="vendors" />)} />

          <Route path="/product-groups" element={renderERPPage('productGroups', <ProductGroupsPage />)} />
          <Route path="/product-groups/new" element={renderERPPage('productGroups', <ProductGroupFormPage />)} />
          <Route path="/product-groups/:id/edit" element={renderERPPage('productGroups', <ProductGroupFormPage />)} />
          <Route path="/product-groups/import" element={renderERPPage('productGroups', <ModuleImportPage moduleSlug="productGroups" />)} />

          <Route path="/product-subgroups" element={renderERPPage('productSubgroups', <ProductSubgroupsPage />)} />
          <Route path="/product-subgroups/new" element={renderERPPage('productSubgroups', <ProductSubgroupFormPage />)} />
          <Route path="/product-subgroups/:id/edit" element={renderERPPage('productSubgroups', <ProductSubgroupFormPage />)} />
          <Route path="/product-subgroups/import" element={renderERPPage('productSubgroups', <ModuleImportPage moduleSlug="productSubgroups" />)} />

          <Route path="/surgical-guide-products" element={renderERPPage('surgicalGuideProducts', <SurgicalGuideProductsPage />)} />
          <Route path="/surgical-guide-products/new" element={renderERPPage('surgicalGuideProducts', <SurgicalGuideProductFormPage />)} />
          <Route path="/surgical-guide-products/:id/edit" element={renderERPPage('surgicalGuideProducts', <SurgicalGuideProductFormPage />)} />
          <Route path="/surgical-guide-products/import" element={renderERPPage('surgicalGuideProducts', <ModuleImportPage moduleSlug="surgicalGuideProducts" />)} />

          {/* REPORTS */}
          <Route path="/reports" element={renderERPPage('reports', <ReportsCenterPage />)} />
          <Route path="/tally-report" element={renderERPPage('tally', <TallyReportsPage />)} />

          {/* ADMINISTRATION */}
          <Route path="/admin/users" element={renderERPPage('userRoles', <UserRolePage />)} />
          <Route path="/admin/permissions" element={renderERPPage('userManagement', <UserManagementPage />)} />
          <Route path="/admin/settings" element={renderERPPage('settings', <SettingsPage />)} />

          {/* IMPORT FEEDS & DOWNLOADS */}
          <Route path="/import-feeds" element={renderERPPage('importFeeds', <ImportFeedsPage />)} />
          <Route path="/downloads" element={renderERPPage('downloads', <DownloadsPage />)} />

          {/* Clean redirects */}
          <Route path="/admin/roles" element={<Navigate to="/admin/permissions" replace />} />
          <Route path="/sales/orders" element={<Navigate to="/orders" replace />} />
          <Route path="/sales/invoices" element={<Navigate to="/invoices" replace />} />
          <Route path="/inventory/products" element={<Navigate to="/products" replace />} />
          <Route path="/inventory/stock" element={<Navigate to="/stock-movement" replace />} />
          <Route path="/masters/customers" element={<Navigate to="/customers" replace />} />
          <Route path="/masters/vendors" element={<Navigate to="/vendors" replace />} />
          <Route path="/reports/tally" element={<Navigate to="/tally-report" replace />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </ERPProvider>
  )
}

export default App
