import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';
import type { Room } from '@/services/rooms';

export interface Rental {
  id: number;
  roomId: number;
  room: string;
  roomCode?: string;
  address: string;
  district: string;
  startDate: string;
  endDate: string;
  rent: number;
  deposit: number;
  service: number;
  electricityRate?: number;
  waterRate?: number;
  tenantId?: number;
  tenantEmail?: string;
  contractStatus?: 'legacy' | 'pending_landlord' | 'pending_tenant' | 'signed' | 'rejected';
  status: string;
  owner?: string;
  ownerPhone?: string;
  tenant?: string;
  tenantPhone?: string;
}

export interface Invoice {
  id: string;
  room: string;
  roomCode?: string;
  month: string;
  rent: number;
  service: number;
  electricityPrevious: number;
  electricityCurrent: number;
  electricityRate: number;
  waterPrevious: number;
  waterCurrent: number;
  waterRate: number;
  total: number;
  status: 'paid' | 'pending_review' | 'payment_rejected' | 'unpaid';
}

export interface Appointment {
  id: number;
  room: string;
  name: string;
  phone: string;
  date: string;
  time: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
}

export interface AppointmentInput {
  roomId: number;
  name: string;
  phone: string;
  date: string;
  time: string;
}

export interface SupportTicket {
  id: number;
  rentalId: number;
  room: string;
  title: string;
  content: string;
  status: 'open' | 'confirmed' | 'resolved';
  createdAt: string;
}

export interface SupportTicketInput {
  rentalId: number;
  title: string;
  content: string;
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
    terms: { startDate: string; endDate: string; rent: number; deposit: number; electricityRate: number; waterRate: number; service: number };
    clauses: string[];
    additionalTerms: string;
  };
  signatures: { role: 'landlord' | 'tenant'; name: string; contractHash: string; signedAt: string }[];
}

export interface RentalInput {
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
}

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export interface AppNotification {
  id: number;
  category: string;
  title: string;
  message: string;
  targetPage: string;
  createdAt: string;
  readAt: string | null;
}

export interface PaymentInfo {
  configured: boolean;
  qrImageUrl?: string;
  bankAccount?: string;
  accountName?: string;
  amount?: number;
  content?: string;
  message?: string;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: 'tenant' | 'landlord' | 'admin';
  phone: string | null;
  birthDate: string | null;
  gender: string | null;
  hometown: string | null;
}

export type ProfileInput = Pick<UserProfile, 'name' | 'phone' | 'birthDate' | 'gender' | 'hometown'>;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await authenticatedFetch(API_BASE_URL + path, init);
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new ApiRequestError(body.message || 'Máy chủ trả về lỗi ' + response.status + '.', response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const getRentals = () => request<Rental[]>('/rentals');
export const getInvoices = () => request<Invoice[]>('/invoices');
export const getAppointments = () => request<Appointment[]>('/appointments');
export const getSupportTickets = () => request<SupportTicket[]>('/support-tickets');
export const getManagedRooms = () => request<Room[]>('/rooms/mine');
export const getDashboardSummary = () =>
  request<{ roomCount: number; month: string; paid: number; unpaid: number }>('/dashboard');
export const getNotifications = () =>
  request<{ items: AppNotification[]; unreadCount: number }>('/notifications');
export const getPaymentInfo = (invoiceId: string) =>
  request<PaymentInfo>('/invoices/' + encodeURIComponent(invoiceId) + '/payment');
export const getProfile = () => request<UserProfile>('/profile');
export const lookupTenants = (email: string) =>
  request<{ id: number; name: string; email: string }[]>(`/tenants/lookup?email=${encodeURIComponent(email.trim())}`);

export function createRental(input: RentalInput) {
  return request<Rental>('/rentals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export const getRentalContract = (rentalId: number) => request<RentalContract>(`/rentals/${rentalId}/contract`);

export function signRentalContract(rentalId: number, password: string) {
  return request<RentalContract>(`/rentals/${rentalId}/contract/sign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, consent: true }),
  });
}

export function rejectRentalContract(rentalId: number, password: string, reason: string) {
  return request<RentalContract>(`/rentals/${rentalId}/contract/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, reason }),
  });
}

export function createSupportTicket(input: SupportTicketInput) {
  return request<{ id: number; status: 'open' }>('/support-tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function updateProfile(input: ProfileInput) {
  return request<UserProfile>('/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function changePassword(currentPassword: string, newPassword: string) {
  return request<void>('/profile/password', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export function markNotificationRead(id: number) {
  return request<void>('/notifications/' + id + '/read', { method: 'PATCH' });
}

export function createAppointment(input: AppointmentInput) {
  return request<{ id: number; status: 'pending' }>('/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function updateAppointment(id: number, status: 'confirmed' | 'completed' | 'cancelled') {
  return request<void>('/appointments/' + id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export function confirmSupportTicket(id: number) {
  return request<void>('/support-tickets/' + id + '/confirm', { method: 'PATCH' });
}

export function resolveSupportTicket(id: number) {
  return request<void>('/support-tickets/' + id + '/resolve', { method: 'PATCH' });
}

export function submitPaymentConfirmation(id: string) {
  return request<Invoice>('/invoices/' + encodeURIComponent(id) + '/payment-confirmation', {
    method: 'POST',
  });
}
