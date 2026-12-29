import React, { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { ERPProvider, useERP } from '@/store/ERPContext'
import type { ModuleKey } from '@/types/erp'
import { AppShell } from '@/components/layout/AppShell'
import { SalesmanShell } from '@/components/salesman/SalesmanShell'
import { ToastContainer } from '@/components/shared/ToastContainer'
import { BrandLogo } from '@/components/shared/BrandLogo'

// Keep login routes eagerly loaded so first paint on unauthenticated entry is instant
import { ERPLoginPage } from '@/pages/auth/ERPLoginPage'
import { SalesmanLoginPage } from '@/pages/auth/SalesmanLoginPage'

// Lazy-loaded ERP & Salesman portal modules (route-level code splitting)
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const OrdersPage = lazy(() => import('@/pages/operations/OrdersPage').then((m) => ({ default: m.OrdersPage })))
const OrderFormPage = lazy(() => import('@/pages/operations/OrderFormPage').then((m) => ({ default: m.OrderFormPage })))
const InvoicesPage = lazy(() => import('@/pages/operations/InvoicesPage').then((m) => ({ default: m.InvoicesPage })))
const SurgicalGuidePage = lazy(() => import('@/pages/operations/SurgicalGuidePage').then((m) => ({ default: m.SurgicalGuidePage })))
const SurgicalGuideFormPage = lazy(() => import('@/pages/operations/SurgicalGuideFormPage').then((m) => ({ default: m.SurgicalGuideFormPage })))
const PurchasesPage = lazy(() => import('@/pages/operations/PurchasesPage').then((m) => ({ default: m.PurchasesPage })))
const PurchaseFormPage = lazy(() => import('@/pages/operations/PurchaseFormPage').then((m) => ({ default: m.PurchaseFormPage })))
const CreditNotesPage = lazy(() => import('@/pages/operations/CreditNotesPage').then((m) => ({ default: m.CreditNotesPage })))
const CreditNoteFormPage = lazy(() => import('@/pages/operations/CreditNoteFormPage').then((m) => ({ default: m.CreditNoteFormPage })))
const DebitNotesPage = lazy(() => import('@/pages/operations/DebitNotesPage').then((m) => ({ default: m.DebitNotesPage })))
const DebitNoteFormPage = lazy(() => import('@/pages/operations/DebitNoteFormPage').then((m) => ({ default: m.DebitNoteFormPage })))
const ProductsCatalogPage = lazy(() => import('@/pages/inventory/ProductsCatalogPage').then((m) => ({ default: m.ProductsCatalogPage })))
const ProductFormPage = lazy(() => import('@/pages/inventory/ProductFormPage').then((m) => ({ default: m.ProductFormPage })))
const StockMovementPage = lazy(() => import('@/pages/inventory/StockMovementPage').then((m) => ({ default: m.StockMovementPage })))
const CustomersMasterPage = lazy(() => import('@/pages/masters/CustomersMasterPage').then((m) => ({ default: m.CustomersMasterPage })))
const CustomerDetailPage = lazy(() => import('@/pages/masters/CustomerDetailPage').then((m) => ({ default: m.CustomerDetailPage })))
const VendorsMasterPage = lazy(() => import('@/pages/masters/VendorsMasterPage').then((m) => ({ default: m.VendorsMasterPage })))
const ProductGroupsPage = lazy(() => import('@/pages/masters/ProductGroupsPage').then((m) => ({ default: m.ProductGroupsPage })))
const ProductSubgroupsPage = lazy(() => import('@/pages/masters/ProductSubgroupsPage').then((m) => ({ default: m.ProductSubgroupsPage })))
const SurgicalGuideProductsPage = lazy(() => import('@/pages/masters/SurgicalGuideProductsPage').then((m) => ({ default: m.SurgicalGuideProductsPage })))
const CustomerFormPage = lazy(() => import('@/pages/masters/MasterFormPages').then((m) => ({ default: m.CustomerFormPage })))
const ProductGroupFormPage = lazy(() => import('@/pages/masters/MasterFormPages').then((m) => ({ default: m.ProductGroupFormPage })))
const ProductSubgroupFormPage = lazy(() => import('@/pages/masters/MasterFormPages').then((m) => ({ default: m.ProductSubgroupFormPage })))
const SurgicalGuideProductFormPage = lazy(() => import('@/pages/masters/MasterFormPages').then((m) => ({ default: m.SurgicalGuideProductFormPage })))
const VendorFormPage = lazy(() => import('@/pages/masters/MasterFormPages').then((m) => ({ default: m.VendorFormPage })))
const ModuleImportPage = lazy(() => import('@/pages/imports/ModuleImportPage').then((m) => ({ default: m.ModuleImportPage })))
const ImportFeedsPage = lazy(() => import('@/pages/ImportFeedsPage').then((m) => ({ default: m.ImportFeedsPage })))
const ReportsCenterPage = lazy(() => import('@/pages/reports/ReportsCenterPage').then((m) => ({ default: m.ReportsCenterPage })))
const TallyReportsPage = lazy(() => import('@/pages/reports/TallyReportsPage').then((m) => ({ default: m.TallyReportsPage })))
const UserRolePage = lazy(() => import('@/pages/admin/UserRolePage').then((m) => ({ default: m.UserRolePage })))
const UserManagementPage = lazy(() => import('@/pages/admin/UserManagementPage').then((m) => ({ default: m.UserManagementPage })))
const SettingsPage = lazy(() => import('@/pages/admin/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const DownloadsPage = lazy(() => import('@/pages/DownloadsPage').then((m) => ({ default: m.DownloadsPage })))

const SalesmanHomePage = lazy(() => import('@/pages/salesman/SalesmanHomePage').then((m) => ({ default: m.SalesmanHomePage })))
const SalesmanCustomersPage = lazy(() => import('@/pages/salesman/SalesmanCustomersPage').then((m) => ({ default: m.SalesmanCustomersPage })))
const SalesmanCustomerDetailPage = lazy(() => import('@/pages/salesman/SalesmanCustomerDetailPage').then((m) => ({ default: m.SalesmanCustomerDetailPage })))
const SalesmanNewOrderPage = lazy(() => import('@/pages/salesman/SalesmanNewOrderPage').then((m) => ({ default: m.SalesmanNewOrderPage })))
const SalesmanOrdersPage = lazy(() => import('@/pages/salesman/SalesmanOrdersPage').then((m) => ({ default: m.SalesmanOrdersPage })))
const SalesmanProfilePage = lazy(() => import('@/pages/salesman/SalesmanProfilePage').then((m) => ({ default: m.SalesmanProfilePage })))

function PageLoadingSkeleton() {
  return (
    <div className="space-y-4 p-1 animate-pulse" aria-busy="true" aria-label="Loading module">
      <div className="flex items-center justify-between">
        <div className="h-7 w-48 rounded-md bg-slate-200/80" />
        <div className="h-9 w-28 rounded-md bg-slate-200/80" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 rounded-lg bg-slate-200/60" />
        <div className="h-24 rounded-lg bg-slate-200/60" />
        <div className="h-24 rounded-lg bg-slate-200/60" />
        <div className="h-24 rounded-lg bg-slate-200/60" />
      </div>
      <div className="h-72 rounded-lg bg-slate-200/50" />
    </div>
  )
}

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
  return (
    <AppShell>
      <Suspense fallback={<PageLoadingSkeleton />}>{children}</Suspense>
    </AppShell>
  )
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
  return (
    <SalesmanShell>
      <Suspense fallback={<PageLoadingSkeleton />}>{children}</Suspense>
    </SalesmanShell>
  )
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
