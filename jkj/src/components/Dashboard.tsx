import React from 'react'

const Dashboard: React.FC = () => {
  return (
    <section className="py-24 px-6 bg-[f7fafb]">
      <div className="max-w-[1180px] mx-auto">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-6">Dashboard</h2>
          <p className="text-[64748b] text-lg">Dashboard page under construction</p>
        </div>
      </div>
      {/* <!-- Stats Cards --> */}
      <div className="grid lg:grid-cols-3 gap-6 mt-8">
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_4px_12px_rgba(15,35,55,.05)]">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-4">Total Products</h3>
          <p className="text-3xl font-bold text-[#08283e]">8</p>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_4px_12px_rgba(15,35,55,.05)]">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-4">Active Users</h3>
          <p className="text-3xl font-bold text-[#08283e]">1,247</p>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_4px_12px_rgba(15,35,55,.05)]">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-4">Revenue This Month</h3>
          <p className="text-3xl font-bold text-[#08283e]">$45,230</p>
        </div>
      </div>

      {/* <!-- Recent Activity --> */}
      <div className="mt-12 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-[0_4px_12px_rgba(15,35,55,.05)]">
        <h2 className="text-xl font-bold text-gray-900 mb-6">Recent Activity</h2>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 text-sm font-medium">
              ✓
            </div>
            <div>
              <p className="font-medium text-gray-900">New product added: Runway Gen-2 Account</p>
              <p className="text-sm text-gray-500">Just now</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-700 text-sm font-medium">
              💰
            </div>
            <div>
              <p className="font-medium text-gray-900">Order #1234 processed</p>
              <p className="text-sm text-gray-500">2 hours ago</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-700 text-sm font-medium">
              ⭐
            </div>
            <div>
              <p className="font-medium text-gray-900">4.8★ Average rating</p>
              <p className="text-sm text-gray-500">from 237 reviews</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default Dashboard