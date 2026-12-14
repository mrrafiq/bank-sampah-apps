export type NavSection =
  | 'dashboard'
  | 'members'
  | 'waste-categories'
  | 'waste-catalogs'
  | 'deposits'
  | 'withdrawals'
  | 'collectors'
  | 'sales'
  | 'mobile-api';

export interface AuthUser {
  id: number;
  name: string;
  email?: string;
  role: 'admin' | 'member';
}

export interface AuthStatus {
  needsSetup: boolean;
  envPasswordActive: boolean;
  adminEmailHint?: string;
}

export interface Member {
  id: number;
  member_code: string;
  name: string;
  phone: string | null;
  address: string | null;
  balance: number;
  mobile_enabled: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BalanceMutation {
  id: number;
  type: 'credit' | 'debit';
  reference_code: string;
  description: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  created_at: string;
}

export interface WasteCategory {
  id: number;
  name: string;
  description: string | null;
  waste_catalogs_count: number;
  deleted_at: string | null;
  created_at: string;
}

export interface WasteCatalog {
  id: number;
  waste_category_id: number;
  category_name: string;
  name: string;
  unit: 'kg' | 'pcs' | 'liter';
  price_per_unit: number;
  sell_price_per_unit: number;
  stock: number;
  created_at: string;
  updated_at: string;
}

export interface StockMutation {
  id: number;
  type: 'in' | 'out' | 'adjustment';
  reference_code: string;
  description: string;
  quantity: number;
  stock_before: number;
  stock_after: number;
  created_at: string;
}

export interface Deposit {
  id: number;
  transaction_code: string;
  member_id: number;
  member_name: string;
  member_code: string;
  deposit_date: string;
  total_amount: number;
  notes: string | null;
  items_count: number;
  deleted_at: string | null;
  created_at: string;
}

export interface DepositDetail extends Deposit {
  items: Array<{
    id: number;
    waste_catalog_id: number;
    catalog_name: string;
    unit: string;
    weight: number;
    price_per_unit: number;
    subtotal: number;
  }>;
}

export interface Withdrawal {
  id: number;
  withdrawal_code: string;
  member_id: number;
  member_name: string;
  member_code: string;
  withdrawal_date: string;
  amount: number;
  payment_method: 'cash' | 'transfer';
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface Collector {
  id: number;
  name: string;
  phone: string | null;
  specialty: string | null;
  address: string | null;
  sales_count: number;
  total_sales_amount: number;
  deleted_at: string | null;
  created_at: string;
}

export interface Sale {
  id: number;
  sale_code: string;
  collector_id: number;
  collector_name: string;
  sale_date: string;
  total_amount: number;
  total_profit: number;
  notes: string | null;
  items_count: number;
  deleted_at: string | null;
  created_at: string;
}

export interface SaleDetail extends Sale {
  collector_phone: string | null;
  items: Array<{
    id: number;
    waste_catalog_id: number;
    catalog_name: string;
    unit: string;
    weight: number;
    buy_price_per_unit: number;
    sell_price_per_unit: number;
    subtotal: number;
    profit: number;
  }>;
}

export interface DashboardData {
  kpis: {
    totalMembers: number;
    totalMemberBalance: number;
    totalCatalogItems: number;
    totalWarehouseStock: number;
    inventorySellValue: number;
    totalDepositsAmount: number;
    totalDepositsCount: number;
    totalWithdrawalsAmount: number;
    totalWithdrawalsCount: number;
    totalSalesRevenue: number;
    totalSalesProfit: number;
    totalSalesCount: number;
  };
  stockByCategory: Array<{ category: string; total_stock: number; item_count: number }>;
  dailyFlow: Array<{ date: string; deposits: number; sales: number; withdrawals: number }>;
  recentDeposits: Array<{
    id: number;
    transaction_code: string;
    deposit_date: string;
    total_amount: number;
    member_name: string;
  }>;
  recentSales: Array<{
    id: number;
    sale_code: string;
    sale_date: string;
    total_amount: number;
    total_profit: number;
    collector_name: string;
  }>;
}
