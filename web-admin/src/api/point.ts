import request from './request';

export interface PointOverviewVO {
  pointBalance: number;
  memberLevel?: string;
  memberExpireTime?: string;
}

export interface PointRecord {
  id: number;
  userId?: number;
  userAccount?: string;
  userName?: string;
  changeType: string;
  changeAmount: number;
  balanceAfter: number;
  relatedType?: string;
  relatedId?: number;
  description?: string;
  createTime?: string;
}

export interface PointAdjustRequest {
  userId: number;
  operation: 'grant' | 'deduct';
  amount: number;
  description: string;
}

export async function getMyPointOverview() {
  return request.get('/point/me') as Promise<{ data: PointOverviewVO }>;
}

export async function listMyPointRecords(params: any) {
  return request.post('/point/record/list/page', params) as Promise<any>;
}

export async function adminAdjustPoints(params: PointAdjustRequest) {
  return request.post('/point/admin/adjust', params) as Promise<{ data: number }>;
}

export async function listAdminPointRecords(params: any) {
  return request.post('/point/admin/record/list/page', params) as Promise<any>;
}
