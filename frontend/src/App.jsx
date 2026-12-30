import { StoreProvider, useStore } from './context/StoreContext'
import { ThemeProvider, useThemeMode } from './context/ThemeContext'
import AdminDashboardPage from './pages/AdminDashboardPage'
import StorefrontPage from './pages/StorefrontPage'

function TramaShell() {
  const { mode } = useThemeMode()
  const { admin } = useStore()

  return (
    <div data-theme={mode} className="min-h-screen bg-canvas font-sans text-ink">
      {admin ? <AdminDashboardPage /> : <StorefrontPage />}
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <StoreProvider>
        <TramaShell />
      </StoreProvider>
    </ThemeProvider>
  )
}
