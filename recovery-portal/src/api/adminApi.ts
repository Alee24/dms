export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  countryCode: string;
  role: 'USER' | 'ADMIN';
  licenseStatus:
    | 'UNPAID'
    | 'TRIAL_REQUESTED'
    | 'TRIAL_ACTIVE'
    | 'PENDING_PAYMENT'
    | 'PAID_LIFETIME'
    | 'SUSPENDED';
  hasActiveLicense: boolean;
  trialRequestedAt: string | null;
  trialRequestNote: string | null;
  trialStartsAt: string | null;
  trialExpiresAt: string | null;
  trialDaysRemaining: number;
  paidAt: string | null;
  disabled: boolean;
  createdAt: string;
  devicesCount?: number;
  alertsCount?: number;
  locationsCount?: number;
  latestPayment?: AdminPayment | null;
}

export interface AdminPayment {
  id: string;
  userId: string;
  amount: number;
  currency: string;
  method: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REJECTED';
  payerPhone: string | null;
  transactionRef: string | null;
  notes: string | null;
  approvedAt: string | null;
  createdAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber: string | null;
    countryCode: string;
    licenseStatus: string;
  };
}

export interface AdminAlert {
  id: string;
  clientIncidentId: string;
  status: string;
  triggerSource: string;
  activatedAt: string;
  recoveredAt: string | null;
  recoveryMethod: string | null;
  device: {
    id: string;
    appDeviceId: string;
    nickname: string | null;
    manufacturer: string | null;
    model: string | null;
  };
  owner: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber: string | null;
    countryCode: string;
  } | null;
  latestLocation: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    batteryPercent: number | null;
    recordedAt: string;
  } | null;
}

export interface BillingSettings {
  id: string;
  feeKes: number;
  feeUsd: number;
  defaultTrialDays: number;
  mpesaEnv?: 'production' | 'sandbox';
  mpesaShortcode?: string;
  mpesaPartyB?: string;
  mpesaTransactionType?: 'CustomerPayBillOnline' | 'CustomerBuyGoodsOnline' | string;
  mpesaCallbackUrl?: string;
  mpesaPaybill: string;
  mpesaAccountName: string;
  mpesaInstructions: string;
  bankTransferInstructions: string;
  usdPaymentLink: string;
  hasConsumerKey?: boolean;
  hasConsumerSecret?: boolean;
  hasPasskey?: boolean;
  mpesaConsumerKey?: string;
  mpesaConsumerSecret?: string;
  mpesaPasskey?: string;
  mpesaStkConfigured?: boolean;
  updatedAt?: string;
}

export interface UpdateBillingSettingsPayload {
  feeKes?: number;
  feeUsd?: number;
  defaultTrialDays?: number;
  mpesaPaybill?: string;
  mpesaAccountName?: string;
  mpesaInstructions?: string;
  bankTransferInstructions?: string;
  usdPaymentLink?: string;
  mpesaEnv?: 'production' | 'sandbox';
  mpesaShortcode?: string;
  mpesaPartyB?: string;
  mpesaTransactionType?: string;
  mpesaCallbackUrl?: string;
  mpesaConsumerKey?: string;
  mpesaConsumerSecret?: string;
  mpesaPasskey?: string;
}

export interface AdminOverview {
  metrics: {
    totalUsers: number;
    paidUsers: number;
    activeTrials: number;
    trialRequests: number;
    pendingPayments: number;
    totalDevices: number;
    totalAlerts: number;
    activeAlerts: number;
    revenueKes: number;
    revenueUsd: number;
  };
  billingSettings: BillingSettings;
}

export interface AdminCoupon {
  id: string;
  code: string;
  benefitType: 'LIFETIME' | 'TRIAL_DAYS';
  durationDays: number | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
  note: string | null;
  createdAt: string;
  redemptions?: Array<{
    id: string;
    redeemedAt: string;
    user: {
      id: string;
      fullName: string;
      email: string;
      phoneNumber: string | null;
    };
  }>;
}

export interface RecoveryPhotoItem {
  id: string;
  clientPhotoId: string;
  incidentId: string | null;
  triggerReason: string;
  mimeType: string;
  imageDataUrl: string;
  byteSize: number;
  batteryPercent: number | null;
  recordedAt: string;
  uploadedAt: string;
}

