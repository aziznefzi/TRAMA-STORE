import { useEffect, useState } from 'react'
import AdminLoginGate from '../components/admin/AdminLoginGate'
import AdminSidebar from '../components/admin/AdminSidebar'
import AdminTopbar from '../components/admin/AdminTopbar'
import AdminUtilityModals from '../components/admin/AdminUtilityModals'
import AuditLogSection from '../components/admin/AuditLogSection'
import CouponsSection from '../components/admin/CouponsSection'
import CustomersTable from '../components/admin/CustomersTable'
import KpiGrid from '../components/admin/KpiGrid'
import OrderDetailModal from '../components/admin/OrderDetailModal'
import OrdersTable from '../components/admin/OrdersTable'
import ProductsVariantsGrid from '../components/admin/ProductsVariantsGrid'
import RevenueChart from '../components/admin/RevenueChart'
import SettingsSection from '../components/admin/SettingsSection'
import VariantManagerModal from '../components/admin/VariantManagerModal'
import FilterSelect from '../components/common/FilterSelect'
import { useStore } from '../context/StoreContext'
import { authApi } from '../services/authApi'

export default function AdminDashboardPage() {
  const { section, period, setPeriod } = useStore()
  const [authStatus, setAuthStatus] = useState('checking') // 'checking' | 'authenticated' | 'unauthenticated'

  useEffect(() => {
    let active = true
    authApi
      .fetchSession()
      .then(() => {
        if (active) setAuthStatus('authenticated')
      })
      .catch(() => {
        if (active) setAuthStatus('unauthenticated')
      })
    return () => {
      active = false
    }
  }, [])

  const handleSignOut = async () => {
    try {
      await authApi.logout()
    } catch {
      // Clear local gate state regardless
    }
    setAuthStatus('unauthenticated')
  }

  if (authStatus === 'checking') {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas text-ink">
        <p className="text-sm tracking-[.15em] text-muted uppercase">
          Verifying studio security session…
        </p>
      </div>
    )
  }

  if (authStatus !== 'authenticated') {
    return <AdminLoginGate onAuthenticated={() => setAuthStatus('authenticated')} />
  }

  return (
    <div className="flex min-h-screen">
      <AdminSidebar onSignOut={handleSignOut} />

      <div className="min-w-0 flex-1">
        <AdminTopbar />

        <main className="mx-auto max-w-[1540px] p-4 sm:p-7 lg:p-9">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-xs font-semibold tracking-[.2em] text-earth uppercase">
                TRAMA / Studio
              </p>
              <h1 className="font-serif text-5xl leading-none font-medium tracking-tight">
                {section}
              </h1>
              <p className="mt-2 text-sm text-muted">
                {section === 'Overview'
                  ? 'A considered view of your store’s performance.'
                  : 'Manage your storefront from the studio workspace.'}
              </p>
            </div>

            {section === 'Overview' && (
              <FilterSelect
                name="Date range"
                value={String(period)}
                onChange={(val) => setPeriod(Number(val) || 30)}
                options={[
                  ['7', 'Last 7 days'],
                  ['30', 'Last 30 days'],
                  ['90', 'Last 90 days'],
                ]}
              />
            )}
          </div>

          {section === 'Overview' && (
            <>
              <KpiGrid />
              <RevenueChart />
            </>
          )}

          {['Overview', 'Orders'].includes(section) && <OrdersTable />}
          {section === 'Products & Variants' && <ProductsVariantsGrid />}
          {section === 'Customers' && <CustomersTable />}
          {section === 'Coupons' && <CouponsSection />}
          {section === 'Audit Log' && <AuditLogSection />}
          {section === 'Settings' && <SettingsSection />}
        </main>
      </div>

      <VariantManagerModal />
      <OrderDetailModal />
      <AdminUtilityModals />
    </div>
  )
}
