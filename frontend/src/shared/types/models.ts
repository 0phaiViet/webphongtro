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
  mapUrl?: string;
  ownerName?: string;
  ownerPhone?: string;
  price: number;
  area: number;
  type: string;
  amenities: string[];
  image: string;
  images?: RoomImage[];
  imageUploads?: File[];
  imageManifest?: { existingId?: number; uploadIndex?: number }[];
  thumbnailIndex?: number;
  tag?: string;
  status: RoomStatus;
  ownerManaged: boolean;
  description: string;
  reviewStatus?: ReviewStatus;
  reviewNote?: string | null;
  submissionVersion?: number;
  reviewedAt?: string | null;
}

export interface RoomImage {
  id: number;
  url: string;
  thumbnail: boolean;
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
  status: 'paid' | 'unpaid' | 'pending_review' | 'payment_rejected';
}

export interface ChatMessage {
  id: number;
  role: 'assistant' | 'user';
  content: string;
  roomIds?: number[];
}