export interface RecoveryRecordingItem {
  id: string;
  clientRecordingId: string;
  incidentId: string | null;
  triggerReason: string;
  mimeType: string;
  audioDataUrl: string;
  durationSeconds: number;
  byteSize: number;
  batteryPercent: number | null;
  recordedAt: string;
  uploadedAt: string;
}

export interface EvidenceDeviceOwner {
  fullName: string;
  phoneNumber: string | null;
  email: string;
}

export interface EvidencePhotoEntry extends RecoveryPhotoItem {
  deviceId: string;
  appDeviceId: string;
  deviceLabel: string;
  owner: EvidenceDeviceOwner | null;
  incident: { id: string; clientIncidentId: string; status: string; triggerSource: string } | null;
}

export interface EvidenceRecordingEntry extends RecoveryRecordingItem {
  deviceId: string;
  appDeviceId: string;
  deviceLabel: string;
  owner: EvidenceDeviceOwner | null;
  incident: { id: string; clientIncidentId: string; status: string; triggerSource: string } | null;
}

export interface EvidenceLocationEntry {
  id: string;
  deviceId: string;
  appDeviceId: string;
  deviceLabel: string;
  owner: EvidenceDeviceOwner | null;
  incident: {
    id: string;
    clientIncidentId: string;
    status: string;
    triggerSource: string;
    activatedAt: string;
  } | null;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  provider: string;
  batteryPercent: number | null;
  connectivityStatus: string | null;
  recordedAt: string;
  uploadedAt: string;
}

export interface EvidenceHubResponse {
  summary: {
    totalPhotos: number;
    totalRecordings: number;
    totalLocations: number;
    triggeredDevicesCount: number;
  };
  devices: Array<{
    id: string;
    appDeviceId: string;
    nickname: string | null;
    manufacturer: string | null;
    model: string | null;
  }>;
  photos: EvidencePhotoEntry[];
  recordings: EvidenceRecordingEntry[];
  locations: EvidenceLocationEntry[];
}

export interface MpesaTestStkResponse {
  ok: boolean;
  environment: string;
  stage?: string;
  phoneNumber?: string;
  amount?: number;
  shortcode?: string;
  partyB?: string;
  transactionType?: string;
  checkoutRequestId?: string;
  merchantRequestId?: string;
  customerMessage?: string;
  errorCode?: string;
  message: string;
}

export interface MpesaTestStatusResponse {
  ok: boolean;
  status: 'COMPLETED' | 'PENDING' | 'FAILED' | 'ERROR';
  resultCode?: string;
  message: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    const msg =
      (data as { message?: string | string[] })?.message ??
      `Request failed (${res.status})`;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg);
  }
  return data as T;
}

