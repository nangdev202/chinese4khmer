import { BrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from '../components/ui/ErrorBoundary'
import { LanguageProvider } from '../i18n'
import { AppRoutes } from './AppRoutes'
import '../styles/app.css'
import '../styles/panel.css'

export function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </LanguageProvider>
    </ErrorBoundary>
  )
}
