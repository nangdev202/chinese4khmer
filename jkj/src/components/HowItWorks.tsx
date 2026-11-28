import React from 'react'
import { usePreferences } from '../context/preferences'

const HowItWorks: React.FC = () => {
  const { t } = usePreferences()
  const steps = [
    {
      icon: '🛒',
      title: t('how.step1'),
      description: t('how.step1.desc'),
    },
    {
      icon: '💳',
      title: t('how.step2'),
      description: t('how.step2.desc'),
    },
    {
      icon: '✉️',
      title: t('how.step3'),
      description: t('how.step3.desc'),
    },
    {
      icon: '🔑',
      title: t('how.step4'),
      description: t('how.step4.desc'),
    },
  ]

  return (
    <section className="py-24 px-6 bg-white">
      <div className="max-w-[1180px] mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-6">
            {t('how.title')}
          </h2>
          <p className="text-gray-600 max-w-2xl mx-auto">
            {t('how.description')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {steps.map((step, index) => (
            <div
              key={index}
              className="relative bg-[#f7faf8] p-7 rounded-3xl border border-emerald-950/5 transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_20px_50px_rgba(6,78,59,.10)]"
            >
              <div className="absolute -top-3 left-7 h-7 w-7 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center shadow-lg">
                {index + 1}
              </div>
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5 bg-white border border-emerald-100 text-2xl shadow-sm">
                {step.icon}
              </div>
              <h3 className="text-xl font-medium mb-2">
                {step.title}
              </h3>
              <p className="text-gray-600 text-sm line-clamp-2">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default HowItWorks