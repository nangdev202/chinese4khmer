import type { PromotionCustomerType, PromotionRule, PromotionScope, PromotionType } from "../promotions/index.js";
import type { ADJUSTMENT_REASONS, BATCH_STATUSES, CASH_ACCOUNT_TYPES, CASH_TRANSACTION_TYPES, CurrencyCode, MOVEMENT_TYPES, PAYMENT_STATUSES, Permission, PRICE_TYPES, PURCHASE_STATUSES, RESTOCK_CONDITIONS, SALE_STATUSES, SHIFT_STATUSES, SYNC_STATUSES, ONLINE_FULFILMENTS, ONLINE_ORDER_STATUSES, ONLINE_PAYMENT_PREFERENCES } from "../constants/index.js";
export type ApiResponse<T> = {
    data: T;
};
export type PaginationMeta = {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
};
export type PaginatedResponse<T> = {
    data: T[];
    meta: PaginationMeta;
};
export type ApiErrorDetail = {
    path: (string | number)[];
    message: string;
};
export type ApiError = {
    error: {
        code: string;
        message: string;
        details?: ApiErrorDetail[];
    };
};
export type HealthStatus = {
    status: "ok";
    timestamp: string;
};
export type ReadinessStatus = {
    status: "ready" | "unavailable";
    database: "up" | "down";
    timestamp: string;
};
export type PriceType = (typeof PRICE_TYPES)[number];
export type SaleStatus = (typeof SALE_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];
export type RestockCondition = (typeof RESTOCK_CONDITIONS)[number];
export type CashAccountType = (typeof CASH_ACCOUNT_TYPES)[number];
export type CashTransactionType = (typeof CASH_TRANSACTION_TYPES)[number];
export type BatchStatus = (typeof BATCH_STATUSES)[number];
export type MovementType = (typeof MOVEMENT_TYPES)[number];
export type ShiftStatus = (typeof SHIFT_STATUSES)[number];
export type SyncStatus = (typeof SYNC_STATUSES)[number];
export type OnlineOrderStatus = (typeof ONLINE_ORDER_STATUSES)[number];
export type OnlineFulfilment = (typeof ONLINE_FULFILMENTS)[number];
export type OnlinePaymentPreference = (typeof ONLINE_PAYMENT_PREFERENCES)[number];
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type Ref = {
    id: string;
    name: string;
};
export type AuthUser = {
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    roles: string[];
    permissions: Permission[];
};
export type LoginInput = {
    login: string;
    password: string;
};
export type User = {
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    isActive: boolean;
    lastLoginAt: string | null;
    roles: Ref[];
    createdAt: string;
};
export type UserInput = {
    username: string;
    fullName: string;
    email?: string | null;
    phone?: string | null;
    password?: string;
    roleIds: string[];
    isActive?: boolean;
};
export type Role = {
    id: string;
    name: string;
    description: string | null;
    isSystem: boolean;
    permissions: Permission[];
    userCount: number;
};
export type RoleInput = {
    name: string;
    description?: string | null;
    permissions: Permission[];
};
export type AuditLogEntry = {
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    user: string | null;
    oldValues: unknown;
    newValues: unknown;
    ipAddress: string | null;
    createdAt: string;
};
export type StoreSettings = {
    storeName: string;
    storeCode: string;
    phone: string;
    email: string;
    address: string;
    timezone: string;
    baseCurrency: string;
    receiptFooter: string;
    defaultTaxRate: number;
    khrRounding: number;
    expiryWarningDays: number;
    lowStockAlerts: boolean;
    showUsdOnReceipt: boolean;
    allowCreditSales: boolean;
    requireOpenShift: boolean;
    onlineShopEnabled: boolean;
    onlinePickup: boolean;
    onlineDelivery: boolean;
    onlineMinOrderKhr: number;
    onlineAllowAccount: boolean;
    onlineShowStockQuantity: boolean;
    onlineNotice: string;
    /** KHR per 1 USD, from the latest exchange rate. Read-only here; set via /settings/exchange-rates. */
    usdRate: number;
};
export type StoreSettingsInput = Omit<StoreSettings, "baseCurrency" | "usdRate">;
export type Currency = {
    code: string;
    name: string;
    symbol: string;
    decimalPlaces: number;
};
export type ExchangeRate = {
    id: string;
    from: string;
    to: string;
    rate: number;
    effectiveAt: string;
    source: string | null;
    createdBy: string | null;
};
export type PaymentMethod = {
    id: string;
    code: string;
    name: string;
    accountType: CashAccountType;
    isActive: boolean;
};
export type CashAccount = {
    id: string;
    name: string;
    type: CashAccountType;
    currencyCode: CurrencyCode;
    isActive: boolean;
    balance: number;
};
export type Warehouse = {
    id: string;
    code: string;
    name: string;
    isDefault: boolean;
};
export type Category = {
    id: string;
    name: string;
    description: string | null;
    parentId: string | null;
    parentName: string | null;
    isActive: boolean;
    productCount: number;
    createdAt: string;
    updatedAt: string;
};
export type CategoryInput = {
    name: string;
    description?: string | null;
    parentId?: string | null;
    isActive?: boolean;
};
export type Brand = {
    id: string;
    name: string;
    isActive: boolean;
    productCount: number;
};
export type Unit = {
    id: string;
    name: string;
    symbol: string;
    allowsDecimal: boolean;
    productCount: number;
};
export type Price = {
    amount: number;
    currencyCode: CurrencyCode;
};
export type ProductUnit = {
    id: string;
    unitId: string;
    unitName: string;
    unitSymbol: string;
    allowsDecimal: boolean;
    conversionToBase: number;
    isBaseUnit: boolean;
    canPurchase: boolean;
    canSell: boolean;
    barcodes: string[];
    retailPrice: Price | null;
    wholesalePrice: Price | null;
};
export type Product = {
    id: string;
    sku: string;
    name: string;
    description: string | null;
    category: Ref | null;
    brand: Ref | null;
    baseUnit: {
        id: string;
        name: string;
        symbol: string;
        allowsDecimal: boolean;
    };
    taxRate: number;
    reorderLevel: number;
    trackExpiry: boolean;
    allowNegativeStock: boolean;
    isActive: boolean;
    /** In base units, default warehouse. */
    stockOnHand: number;
    averageCostKhr: number;
    stockStatus: StockStatus;
    units: ProductUnit[];
    createdAt: string;
    updatedAt: string;
};
export type ProductUnitInput = {
    unitId: string;
    conversionToBase: number;
    canPurchase?: boolean;
    canSell?: boolean;
    barcodes?: string[];
    priceCurrency?: CurrencyCode;
    retailPrice?: number | null;
    wholesalePrice?: number | null;
};
export type ProductInput = {
    sku: string;
    name: string;
    description?: string | null;
    categoryId?: string | null;
    brandId?: string | null;
    baseUnitId: string;
    taxRate?: number;
    reorderLevel?: number;
    trackExpiry?: boolean;
    allowNegativeStock?: boolean;
    isActive?: boolean;
    /** Must include the base unit (conversion 1). */
    units: ProductUnitInput[];
    /** Create only. */
    openingStock?: {
        quantity: number;
        unitCostKhr: number;
        batchNo?: string | null;
        expiryDate?: string | null;
    } | null;
};
/** Result of scanning a barcode: the product and the unit that barcode belongs to. */
export type ProductLookup = {
    product: Product;
    productUnitId: string;
};
export type StockBatch = {
    id: string;
    product: {
        id: string;
        name: string;
        sku: string;
        unitSymbol: string;
    };
    batchNo: string | null;
    expiryDate: string | null;
    daysToExpiry: number | null;
    receivedAt: string;
    quantityReceived: number;
    quantityRemaining: number;
    unitCostKhr: number;
    status: BatchStatus;
};
export type InventoryMovement = {
    id: string;
    product: {
        id: string;
        name: string;
        sku: string;
        unitSymbol: string;
    };
    type: MovementType;
    quantity: number;
    balanceAfter: number;
    unitCostKhr: number;
    batchNo: string | null;
    referenceType: string | null;
    referenceId: string | null;
    notes: string | null;
    movementAt: string;
    createdBy: string;
};
export type StockAdjustment = {
    id: string;
    adjustmentNo: string;
    reason: AdjustmentReason;
    adjustmentDate: string;
    notes: string | null;
    createdBy: string;
    itemCount: number;
    valueKhr: number;
    items?: {
        id: string;
        product: {
            id: string;
            name: string;
            sku: string;
            unitSymbol: string;
        };
        batchNo: string | null;
        quantityDelta: number;
        unitCostKhr: number;
        notes: string | null;
    }[];
};
export type StockAdjustmentInput = {
    reason: AdjustmentReason;
    notes?: string | null;
    /** quantity is signed and in base units; batchId targets a specific batch when removing stock. */
    items: {
        productId: string;
        quantity: number;
        batchId?: string | null;
        unitCostKhr?: number;
        expiryDate?: string | null;
        notes?: string | null;
    }[];
};
export type Customer = {
    id: string;
    code: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    priceType: PriceType;
    creditLimitKhr: number;
    openingBalanceKhr: number;
    /** Amount owed: opening balance plus unpaid credit sales. */
    balanceKhr: number;
    notes: string | null;
    isActive: boolean;
    saleCount: number;
    totalSpentKhr: number;
    lastSaleAt: string | null;
    createdAt: string;
};
export type CustomerInput = {
    code?: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    priceType?: PriceType;
    creditLimitKhr?: number;
    openingBalanceKhr?: number;
    notes?: string | null;
    isActive?: boolean;
};
export type Supplier = {
    id: string;
    code: string;
    name: string;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    openingBalanceKhr: number;
    /** Amount the store owes: opening balance plus unpaid received goods. */
    balanceKhr: number;
    isActive: boolean;
    purchaseCount: number;
    createdAt: string;
};
export type SupplierInput = {
    code?: string;
    name: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    openingBalanceKhr?: number;
    isActive?: boolean;
};
export type PaymentInput = {
    paymentMethodId: string;
    amount: number;
    currencyCode: CurrencyCode;
    referenceNo?: string | null;
    notes?: string | null;
};
export type Payment = {
    id: string;
    method: string;
    account: string;
    amount: number;
    currencyCode: CurrencyCode;
    exchangeRate: number;
    amountKhr: number;
    referenceNo: string | null;
    paidAt: string;
    by: string;
};
export type PurchaseItem = {
    id: string;
    product: {
        id: string;
        name: string;
        sku: string;
        trackExpiry: boolean;
    };
    productUnitId: string;
    unitSymbol: string;
    conversionToBase: number;
    quantity: number;
    /** In the purchase unit. */
    quantityReceived: number;
    unitCost: number;
    lineTotal: number;
};
export type GoodsReceipt = {
    id: string;
    receiptNo: string;
    receivedAt: string;
    receivedBy: string;
    notes: string | null;
    items: {
        id: string;
        productName: string;
        quantity: number;
        unitSymbol: string;
        batchNo: string | null;
        expiryDate: string | null;
        unitCostKhr: number;
        returnableBase: number;
    }[];
};
export type PurchaseReturn = {
    id: string;
    returnNo: string;
    returnedAt: string;
    reason: string | null;
    totalAmount: number;
    totalKhr: number;
    createdBy: string;
};
export type PurchaseOrder = {
    id: string;
    purchaseNo: string;
    supplier: Ref;
    warehouse: Ref;
    orderDate: string;
    expectedAt: string | null;
    currencyCode: CurrencyCode;
    exchangeRate: number;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    totalKhr: number;
    /** Value received so far (what is payable), in KHR. */
    receivedKhr: number;
    returnedKhr: number;
    paidKhr: number;
    balanceKhr: number;
    paymentStatus: PaymentStatus;
    status: PurchaseStatus;
    notes: string | null;
    createdBy: string;
    itemCount: number;
    createdAt: string;
    items?: PurchaseItem[];
    receipts?: GoodsReceipt[];
    payments?: Payment[];
    returns?: PurchaseReturn[];
};
export type PurchaseInput = {
    supplierId: string;
    orderDate?: string;
    expectedAt?: string | null;
    currencyCode: CurrencyCode;
    /** KHR per unit of currencyCode; defaults to the current rate. */
    exchangeRate?: number;
    discount?: number;
    tax?: number;
    notes?: string | null;
    items: {
        productUnitId: string;
        quantity: number;
        unitCost: number;
    }[];
};
export type ReceiveInput = {
    notes?: string | null;
    /** Update each product's last cost? Batch costs are always exact. */
    items: {
        purchaseItemId: string;
        quantity: number;
        batchNo?: string | null;
        expiryDate?: string | null;
    }[];
};
export type PurchaseReturnInput = {
    reason?: string | null;
    items: {
        goodsReceiptItemId: string;
        quantityBase: number;
    }[];
};
export type SaleItem = {
    id: string;
    productId: string;
    productUnitId: string;
    name: string;
    unitSymbol: string;
    conversionToBase: number;
    quantity: number;
    /** In the sale unit. */
    quantityReturned: number;
    unitPrice: number;
    discount: number;
    tax: number;
    lineTotal: number;
    costTotalKhr: number;
};
export type SalesReturn = {
    id: string;
    returnNo: string;
    returnedAt: string;
    reason: string | null;
    refundAmountKhr: number;
    createdBy: string;
    items: {
        saleItemId: string;
        name: string;
        quantityBase: number;
        refundAmount: number;
        condition: RestockCondition;
    }[];
};
export type Sale = {
    id: string;
    saleNo: string;
    soldAt: string;
    status: SaleStatus;
    paymentStatus: PaymentStatus;
    saleType: PriceType;
    customer: {
        id: string;
        name: string;
        phone: string | null;
    } | null;
    cashier: string;
    /** All amounts are KHR. */
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    paidKhr: number;
    changeKhr: number;
    refundedKhr: number;
    balanceKhr: number;
    usdRate: number | null;
    itemCount: number;
    notes: string | null;
    voidReason: string | null;
    items?: SaleItem[];
    payments?: Payment[];
    returns?: SalesReturn[];
    /** Promotions that discounted this sale (detail only). */
    promotions?: SalePromotion[];
};
export type SalePromotion = {
    promotionId: string;
    name: string;
    couponCode: string | null;
    amountKhr: number;
};
export type SaleInput = {
    /** UUID generated by the till; makes retries and offline sync safe. */
    clientTransactionId?: string;
    customerId?: string | null;
    saleType?: PriceType;
    items: {
        productUnitId: string;
        quantity: number;
        discount?: number;
    }[];
    /** Order discount in KHR, split across lines by value. */
    discount?: number;
    payments: PaymentInput[];
    notes?: string | null;
    soldAt?: string;
    deviceUuid?: string;
    /** Coupon code the customer gave; unlocks coupon promotions. */
    couponCode?: string | null;
};
export type SalesReturnInput = {
    reason?: string | null;
    items: {
        saleItemId: string;
        quantity: number;
        condition: RestockCondition;
    }[];
    /** How any cash refund is paid out (defaults to cash). */
    paymentMethodId?: string | null;
};
export type SyncResult = {
    clientOperationId: string;
    status: "APPLIED" | "CONFLICT" | "REJECTED";
    saleId: string | null;
    saleNo: string | null;
    message: string | null;
};
export type ExpenseCategory = {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
};
export type Expense = {
    id: string;
    expenseNo: string;
    category: Ref;
    cashAccount: Ref;
    paymentMethod: Ref;
    expenseDate: string;
    description: string;
    amount: number;
    currencyCode: CurrencyCode;
    exchangeRate: number;
    amountKhr: number;
    status: "POSTED" | "VOIDED";
    voidReason: string | null;
    createdBy: string;
    createdAt: string;
};
export type ExpenseInput = {
    expenseCategoryId: string;
    paymentMethodId: string;
    cashAccountId?: string | null;
    expenseDate: string;
    description: string;
    amount: number;
    currencyCode: CurrencyCode;
};
export type CashTransaction = {
    id: string;
    account: Ref;
    type: CashTransactionType;
    direction: "IN" | "OUT";
    amount: number;
    currencyCode: CurrencyCode;
    amountKhr: number;
    description: string | null;
    referenceType: string | null;
    referenceId: string | null;
    transactionAt: string;
    createdBy: string;
};
export type CashTransactionInput = {
    cashAccountId: string;
    direction: "IN" | "OUT";
    type?: "OPENING" | "OTHER_IN" | "OTHER_OUT";
    amount: number;
    description: string;
};
export type FinanceSummary = {
    from: string;
    to: string;
    inKhr: number;
    outKhr: number;
    netKhr: number;
    byType: {
        type: CashTransactionType;
        direction: "IN" | "OUT";
        amountKhr: number;
    }[];
    daily: {
        date: string;
        inKhr: number;
        outKhr: number;
    }[];
    accounts: CashAccount[];
};
export type SalesReport = {
    from: string;
    to: string;
    totals: {
        revenue: number;
        returns: number;
        netRevenue: number;
        cost: number;
        grossProfit: number;
        margin: number;
        saleCount: number;
        averageSale: number;
        discount: number;
        tax: number;
        creditSales: number;
    };
    byDay: {
        date: string;
        revenue: number;
        profit: number;
        saleCount: number;
    }[];
    byCategory: {
        name: string;
        revenue: number;
        profit: number;
        quantity: number;
    }[];
    byProduct: {
        productId: string;
        name: string;
        sku: string;
        quantity: number;
        unitSymbol: string;
        revenue: number;
        profit: number;
    }[];
    byPaymentMethod: {
        method: string;
        currencyCode: string;
        amount: number;
        amountKhr: number;
        count: number;
    }[];
    byCashier: {
        name: string;
        revenue: number;
        saleCount: number;
    }[];
};
export type InventoryReport = {
    totals: {
        productCount: number;
        valueKhr: number;
        retailValueKhr: number;
        lowStock: number;
        outOfStock: number;
        expiringSoon: number;
        expired: number;
        damagedKhr: number;
    };
    byCategory: {
        name: string;
        valueKhr: number;
        productCount: number;
    }[];
    lowStock: Product[];
    expiring: StockBatch[];
};
export type ReceivablesReport = {
    totalKhr: number;
    customers: {
        id: string;
        name: string;
        phone: string | null;
        balanceKhr: number;
        creditLimitKhr: number;
        oldestUnpaidAt: string | null;
    }[];
};
export type DashboardSummary = {
    usdRate: number;
    today: {
        revenue: number;
        profit: number;
        saleCount: number;
        changeVsYesterday: number | null;
    };
    month: {
        revenue: number;
        profit: number;
        expenses: number;
        changeVsLastMonth: number | null;
    };
    receivablesKhr: number;
    payablesKhr: number;
    trend: {
        date: string;
        revenue: number;
        profit: number;
    }[];
    topProducts: {
        name: string;
        quantity: number;
        unitSymbol: string;
        revenue: number;
    }[];
    lowStock: Product[];
    expiringSoon: StockBatch[];
    recentSales: Sale[];
};
export type CashShift = {
    id: string;
    shiftNo: string;
    status: ShiftStatus;
    cashier: Ref;
    device: string | null;
    openedAt: string;
    closedAt: string | null;
    closedBy: string | null;
    openingFloat: {
        khr: number;
        usd: number;
    };
    /** Opening float plus cash-drawer movements. Live while open, frozen at close. */
    expected: {
        khr: number;
        usd: number;
    };
    counted: {
        khr: number;
        usd: number;
    } | null;
    /** Counted minus expected, both currencies valued in KHR (+ over, - short). */
    differenceKhr: number | null;
    openingNotes: string | null;
    closingNotes: string | null;
    saleCount: number;
    salesKhr: number;
};
export type CashShiftDetail = CashShift & {
    /** Every payment received during the shift, by method and currency (all accounts, not just the drawer). */
    payments: {
        method: string;
        currencyCode: CurrencyCode;
        amount: number;
        amountKhr: number;
        count: number;
    }[];
    /** Cash-drawer movements by type and currency. */
    drawer: {
        type: CashTransactionType;
        direction: "IN" | "OUT";
        currencyCode: CurrencyCode;
        amount: number;
    }[];
    returnsKhr: number;
    voidedCount: number;
    creditSalesKhr: number;
};
export type OpenShiftInput = {
    openingFloatKhr: number;
    openingFloatUsd?: number;
    deviceUuid?: string | null;
    notes?: string | null;
};
export type CloseShiftInput = {
    countedKhr: number;
    countedUsd?: number;
    notes?: string | null;
    postDifference?: boolean;
};
export type ShiftCashInput = {
    direction: "IN" | "OUT";
    amount: number;
    currencyCode: CurrencyCode;
    description: string;
};
export type StatementEntry = {
    date: string;
    type: "SALE" | "PAYMENT" | "RETURN" | "REFUND" | "OPENING_PAYMENT" | "RECEIPT" | "PURCHASE_RETURN" | "ADJUSTMENT";
    reference: string;
    description: string;
    /** Increases the balance (customer owes more / store owes supplier more). */
    debit: number;
    credit: number;
    balance: number;
};
export type Statement = {
    party: {
        id: string;
        code: string;
        name: string;
        phone: string | null;
    };
    from: string;
    to: string;
    openingBalance: number;
    entries: StatementEntry[];
    totals: {
        debit: number;
        credit: number;
    };
    closingBalance: number;
};
export type ProfitLossReport = {
    from: string;
    to: string;
    revenue: {
        gross: number;
        returns: number;
        discounts: number;
        net: number;
        tax: number;
    };
    costOfGoods: number;
    grossProfit: number;
    grossMargin: number;
    stockLosses: {
        damaged: number;
        expired: number;
        countDifferences: number;
        total: number;
    };
    expenses: {
        category: string;
        amountKhr: number;
    }[];
    expensesTotal: number;
    netProfit: number;
    netMargin: number;
    byMonth: {
        month: string;
        revenue: number;
        grossProfit: number;
        expenses: number;
        netProfit: number;
    }[];
};
export type PurchasesReport = {
    from: string;
    to: string;
    totals: {
        orderCount: number;
        orderedKhr: number;
        receivedKhr: number;
        returnedKhr: number;
        paidKhr: number;
        payablesKhr: number;
    };
    bySupplier: {
        supplierId: string;
        name: string;
        orderCount: number;
        receivedKhr: number;
        paidKhr: number;
        balanceKhr: number;
    }[];
    byProduct: {
        productId: string;
        name: string;
        sku: string;
        unitSymbol: string;
        quantity: number;
        costKhr: number;
        averageCostKhr: number;
    }[];
    byDay: {
        date: string;
        receivedKhr: number;
        paidKhr: number;
    }[];
};
export type DailyReport = {
    date: string;
    sales: {
        count: number;
        grossKhr: number;
        discountKhr: number;
        taxKhr: number;
        netKhr: number;
        returnsKhr: number;
        voidedCount: number;
        voidedKhr: number;
        creditKhr: number;
        costKhr: number;
        profitKhr: number;
    };
    payments: {
        method: string;
        currencyCode: CurrencyCode;
        amount: number;
        amountKhr: number;
        count: number;
    }[];
    byCashier: {
        name: string;
        saleCount: number;
        netKhr: number;
    }[];
    byHour: {
        hour: number;
        saleCount: number;
        netKhr: number;
    }[];
    cash: {
        account: string;
        currencyCode: CurrencyCode;
        inAmount: number;
        outAmount: number;
    }[];
    expensesKhr: number;
    purchasesReceivedKhr: number;
    shifts: CashShift[];
};
export type UserSessionInfo = {
    id: string;
    current: boolean;
    createdAt: string;
    lastUsedAt: string | null;
    expiresAt: string;
    ipAddress: string | null;
    userAgent: string | null;
};
export type Device = {
    id: string;
    uuid: string;
    name: string;
    type: "POS" | "ADMIN" | "SERVER";
    isActive: boolean;
    lastSeenAt: string | null;
    saleCount: number;
    pendingIssues: number;
};
export type SyncOperationEntry = {
    id: string;
    device: string;
    clientOperationId: string;
    status: SyncStatus;
    saleId: string | null;
    saleNo: string | null;
    message: string | null;
    receivedAt: string;
    processedAt: string | null;
};
export type PriceHistoryEntry = {
    id: string;
    unitSymbol: string;
    priceType: PriceType;
    amount: number;
    currencyCode: CurrencyCode;
    effectiveFrom: string;
    effectiveTo: string | null;
};
export type ProductImportRow = {
    sku: string;
    name: string;
    category?: string | null;
    brand?: string | null;
    unit: string;
    barcode?: string | null;
    retailPrice?: number | null;
    wholesalePrice?: number | null;
    priceCurrency?: CurrencyCode;
    taxRate?: number;
    reorderLevel?: number;
    trackExpiry?: boolean;
    openingQuantity?: number | null;
    unitCostKhr?: number | null;
    expiryDate?: string | null;
};
export type ProductImportResult = {
    dryRun: boolean;
    created: number;
    updated: number;
    skipped: number;
    rows: {
        row: number;
        sku: string;
        status: "CREATED" | "UPDATED" | "SKIPPED" | "ERROR";
        message: string | null;
    }[];
};
export type BulkPriceInput = {
    productIds?: string[];
    categoryId?: string | null;
    priceType: PriceType;
    /** +5 raises prices by 5%; -10 lowers them by 10%. */
    percent: number;
    /** Round new KHR prices to this many riel. */
    roundTo?: number;
};
export type UserProfile = {
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    roles: string[];
    lastLoginAt: string | null;
    createdAt: string;
};
export type ProfileInput = {
    fullName: string;
    email?: string | null;
    phone?: string | null;
};
/** A staff member's own day, for the staff home page. */
export type MyDaySummary = {
    today: {
        saleCount: number;
        netKhr: number;
        cashKhr: number;
        creditKhr: number;
    };
    month: {
        saleCount: number;
        netKhr: number;
    };
    openShift: CashShift | null;
    recentSales: Sale[];
    /** Online orders waiting for the store; null when the user can't handle them. */
    openOnlineOrders: number | null;
};
export type OnlineStaffEntry = {
    sessionId: string;
    user: Ref & {
        username: string;
        roles: string[];
    };
    lastUsedAt: string | null;
    signedInAt: string;
    ipAddress: string | null;
    userAgent: string | null;
    openShift: string | null;
    current: boolean;
};
export type AdminOverview = {
    /** Staff seen in the last 15 minutes. */
    staffOnline: OnlineStaffEntry[];
    /** Every open staff session, including idle ones. */
    openSessions: number;
    users: {
        total: number;
        active: number;
    };
    customers: {
        total: number;
        onlineAccounts: number;
        shoppersOnline: number;
    };
    onlineOrders: {
        open: number;
        today: number;
        todayKhr: number;
    };
    shop: {
        enabled: boolean;
    };
    tills: {
        total: number;
        active: number;
        syncIssues: number;
    };
    openShifts: number;
    database: "up" | "down";
    serverTime: string;
};
export type ShopInfo = {
    storeName: string;
    phone: string;
    email: string;
    address: string;
    enabled: boolean;
    pickup: boolean;
    delivery: boolean;
    minOrderKhr: number;
    allowAccount: boolean;
    showStockQuantity: boolean;
    notice: string;
    usdRate: number;
    /** Store-wide offers to show as a banner (order discounts, everything-on-sale), no coupon needed. */
    promotions: {
        name: string;
        label: string;
    }[];
};
export type ShopCustomer = {
    id: string;
    code: string;
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    priceType: PriceType;
    balanceKhr: number;
    creditLimitKhr: number;
    /** How much more can go on account right now (credit limit - balance), or 0. */
    availableCreditKhr: number;
};
export type ShopRegisterInput = {
    name: string;
    phone: string;
    password: string;
    email?: string | null;
    address?: string | null;
};
export type ShopLoginInput = {
    phone: string;
    password: string;
};
export type ShopProfileInput = {
    name: string;
    email?: string | null;
    address?: string | null;
};
export type ShopProductUnit = {
    productUnitId: string;
    unitName: string;
    unitSymbol: string;
    conversionToBase: number;
    allowsDecimal: boolean;
    isBaseUnit: boolean;
    /** Price for this shopper (wholesale customers see wholesale prices), in KHR. */
    priceKhr: number;
    barcode: string | null;
    /** Promotional price of one unit, when a promotion applies without a coupon. */
    salePriceKhr: number | null;
};
export type ShopProduct = {
    id: string;
    name: string;
    description: string | null;
    category: Ref | null;
    brand: string | null;
    baseUnitSymbol: string;
    units: ShopProductUnit[];
    stockStatus: StockStatus;
    /** Base-unit quantity that can still be ordered (stock minus open online orders); null when hidden. */
    available: number | null;
    /** Live promotions on this product ("20% off", "Buy 2 get 1 free"). */
    promotions: string[];
};
export type ShopCategory = Ref & {
    productCount: number;
    parentId: string | null;
};
export type ShopCartItem = {
    productUnitId: string;
    quantity: number;
};
export type ShopQuote = {
    lines: {
        productUnitId: string;
        productId: string;
        name: string;
        unitSymbol: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
        available: number | null;
        problem: string | null;
    }[];
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    minOrderKhr: number;
    /** Order-blocking problems (sold out items, below the minimum). */
    problems: string[];
    promotions: SalePromotion[];
    /** Set when a coupon code was entered: whether it gave a discount. */
    coupon: {
        code: string;
        applied: boolean;
        message: string | null;
    } | null;
};
export type ShopOrderInput = {
    clientOrderId?: string;
    items: ShopCartItem[];
    fulfilment: OnlineFulfilment;
    paymentPreference: OnlinePaymentPreference;
    contactName: string;
    contactPhone: string;
    deliveryAddress?: string | null;
    preferredTime?: string | null;
    notes?: string | null;
    couponCode?: string | null;
};
export type OnlineOrderItem = {
    id: string;
    productId: string;
    productUnitId: string;
    name: string;
    unitSymbol: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    lineTotal: number;
};
export type OnlineOrder = {
    id: string;
    orderNo: string;
    status: OnlineOrderStatus;
    fulfilment: OnlineFulfilment;
    paymentPreference: OnlinePaymentPreference;
    customer: Ref & {
        code: string;
        phone: string | null;
    };
    contactName: string;
    contactPhone: string;
    deliveryAddress: string | null;
    preferredTime: string | null;
    notes: string | null;
    subtotal: number;
    discount: number;
    tax: number;
    totalKhr: number;
    itemCount: number;
    items?: OnlineOrderItem[];
    couponCode: string | null;
    promotions: SalePromotion[];
    sale: {
        id: string;
        saleNo: string;
        paymentStatus: PaymentStatus;
        balanceKhr: number;
    } | null;
    handledBy: string | null;
    cancelReason: string | null;
    cancelledByCustomer: boolean;
    placedAt: string;
    confirmedAt: string | null;
    readyAt: string | null;
    dispatchedAt: string | null;
    completedAt: string | null;
    cancelledAt: string | null;
};
export type OnlineOrderCounts = Record<OnlineOrderStatus, number>;
/** Online access for a customer, as staff see it. */
export type CustomerOnlineAccess = {
    enabled: boolean;
    isActive: boolean;
    loginPhone: string | null;
    lastLoginAt: string | null;
    createdAt: string | null;
    orderCount: number;
};
export type PromotionStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE" | "LIMIT_REACHED";
export type Promotion = {
    id: string;
    code: string;
    name: string;
    description: string | null;
    type: PromotionType;
    scope: PromotionScope;
    value: number;
    buyQuantity: number | null;
    getQuantity: number | null;
    minQuantity: number | null;
    minSubtotalKhr: number | null;
    maxDiscountKhr: number | null;
    couponCode: string | null;
    /** Store-local dates (inclusive), or null for open-ended. */
    startDate: string | null;
    endDate: string | null;
    daysOfWeek: number[];
    startTime: string | null;
    endTime: string | null;
    appliesInStore: boolean;
    appliesOnline: boolean;
    customerType: PromotionCustomerType;
    usageLimit: number | null;
    perCustomerLimit: number | null;
    stackable: boolean;
    priority: number;
    isActive: boolean;
    status: PromotionStatus;
    label: string;
    targets: {
        products: Ref[];
        categories: Ref[];
        brands: Ref[];
    };
    usage: {
        count: number;
        discountKhr: number;
        salesKhr: number;
    };
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
};
export type PromotionInput = {
    name: string;
    description?: string | null;
    type: PromotionType;
    scope: PromotionScope;
    value: number;
    buyQuantity?: number | null;
    getQuantity?: number | null;
    minQuantity?: number | null;
    minSubtotalKhr?: number | null;
    maxDiscountKhr?: number | null;
    couponCode?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    daysOfWeek?: number[];
    startTime?: string | null;
    endTime?: string | null;
    appliesInStore?: boolean;
    appliesOnline?: boolean;
    customerType?: PromotionCustomerType;
    usageLimit?: number | null;
    perCustomerLimit?: number | null;
    stackable?: boolean;
    priority?: number;
    isActive?: boolean;
    productIds?: string[];
    categoryIds?: string[];
    brandIds?: string[];
};
/** Live promotions for the till, which prices the cart with the shared engine. */
export type ActivePromotions = {
    timeZone: string;
    rules: PromotionRule[];
};
export type PromotionReportRow = {
    id: string;
    code: string;
    name: string;
    label: string;
    status: PromotionStatus;
    count: number;
    discountKhr: number;
    salesKhr: number;
};
//# sourceMappingURL=index.d.ts.map