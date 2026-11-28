import { StorefrontPage } from './pages/StorefrontPage'
import { LanguageProvider } from './i18n'

function App() {
  return (
    <LanguageProvider>
      <StorefrontPage />
    </LanguageProvider>
  )
}

export default App
