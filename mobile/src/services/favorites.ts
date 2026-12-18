import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';

export async function getFavoriteRoomIds() {
  const response = await authenticatedFetch(`${API_BASE_URL}/favorites`);
  if (!response.ok) throw new Error(`Không tải được phòng đã lưu (${response.status}).`);
  return (await response.json()) as number[];
}

export async function setFavoriteRoom(id: number, saved: boolean) {
  const response = await authenticatedFetch(`${API_BASE_URL}/favorites/${id}`, { method: saved ? 'PUT' : 'DELETE' });
  if (!response.ok) throw new Error(`Không cập nhật được phòng đã lưu (${response.status}).`);
}
