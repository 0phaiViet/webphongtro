import type { Invoice, Room, Role, ReviewStatus } from '../shared/types/models';

export const API_MODE = import.meta.env.VITE_USE_API !== 'false';
const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  birthDate?: string | null;
  gender?: string | null;
  hometown?: string;
}
export interface NotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  targetPage: string;
  createdAt: string;
  readAt: string | null;
}
export type ProfileInput = Pick<User, 'name' | 'phone' | 'birthDate' | 'gender' | 'hometown'>;
export interface ReviewCheck {
  code: string;
  level: 'warning' | 'info';
  message: string;
}
export interface ReviewEvent {
  id: number;
  action: 'submitted' | 'approved' | 'rejected' | 'hidden';
  reason: string;
  submissionVersion: number;
  createdAt: string;
  actor: string;
  actorRole: string;
  snapshot: Record<string, unknown>;
}
export interface RoomReview {
  id: number;
  reviewStatus: ReviewStatus;
  reviewNote: string | null;
  submissionVersion: number;
  reviewedAt: string | null;
  checks: ReviewCheck[];
  history: ReviewEvent[];
}
export interface AdminRoom extends Room {
  ownerId: number;
  owner: string;
  ownerEmail: string;
  reviewStatus: ReviewStatus;
  submissionVersion: number;
  updatedAt: string;
  checks: ReviewCheck[];
}
export interface AdminRoomDetail extends AdminRoom {
  history: ReviewEvent[];
}
export type ReviewStats = Record<ReviewStatus | 'total', number> & {
  totalUsers?: number;
  disabledUsers?: number;
  activeRentals?: number;
  pendingPayments?: number;
  openSupportTickets?: number;
  pendingAppointments?: number;
};
export interface AdminUser extends User {
  accountStatus: 'active' | 'disabled';
  createdAt: string;
  roomCount: number;
  activeRentals: number;
}
export interface AdminUserAction {
  id: number;
  action: string;
  reason: string;
  createdAt: string;
  adminName: string;
  adminEmail: string;
}
export interface AdminUserDetail extends AdminUser {
  actions: AdminUserAction[];
}
export interface Rental {
  id: number;
  roomId: number;
  tenantId: number;
  room: string;
  tenant: string;
  tenantEmail: string;
  owner: string;
  ownerPhone: string;
  address: string;
  district: string;
  mapUrl?: string;
  image: string;
  area: number;
  startDate: string;
  endDate: string;
  rent: number;
  deposit: number;
  electricityRate: number;
  waterRate: number;
  service: number;
  status: 'active' | 'ended';
  contractStatus: 'legacy' | 'pending_landlord' | 'pending_tenant' | 'signed' | 'rejected';
}
export interface RentalContractSignature {
  role: 'landlord' | 'tenant';
  name: string;
  contractHash: string;
  signedAt: string;
}
export interface RentalContract {
  rentalId: number;
  status: 'pending_landlord' | 'pending_tenant' | 'signed' | 'rejected';
  contractHash: string;
  activateOnSign: boolean;
  createdAt: string;
  snapshot: {
    contractNumber: string;
    templateVersion: number;
    createdAt: string;
    room: { code: string; title: string; address: string; district: string };
    landlord: { name: string; email: string; phone: string };
    tenant: { name: string; email: string; phone: string };
    terms: {
      startDate: string;
      endDate: string;
      rent: number;
      deposit: number;
      electricityRate: number;
      waterRate: number;
      service: number;
    };
    clauses: string[];
    additionalTerms: string;
  };
  signatures: RentalContractSignature[];
}
export interface Payment {
  configured: boolean;
  qrImageUrl?: string;
  bankBin?: string;
  bankAccount?: string;
  accountName?: string;
  amount?: number;
  content?: string;
  message?: string;
}
export interface Ticket {
  id: number;
  rentalId: number;
  title: string;
  content: string;
  status: 'open' | 'confirmed' | 'resolved';
  room: string;
}
export interface Appointment {
  id: number;
  roomId: number;
  room: string;
  name: string;
  phone: string;
  date: string;
  time: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
}
export interface ServerInvoice extends Invoice {
  rentalId: number;
  tenantId: number;
  ownerId: number;
  total: number;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (options?.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (options?.method && !['GET', 'HEAD'].includes(options.method)) {
    const csrfResponse = await fetch(`${baseUrl}/auth/csrf`, { credentials: 'include' });
    if (!csrfResponse.ok)
      throw new ApiError(csrfResponse.status, 'Không lấy được mã bảo vệ phiên đăng nhập.');
    const csrf = (await csrfResponse.json()) as { token: string; headerName: string };
    headers.set(csrf.headerName, csrf.token);
  }
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(response.status, error.message || `Yêu cầu thất bại (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
function roomForm(room: Room): FormData {
  const form = new FormData();
  const { imageUploads = [], imageManifest = [] } = room;
  const metadata = {
    title: room.title,
    address: room.address,
    district: room.district,
    mapUrl: room.mapUrl,
    price: room.price,
    area: room.area,
    type: room.type,
    amenities: room.amenities,
    tag: room.tag,
    status: room.status,
    description: room.description,
  };
  form.append('room', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('manifest', new Blob([JSON.stringify(imageManifest)], { type: 'application/json' }));
  imageUploads.forEach((file) => form.append('images', file, file.name));
  return form;
}
export const api = {
  notifications: {
    list: () => request<{ items: NotificationItem[]; unreadCount: number }>('/notifications'),
    read: (id: number) => request<void>(`/notifications/${id}/read`, json('PATCH')),
    readAll: () => request<void>('/notifications/read-all', json('PATCH')),
  },
  auth: {
    me: () => request<User>('/auth/me'),
    profile: () => request<User>('/profile'),
    updateProfile: (data: ProfileInput) => request<User>('/profile', json('PUT', data)),
    login: (email: string, password: string) =>
      request<User>('/auth/login', json('POST', { email, password })),
    register: (data: {
      name: string;
      email: string;
      password: string;
      role: Exclude<Role, 'admin'>;
    }) => request<{ id: number }>('/auth/register', json('POST', data)),
    logout: () => request<void>('/auth/logout', json('POST')),
    requestPasswordReset: (email: string) =>
      request<{ message: string }>('/auth/password/forgot', json('POST', { email })),
    verifyPasswordResetCode: (email: string, code: string) =>
      request<void>('/auth/password/verify', json('POST', { email, code })),
    resetPassword: (email: string, code: string, password: string) =>
      request<void>('/auth/password/reset', json('POST', { email, code, password })),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<void>('/profile/password', json('PUT', { currentPassword, newPassword })),
  },
  rooms: {
    list: () => request<Room[]>('/rooms'),
    get: (id: number) => request<Room>(`/rooms/${id}`),
    mine: () => request<Room[]>('/rooms/mine'),
    create: (room: Omit<Room, 'id'>) =>
      request<Room>(`/rooms?thumbnailIndex=${room.thumbnailIndex || 0}`, {
        method: 'POST',
        body: roomForm(room as Room),
      }),
    update: (id: number, room: Omit<Room, 'id'>) =>
      request<Room>(`/rooms/${id}?thumbnailIndex=${room.thumbnailIndex || 0}`, {
        method: 'PUT',
        body: roomForm(room as Room),
      }),
    review: (id: number) => request<RoomReview>(`/rooms/${id}/review`),
    resubmit: (id: number) => request<RoomReview>(`/rooms/${id}/resubmit`, json('POST')),
  },
  admin: {
    stats: () => request<ReviewStats>('/admin/stats'),
    users: (
      query = '',
      role: Role | 'all' = 'all',
      status: 'active' | 'disabled' | 'all' = 'all',
      page = 1,
    ) =>
      request<{ items: AdminUser[]; total: number; page: number; size: number }>(
        `/admin/users?${new URLSearchParams({ query, role, status, page: String(page), size: '15' })}`,
      ),
    user: (id: number) => request<AdminUserDetail>(`/admin/users/${id}`),
    setUserStatus: (id: number, status: 'active' | 'disabled', reason: string) =>
      request<AdminUser>(`/admin/users/${id}/status`, json('PATCH', { status, reason })),
    rooms: (status: ReviewStatus | 'all', query = '', page = 1) =>
      request<{ items: AdminRoom[]; total: number; page: number; size: number }>(
        `/admin/rooms?${new URLSearchParams({ status, query, page: String(page), size: '15' })}`,
      ),
    room: (id: number) => request<AdminRoomDetail>(`/admin/rooms/${id}`),
    review: (
      id: number,
      action: Exclude<ReviewStatus, 'pending'>,
      reason: string,
      version: number,
    ) =>
      request<AdminRoomDetail>(
        `/admin/rooms/${id}/review`,
        json('POST', { action, reason, version }),
      ),
  },
  favorites: {
    list: () => request<number[]>('/favorites'),
    set: (id: number, save: boolean) =>
      request<void>(`/favorites/${id}`, json(save ? 'PUT' : 'DELETE')),
  },
  rentals: {
    list: () => request<Rental[]>('/rentals'),
    contract: (id: number) => request<RentalContract>(`/rentals/${id}/contract`),
    startContract: (id: number) => request<RentalContract>(`/rentals/${id}/contract`, json('POST')),
    signContract: (id: number, password: string) =>
      request<RentalContract>(
        `/rentals/${id}/contract/sign`,
        json('POST', { password, consent: true }),
      ),
    rejectContract: (id: number, password: string, reason: string) =>
      request<RentalContract>(`/rentals/${id}/contract/reject`, json('POST', { password, reason })),
    lookup: (email: string) =>
      request<Pick<User, 'id' | 'name' | 'email'>[]>(
        `/tenants/lookup?email=${encodeURIComponent(email)}`,
      ),
    create: (data: {
      roomId: number;
      tenantId: number;
      startDate: string;
      endDate: string;
      deposit: number;
      rent: number;
      electricityRate: number;
      waterRate: number;
      service: number;
      additionalTerms: string;
    }) => request<Rental>('/rentals', json('POST', data)),
    end: (id: number) => request<Rental>(`/rentals/${id}/end`, json('POST')),
  },
  invoices: {
    list: () => request<ServerInvoice[]>('/invoices'),
    create: (data: {
      rentalId: number;
      month: string;
      electricityPrevious?: number;
      electricityCurrent: number;
      waterPrevious?: number;
      waterCurrent: number;
    }) => request<ServerInvoice>('/invoices', json('POST', data)),
    paid: (id: string, note: string) =>
      request<ServerInvoice>(`/invoices/${id}/paid`, json('POST', { note })),
    submitPaymentConfirmation: (id: string) =>
      request<ServerInvoice>(`/invoices/${id}/payment-confirmation`, json('POST')),
    rejectPaymentConfirmation: (id: string, note: string) =>
      request<ServerInvoice>(`/invoices/${id}/payment-confirmation/reject`, json('POST', { note })),
    payment: (id: string) => request<Payment>(`/invoices/${id}/payment`),
  },
  bank: {
    get: () =>
      request<{ bankBin: string | null; bankAccount: string | null; bankName: string | null }>(
        '/profile/bank',
      ),
    save: (data: { bankBin: string; bankAccount: string; bankName: string }) =>
      request<void>('/profile/bank', json('PUT', data)),
  },
  appointments: {
    list: () => request<Appointment[]>('/appointments'),
    create: (data: { roomId: number; name: string; phone: string; date: string; time: string }) =>
      request<{ id: number }>('/appointments', json('POST', data)),
    update: (id: number, status: 'confirmed' | 'cancelled' | 'completed') =>
      request<void>(`/appointments/${id}`, json('PATCH', { status })),
  },
  tickets: {
    list: () => request<Ticket[]>('/support-tickets'),
    create: (data: { rentalId: number; title: string; content: string }) =>
      request<{ id: number }>('/support-tickets', json('POST', data)),
    confirm: (id: number) => request<void>(`/support-tickets/${id}/confirm`, json('PATCH')),
    resolve: (id: number) => request<void>(`/support-tickets/${id}/resolve`, json('PATCH')),
  },
  chat: {
    send: (message: string) =>
      request<{ reply: string; roomIds: number[]; provider: string }>(
        '/chat',
        json('POST', { message }),
      ),
    history: () => request<{ id: number; role: 'user' | 'assistant'; content: string }[]>('/chat'),
    clear: () => request<void>('/chat', json('DELETE')),
  },
};
