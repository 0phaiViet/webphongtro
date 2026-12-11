export type Role = 'tenant' | 'landlord' | 'admin';
export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'hidden';
export type Page =
  'discover' | 'saved' | 'rental' | 'chat' | 'overview' | 'rooms' | 'tenants' | 'invoices';
export type RoomStatus = 'available' | 'occupied' | 'maintenance';

export interface Room {
  id: number;
  code?: string;
  title: string;
  address: string;
  district: string;
  price: number;
  area: number;
  type: string;
  amenities: string[];
  image: string;
  tag?: string;
  status: RoomStatus;
  ownerManaged: boolean;
  description: string;
  reviewStatus?: ReviewStatus;
  reviewNote?: string | null;
  submissionVersion?: number;
  reviewedAt?: string | null;
}

export interface Invoice {
  id: string;
  room: string;
  tenant: string;
  month: string;
  rent: number;
  electricityPrevious: number;
  electricityCurrent: number;
  electricityRate: number;
  waterPrevious: number;
  waterCurrent: number;
  waterRate: number;
  service: number;
  status: 'paid' | 'unpaid';
}

export interface ChatMessage {
  id: number;
  role: 'assistant' | 'user';
  content: string;
  roomIds?: number[];
}
