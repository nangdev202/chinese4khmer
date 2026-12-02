/** G + letter navigation in the admin panel. */
export const GO_TO: Record<string, { to: string; label: string }> = {
  d: { to: '/admin', label: 'Dashboard' },
  r: { to: '/admin/reports', label: 'Reports' },
  n: { to: '/admin/pos', label: 'Point of sale' },
  o: { to: '/admin/orders', label: 'Orders' },
  f: { to: '/admin/fulfillment', label: 'Fulfillment' },
  p: { to: '/admin/products', label: 'Products' },
  i: { to: '/admin/inventory', label: 'Inventory' },
  m: { to: '/admin/promotions', label: 'Promotions' },
  c: { to: '/admin/customers', label: 'Customers' },
  s: { to: '/admin/support', label: 'Support' },
  y: { to: '/admin/payments', label: 'Payments' },
  a: { to: '/admin/activity', label: 'Activity log' },
  t: { to: '/admin/settings', label: 'Settings' },
}