export const adminApi = {
  login: (identifier: string, password: string) =>
    request<{ accessToken: string; expiresAt: string; user: AdminUser }>(
      '/api/v1/auth/login',
      { method: 'POST', body: JSON.stringify({ identifier, password }) },
    ),

  logout: (token: string) =>
    request('/api/v1/auth/logout', { method: 'POST' }, token),

  getOverview: (token: string) =>
    request<AdminOverview>('/api/v1/admin/overview', {}, token),

  listUsers: (token: string, search = '', status = 'ALL') => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (status && status !== 'ALL') qs.set('status', status);
    return request<{ users: AdminUser[] }>(
      `/api/v1/admin/users?${qs.toString()}`,
      {},
      token,
    );
  },

  createUser: (
    token: string,
    payload: {
      fullName: string;
      email: string;
      phoneNumber: string;
      countryCode: string;
      password: string;
      role?: 'USER' | 'ADMIN';
      initialLicense: 'UNPAID' | 'TRIAL_ACTIVE' | 'PAID_LIFETIME';
      trialDays?: number;
    },
  ) =>
    request<{ user: AdminUser }>(
      '/api/v1/admin/users',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  grantTrial: (token: string, userId: string, days: number, revoke = false) =>
    request<{ message: string; user: AdminUser }>(
      `/api/v1/admin/users/${userId}/trial`,
      { method: 'PATCH', body: JSON.stringify({ days, revoke }) },
      token,
    ),

  updateLicense: (
    token: string,
    userId: string,
    licenseStatus: AdminUser['licenseStatus'],
    disabled?: boolean,
  ) =>
    request<{ user: AdminUser }>(
      `/api/v1/admin/users/${userId}/license`,
      { method: 'PATCH', body: JSON.stringify({ licenseStatus, disabled }) },
      token,
    ),

  listPayments: (token: string, status = 'ALL') => {
    const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ payments: AdminPayment[] }>(
      `/api/v1/admin/payments${qs}`,
      {},
      token,
    );
  },

  approvePayment: (token: string, paymentId: string) =>
    request<{ message: string }>(
      `/api/v1/admin/payments/${paymentId}/approve`,
      { method: 'POST' },
      token,
    ),

  rejectPayment: (token: string, paymentId: string, reason: string) =>
    request<{ message: string }>(
      `/api/v1/admin/payments/${paymentId}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token,
    ),

  listAlerts: (token: string) =>
    request<{ alerts: AdminAlert[] }>('/api/v1/admin/alerts', {}, token),

  getBillingSettings: (token: string) =>
    request<BillingSettings>('/api/v1/admin/settings/billing', {}, token),

  updateBillingSettings: (token: string, payload: UpdateBillingSettingsPayload) =>
    request<BillingSettings>(
      '/api/v1/admin/settings/billing',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),

  testMpesaConnection: (token: string) =>
    request<{
      ok: boolean;
      environment: string;
      shortcode?: string;
      passkeyConfigured?: boolean;
      message: string;
    }>('/api/v1/admin/settings/mpesa/test', { method: 'POST' }, token),

  testMpesaStkPush: (token: string, payload: { phoneNumber: string; amount?: number }) =>
    request<MpesaTestStkResponse>(
      '/api/v1/admin/settings/mpesa/test-stk',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  queryTestMpesaStkStatus: (token: string, checkoutRequestId: string) =>
    request<MpesaTestStatusResponse>(
      `/api/v1/admin/settings/mpesa/test-status/${encodeURIComponent(checkoutRequestId)}`,
      {},
      token,
    ),

  grantLifetimeBulk: (
    token: string,
    payload: { userIds?: string[]; identifiers?: string[]; note?: string },
  ) =>
    request<{ message: string; grantedCount: number; notFound: string[] }>(
      '/api/v1/admin/users/grant-lifetime-bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  listCoupons: (token: string) =>
    request<{ coupons: AdminCoupon[] }>('/api/v1/admin/coupons', {}, token),

  createCoupon: (
    token: string,
    payload: {
      code?: string;
      benefitType?: 'LIFETIME' | 'TRIAL_DAYS';
      durationDays?: number;
      maxUses?: number;
      expiresAt?: string;
      note?: string;
    },
  ) =>
    request<{ message: string; coupon: AdminCoupon }>(
      '/api/v1/admin/coupons',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  toggleCoupon: (token: string, couponId: string) =>
    request<{ message: string; coupon: AdminCoupon }>(
      `/api/v1/admin/coupons/${couponId}/toggle`,
      { method: 'PATCH' },
      token,
    ),

  deleteCoupon: (token: string, couponId: string) =>
    request<{ message: string }>(
      `/api/v1/admin/coupons/${couponId}`,
      { method: 'DELETE' },
      token,
    ),

  listDevicePhotos: (token: string, deviceId: string) =>
    request<{ deviceId: string; appDeviceId: string; photos: RecoveryPhotoItem[] }>(
      `/api/v1/admin/devices/${encodeURIComponent(deviceId)}/photos`,
      {},
      token,
    ),

  listDeviceRecordings: (token: string, deviceId: string) =>
    request<{ deviceId: string; appDeviceId: string; recordings: RecoveryRecordingItem[] }>(
      `/api/v1/admin/devices/${encodeURIComponent(deviceId)}/recordings`,
      {},
      token,
    ),

  listAllEvidence: (token: string, deviceId?: string, search?: string) => {
    const qs = new URLSearchParams();
    if (deviceId && deviceId !== 'ALL') qs.set('deviceId', deviceId);
    if (search && search.trim()) qs.set('search', search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<EvidenceHubResponse>(`/api/v1/admin/evidence${suffix}`, {}, token);
  },
};
