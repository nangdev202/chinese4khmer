import React from 'react'
import { usePreferences } from '../context/preferences'

const ContactSection: React.FC = () => {
  const { t } = usePreferences()
  return (
    <section className="py-24 px-6 bg-emerald-950 text-white">
      <div className="max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          <div>
            <h2 className="text-4xl font-bold mb-6">
              {t('contact.title')}
            </h2>
            <p className="text-emerald-100/75 text-lg mb-8">
              {t('contact.description')}
            </p>
            <div className="flex items-center gap-3">
              <a
                href="https://wa.me/6281368968924"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-400 text-emerald-950 px-7 py-4 rounded-full font-black hover:bg-white transition-colors shadow-xl"
              >
                📱 {t('contact.support')}
              </a>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 lg:grid-cols-1 gap-4">
            <div>
              <h3 className="text-xl font-medium mb-4">{t('contact.address')}</h3>
              <p className="text-gray-500">
                Jakarta, Indonesia
              </p>
            </div>
            <div>
              <h3 className="text-xl font-medium mb-4">{t('contact.hours')}</h3>
              <p className="text-gray-500">
                {t('contact.days')}
              </p>
            </div>
            <div>
              <h3 className="text-xl font-medium mb-4">{t('contact.email')}</h3>
              <p className="text-gray-500">
                contact@jkj.com
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default ContactSection