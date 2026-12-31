import { StoreProvider, useStore } from './context/StoreContext'
import { ThemeProvider, useThemeMode } from './context/ThemeContext'
import AdminDashboardPage from './pages/AdminDashboardPage'
import NotFoundPage from './pages/NotFoundPage'
import ProductsPage from './pages/ProductsPage'
import StorefrontPage from './pages/StorefrontPage'
import SupportPage from './pages/SupportPage'

function TramaShell() {
  const { mode } = useThemeMode()
  const { route } = useStore()

  let Page = StorefrontPage
  if (route === 'admin') Page = AdminDashboardPage
  else if (route === 'products') Page = ProductsPage
  else if (route === 'support') Page = SupportPage
  else if (route === 'not-found') Page = NotFoundPage

  return (
    <div data-theme={mode} className="min-h-screen bg-canvas font-sans text-ink">
      <Page />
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
