import request from './request';

export interface RevenuePlanBreakdown {
  key: string;
  label: string;
  paidOrders: number;
  revenueCny: number;
  revenueUsd: number;
}

export interface DailyRevenuePoint {
  date: string;
  dailyRevenueCny: number;
  cumulativeRevenueCny: number;
  dailyRevenueUsd: number;
  cumulativeRevenueUsd: number;
  paidOrders: number;
  cumulativePaidOrders: number;
}

export interface DashboardOverview {
  user: {
    total: number;
    todayNew: number;
    member: number;
    month: number;
    year: number;
    lifetime: number;
  };
  content: {
    artworkTotal: number;
    promptAssetTotal: number;
    promptAssetPublished: number;
    promptAssetUnpublished: number;
    promptFavoriteTotal: number;
  };
  commerce: {
    todayArtworkOrders: number;
    todayMemberOrders: number;
    todayPaidOrders?: number;
    todayOrderAmount: number;
    todayOrderAmountUsd?: number;
    pendingOrders: number;
    totalPaidOrders: number;
    totalRevenueCny: number;
    totalRevenueUsd: number;
    monthPaidOrders: number;
    monthRevenueCny: number;
    monthRevenueUsd: number;
    avgOrderAmountCny: number;
    planBreakdown: RevenuePlanBreakdown[];
    revenueTrend: DailyRevenuePoint[];
  };
  point: {
    todayGranted: number;
    todayDeducted: number;
    totalBalance: number;
  };
  imageGeneration: {
    todayTasks: number;
    pendingTasks: number;
    runningTasks: number;
    successTasks: number;
    failedTasks: number;
    timeoutPendingTasks: number;
    todayPointCost: number;
    todayApiCostCny: number;
    todayManualCostCny: number;
  };
  traffic: {
    todayPv: number;
    todayUv: number;
    todayDau: number;
    todayLoggedInVisitors: number;
  };
  latestImportBatch?: {
    id?: number;
    status?: string;
    totalCount?: number;
    insertCount?: number;
    updateCount?: number;
    errorCount?: number;
    startedAt?: string;
    finishedAt?: string;
  };
}

export async function getDashboardOverview() {
  return request.get('/dashboard/admin/overview') as Promise<{ data: DashboardOverview }>;
}
