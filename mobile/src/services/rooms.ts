import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';

export interface RoomImage {
  id: number;
  url: string;
  thumbnail: boolean;
}

export interface RoomPhotoDraft {
  uri: string;
  existingId?: number;
  fileName?: string;
}

export interface Room {
  id: number;
  code?: string;
  title: string;
  address: string;
  district: string;
  mapUrl?: string | null;
  ownerName?: string;
  ownerPhone?: string;
  price: number;
  area: number;
  type: string;
  amenities: string[];
  image: string;
  images?: RoomImage[];
  tag?: string | null;
  status: 'available' | 'occupied' | 'maintenance';
  description: string;
  reviewStatus?: 'pending' | 'approved' | 'rejected' | 'hidden';
  ownerManaged?: boolean;
}

export { API_BASE_URL };

export function imageUrl(path?: string | null) {
  if (!path) return null;
  try {
    return new URL(path, `${API_BASE_URL}/`).toString();
  } catch {
    return null;
  }
}

async function getJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await authenticatedFetch(url);
  } catch {
    throw new Error('Không thể kết nối máy chủ. Hãy kiểm tra Internet rồi thử lại.');
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || `Máy chủ trả về lỗi ${response.status}.`);
  }

  return (await response.json()) as T;
}

export function getRooms(query = '') {
  const url = new URL(`${API_BASE_URL}/rooms`);
  url.searchParams.set('size', '60');
  if (query.trim()) url.searchParams.set('query', query.trim());
  return getJson<Room[]>(url.toString());
}

export function getRoom(id: string) {
  return getJson<Room>(`${API_BASE_URL}/rooms/${encodeURIComponent(id)}`);
}

export async function saveManagedRoom(
  room: Omit<Room, 'id' | 'image' | 'images'>,
  photos: RoomPhotoDraft[],
  thumbnailIndex: number,
  roomId?: number,
) {
  const uploads = photos.filter((photo) => photo.existingId === undefined);
  const manifest = photos.map((photo) => photo.existingId !== undefined
    ? { existingId: photo.existingId }
    : { uploadIndex: uploads.indexOf(photo) });
  const form = new FormData();
  const metadata = {
    title: room.title,
    address: room.address,
    district: room.district,
    mapUrl: room.mapUrl || null,
    price: room.price,
    area: room.area,
    type: room.type,
    amenities: room.amenities,
    tag: room.tag || null,
    status: room.status,
    description: room.description,
  };
  const temporaryJsonFiles: File[] = [];
  const appendJsonPart = async (field: string, value: unknown, filename: string) => {
    const json = JSON.stringify(value);
    if (Platform.OS === 'web') {
      form.append(field, new Blob([json], { type: 'application/json' }), filename);
      return;
    }
    const file = new File(Paths.cache, `room-upload-${Date.now()}-${filename}`);
    file.create({ overwrite: true });
    await file.write(json);
    temporaryJsonFiles.push(file);
    form.append(field, file, filename);
  };

  await appendJsonPart('room', metadata, 'room.json');
  await appendJsonPart('manifest', manifest, 'manifest.json');
  for (const [index, photo] of uploads.entries()) {
    const filename = photo.fileName || `room-${index + 1}.jpg`;
    if (Platform.OS === 'web') {
      const blob = await (await fetch(photo.uri)).blob();
      form.append('images', blob, filename);
    } else {
      // Expo SDK 58's fetch multipart converter supports Blob/File, not RN { uri } parts.
      const imageFile = new File(photo.uri);
      form.append('images', imageFile, filename);
    }
  }
  const query = `?thumbnailIndex=${thumbnailIndex}`;
  try {
    const response = await authenticatedFetch(
      `${API_BASE_URL}/rooms${roomId ? `/${roomId}` : ''}${query}`,
      { method: roomId ? 'PUT' : 'POST', body: form },
    );
    if (!response.ok) {
      const raw = await response.text().catch(() => '');
      let message = '';
      try { message = (JSON.parse(raw) as { message?: string }).message || ''; } catch { message = ''; }
      throw new Error(message || `Kh\u00f4ng l\u01b0u \u0111\u01b0\u1ee3c ph\u00f2ng (${response.status}). ${raw.slice(0, 300)}`);
    }
    return (await response.json()) as Room;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Network request failed')) throw error;
    throw new Error('Kh\u00f4ng g\u1eedi \u0111\u01b0\u1ee3c h\u00ecnh \u1ea3nh. Ki\u1ec3m tra k\u1ebft n\u1ed1i m\u1ea1ng v\u00e0 th\u1eed l\u1ea1i.');
  } finally {
    temporaryJsonFiles.forEach((file) => {
      try { file.delete(); } catch { /* temporary upload metadata */ }
    });
  }
}

export function formatPrice(price: number) {
  return `${new Intl.NumberFormat('vi-VN').format(price)} đ`;
}

