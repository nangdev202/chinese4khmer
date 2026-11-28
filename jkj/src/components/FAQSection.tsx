import React from 'react'
import { usePreferences } from '../context/preferences'

const FAQSection: React.FC = () => {
  const { t } = usePreferences()
  const faqs = [
    {
      question: t('faq.q1'),
      answer: t('faq.a1'),
    },
    {
      question: t('faq.q2'),
      answer: t('faq.a2'),
    },
    {
      question: t('faq.q3'),
      answer: t('faq.a3'),
    },
    {
      question: t('faq.q4'),
      answer: t('faq.a4'),
    },
  ]

  return (
    <section className="py-24 px-6 bg-[#f7fafb]">
      <div className="max-w-[1180px] mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold mb-6">
            {t('faq.title')}
          </h2>
        </div>

        <div className="max-w-3xl mx-auto space-y-3">
          {faqs.map((faq, index) => (
            <details key={index} className="group bg-white rounded-2xl px-6 border border-emerald-950/8 shadow-sm open:shadow-[0_18px_45px_rgba(6,78,59,.08)]">
              <summary className="flex justify-between items-center cursor-pointer py-6 list-none">
                <h3 className="text-lg font-medium text-gray-800">
                  {faq.question}
                </h3>
                <svg
                  className="w-5 h-5 text-emerald-700 transition-transform duration-300 group-open:rotate-180"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                >
                  <path
                    className="stroke-current"
                    d="M5 15l7-7 7 7"
                  />
                </svg>
              </summary>
              <p className="pb-6 -mt-1 text-gray-600 leading-relaxed">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export default FAQSection