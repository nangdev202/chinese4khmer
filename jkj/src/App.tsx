import React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import HeroSection from './components/HeroSection'
import CatalogSection from './components/CatalogSection'
import CartSection from './components/CartSection'
import HowItWorks from './components/HowItWorks'
import FAQSection from './components/FAQSection'
import ContactSection from './components/ContactSection'
import Footer from './components/Footer'
import Dashboard from './components/Dashboard'
import { PreferencesProvider } from './context/PreferencesProvider'

const App: React.FC = () => {
  return (
    <PreferencesProvider>
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Header />
        <main className="pt-20">
          <Routes>
            <Route index element={<HeroSection />} />
            <Route path="catalog" element={<CatalogSection />} />
            <Route path="cart" element={<CartSection />} />
            <Route path="how" element={<HowItWorks />} />
            <Route path="faq" element={<FAQSection />} />
            <Route path="contact" element={<ContactSection />} />
        <Route path="dashboard" element={<Dashboard />} />
      </Routes>
        </main>
        <Footer />
      </Router>
    </PreferencesProvider>
  )
}

export default App