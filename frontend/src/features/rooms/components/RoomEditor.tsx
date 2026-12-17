import { useState } from 'react';
import { Check } from 'lucide-react';
import { Modal } from '../../../shared/components/ui';
import type { Room } from '../../../shared/types/models';
import { roomImages } from '../../../shared/data/room-images';

type GalleryPhoto = { key: string; existingId?: number; file?: File; url: string };

async function optimizeImage(source: File): Promise<File> {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.82;
  let blob: Blob | null = null;
  do {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    quality -= 0.1;
  } while (blob && blob.size > 300_000 && quality >= 0.42);
  if (!blob || blob.size > 350_000) throw new Error('Ảnh quá lớn, vui lòng chọn ảnh khác.');
  return new File([blob], `${source.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
}

export function RoomEditor({
  room,
  onClose,
  onSubmit,
  live = false,
}: {
  room?: Room;
  live?: boolean;
  onClose: () => void;
  onSubmit: (room: Room) => void | Promise<void>;
}) {
  const [image, setImage] = useState(room?.image || roomImages[0]);
  const [addressValue, setAddressValue] = useState(room?.address || '');
  const [locationValue, setLocationValue] = useState(room?.district || '');
  const [gallery, setGallery] = useState<GalleryPhoto[]>(() => (room?.images || []).map((item) => ({
    key: `existing-${item.id}`, existingId: item.id, file: undefined as File | undefined, url: item.url,
  })));
  const [thumbnailKey, setThumbnailKey] = useState(() => room?.images?.find((item) => item.thumbnail) ? `existing-${room.images.find((item) => item.thumbnail)!.id}` : room?.images?.[0] ? `existing-${room.images[0].id}` : '');
  const [amenities, setAmenities] = useState(room?.amenities || ['Chỗ để xe']);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState('');
  return (
    <Modal wide title={room ? 'Cập nhật thông tin phòng' : 'Thêm một chốn ở mới'} onClose={onClose}>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (live && (gallery.length < 4 || gallery.length > 10)) {
            setSubmitError('Mỗi phòng cần chọn từ 4 đến 10 ảnh.');
            return;
          }
          setPending(true);
          setSubmitError('');
          try {
            const imageUploads = gallery.filter((item) => item.file).map((item) => item.file!);
            const imageManifest = gallery.map((item) => item.existingId
              ? { existingId: item.existingId }
              : { uploadIndex: imageUploads.indexOf(item.file!) });
            await onSubmit({
              id: room?.id || Date.now(),
              title: String(form.get('title')).trim(),
              address: String(form.get('address')).trim(),
              district: String(form.get('district')).trim(),
              mapUrl: String(form.get('mapUrl')).trim() || undefined,
              price: Number(form.get('price')),
              area: Number(form.get('area')),
              type: String(form.get('type')),
              amenities,
              image,
              images: gallery.map((item, index) => ({ id: item.existingId || -(index + 1), url: item.url, thumbnail: item.key === thumbnailKey })),
              imageUploads,
              imageManifest,
              thumbnailIndex: Math.max(0, gallery.findIndex((item) => item.key === thumbnailKey)),
              status: String(form.get('status')) as Room['status'],
              description: String(form.get('description')).trim(),
              tag: room?.tag || 'Mới đăng',
              ownerManaged: true,
            });
          } catch (error) {
            setSubmitError(error instanceof Error ? error.message : 'Không thể lưu phòng.');
          } finally {
            setPending(false);
          }
        }}
      >
        {room?.code && (
          <label className="field">
            Mã phòng
            <input value={room.code} readOnly />
          </label>
        )}
        <p className="subtle">
          {live
            ? 'Tin mới và nội dung chỉnh sửa được kiểm tra tự động. Tin không có cảnh báo sẽ được duyệt ngay; tin cần xem lại sẽ chờ quản trị viên. Trạng thái thuê phòng được quản lý riêng qua hợp đồng.'
            : 'Nhập thông tin căn phòng để thêm vào danh sách quản lý.'}
        </p>
        <label className="field">
          Tiêu đề tin đăng
          <input
            name="title"
            defaultValue={room?.title}
            required
            maxLength={100}
            pattern=".*\S.*"
            placeholder="Ví dụ: Studio có ban công, đầy đủ nội thất"
          />
        </label>
        <div className="form-grid">
          <label className="field">
            Loại phòng
            <select name="type" defaultValue={room?.type || 'Phòng trọ'}>
              <option>Phòng trọ</option>
              <option>Studio</option>
              <option>Căn hộ mini</option>
            </select>
          </label>
          <label className="field">
            Phường/xã, quận/huyện, tỉnh/thành phố
            <input name="district" value={locationValue} onChange={(event) => setLocationValue(event.currentTarget.value)} required maxLength={150} placeholder="Ví dụ: Hải Châu, Đà Nẵng" />
          </label>
          <label className="field">
            Giá thuê (đ / tháng)
            <input
              name="price"
              type="number"
              defaultValue={room?.price || 3000000}
              min={100000}
              max={100000000}
              step={1000}
              required
            />
          </label>
          <label className="field">
            Diện tích (m²)
            <input
              name="area"
              type="number"
              defaultValue={room?.area || 25}
              min={5}
              max={500}
              step={1}
              required
            />
          </label>
        </div>
        <label className="field">
          Địa chỉ
          <input
            name="address"
            value={addressValue}
            onChange={(event) => setAddressValue(event.currentTarget.value)}
            required
            maxLength={200}
            pattern=".*\S.*"
            placeholder="Số nhà, tên đường, phường"
          />
        </label>
        <fieldset className="map-pin-field">
          <legend>Ghim vị trí trên Google Maps (không bắt buộc)</legend>
          <p className="subtle">Mở Google Maps, chọn đúng vị trí phòng → Chia sẻ → Sao chép đường liên kết rồi dán vào đây.</p>
          <a className="button button-outline map-open-button" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([addressValue, locationValue].filter(Boolean).join(', '))}`} target="_blank" rel="noreferrer">Mở Google Maps để chọn vị trí</a>
          <label className="field">
            Liên kết chia sẻ vị trí Google Maps
            <input name="mapUrl" type="url" defaultValue={room?.mapUrl || ''} maxLength={2048} placeholder="https://maps.app.goo.gl/..." />
          </label>
        </fieldset>
        <label className="field">
          Mô tả
          <textarea
            name="description"
            defaultValue={room?.description}
            required
            maxLength={2000}
            placeholder="Chia sẻ thêm về không gian, quy định và tiện ích..."
          />
        </label>
        <fieldset className="amenities-field">
          <legend>Tiện ích</legend>
          {['Nội thất', 'Máy lạnh', 'Ban công', 'Gác lửng', 'Chỗ để xe'].map((item) => (
            <label key={item}>
              <input
                type="checkbox"
                checked={amenities.includes(item)}
                onChange={(e) =>
                  setAmenities(
                    e.target.checked
                      ? [...amenities, item]
                      : amenities.filter((value) => value !== item),
                  )
                }
              />
              {item}
            </label>
          ))}
        </fieldset>
        {live ? (
          <fieldset className="image-picker room-upload-picker">
            <legend>Ảnh phòng (bắt buộc 4–10 ảnh)</legend>
            <p className="subtle">Ảnh được tự động tối ưu khi tải lên. Chọn một ảnh làm ảnh đại diện.</p>
            <label className="button button-outline room-upload-button">
              Tải ảnh từ thiết bị
              <input type="file" accept="image/*" multiple hidden onChange={async (event) => {
                const files = Array.from(event.currentTarget.files || []);
                event.currentTarget.value = '';
                if (!files.length) return;
                if (gallery.length + files.length > 10) { setSubmitError('Mỗi phòng chỉ được có tối đa 10 ảnh.'); return; }
                try {
                  const added = await Promise.all(files.map(async (source) => {
                    if (!source.type.startsWith('image/')) throw new Error('Chỉ hỗ trợ tệp ảnh.');
                    const optimized = await optimizeImage(source);
                    return { key: `upload-${crypto.randomUUID()}`, file: optimized, url: URL.createObjectURL(optimized) };
                  }));
                  setGallery((items) => [...items, ...added]);
                  setThumbnailKey((key) => key || added[0].key);
                  setSubmitError('');
                } catch (error) { setSubmitError(error instanceof Error ? error.message : 'Không thể đọc ảnh.'); }
              }} />
            </label>
            <div className="room-upload-grid">
              {gallery.map((item, index) => (
                <article className={`room-upload-item ${thumbnailKey === item.key ? 'is-thumbnail' : ''}`} key={item.key}>
                  <img src={item.url} alt={`Ảnh phòng ${index + 1}`} />
                  <button type="button" className="button button-outline" onClick={() => setThumbnailKey(item.key)} aria-pressed={thumbnailKey === item.key}>
                    {thumbnailKey === item.key ? 'Ảnh đại diện' : 'Chọn đại diện'}
                  </button>
                  <button type="button" className="room-upload-remove" aria-label={`Xóa ảnh ${index + 1}`} onClick={() => {
                    if (!item.existingId) URL.revokeObjectURL(item.url);
                    const remaining = gallery.filter((photo) => photo.key !== item.key);
                    setGallery(remaining);
                    if (thumbnailKey === item.key) setThumbnailKey(remaining[0]?.key || '');
                  }}>Xóa</button>
                </article>
              ))}
            </div>
            <span className="subtle">Đã chọn {gallery.length}/10 ảnh (tối thiểu 4).</span>
          </fieldset>
        ) : <fieldset className="image-picker">
          <legend>Chọn ảnh minh họa</legend>
          <div>
            {roomImages.map((url, i) => (
              <button
                key={url}
                className={image === url ? 'selected' : ''}
                type="button"
                onClick={() => setImage(url)}
                aria-label={`Chọn ảnh minh họa ${i + 1}`}
                aria-pressed={image === url}
              >
                <img src={url} alt={`Không gian phòng mẫu ${i + 1}`} />
                {image === url && (
                  <span>
                    <Check size={15} />
                  </span>
                )}
              </button>
            ))}
          </div>
        </fieldset>}
        <label className="field">
          Trạng thái phòng
          <select name="status" defaultValue={room?.status || 'available'}>
            <option value="available">Còn trống — hiển thị trong tìm kiếm</option>
            <option value="occupied">Đang thuê</option>
            <option value="maintenance">Đang bảo trì</option>
          </select>
        </label>
        {submitError && (
          <p className="form-error" role="alert">
            {submitError}
          </p>
        )}
        <div className="modal-actions">
          <button className="button button-outline" type="button" onClick={onClose}>
            Hủy
          </button>
          <button className="button button-primary" type="submit" disabled={pending}>
            {pending
              ? 'Đang lưu...'
              : room
                ? 'Lưu thay đổi'
                : live
                  ? 'Đăng phòng'
                  : 'Đăng phòng mẫu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
