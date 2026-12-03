// Placeholder figures for the dashboard until the reports API exists.

export const metrics = [
  { label: "Total revenue", amount: "$24,780", change: "+12.8%", positive: true, note: "vs. last month", sparkline: "M0 31 C20 32 20 24 38 26 S57 30 74 18 S99 24 111 12 S133 19 145 8 S158 12 170 3" },
  { label: "Orders today", amount: "184", change: "+8.2%", positive: true, note: "vs. yesterday", sparkline: "M0 29 C16 22 21 29 36 19 S59 22 71 14 S93 20 111 8 S132 16 145 10 S158 13 170 4" },
  { label: "Products in stock", amount: "1,286", change: "-2.4%", positive: false, note: "vs. last week", sparkline: "M0 8 C17 13 19 7 37 15 S57 12 72 22 S92 18 108 25 S131 18 143 28 S158 26 170 35" },
];

export const stockAlerts = [
  { name: "Organic avocados", category: "Produce", sku: "00481", emoji: "🥑", thumb: "avocado", left: 4, level: "low" as const },
  { name: "Whole milk, 1 gal", category: "Dairy", sku: "00128", emoji: "🥛", thumb: "milk", left: 6, level: "low" as const },
  { name: "Sourdough loaf", category: "Bakery", sku: "00832", emoji: "🍞", thumb: "bread", left: 2, level: "out" as const },
];

export const recentOrders = [
  { id: "#ORD-1048", customer: "Olivia Rhye", initials: "OR", item: "Fresh produce · 8 items", amount: "$86.40", status: "Completed", color: "mint" },
  { id: "#ORD-1047", customer: "Phoenix Baker", initials: "PB", item: "Pantry essentials · 12 items", amount: "$124.80", status: "Processing", color: "peach" },
  { id: "#ORD-1046", customer: "Lana Steiner", initials: "LS", item: "Dairy & eggs · 5 items", amount: "$42.65", status: "Completed", color: "lavender" },
  { id: "#ORD-1045", customer: "Demi Wilkinson", initials: "DW", item: "Bakery · 6 items", amount: "$31.20", status: "Pending", color: "yellow" },
];

export const salesChart = {
  line: "M0 151 C35 142 44 131 82 137 S133 108 167 119 S215 130 251 91 S301 111 335 78 S390 92 423 63 S467 75 500 46 S552 56 600 22",
  days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};
