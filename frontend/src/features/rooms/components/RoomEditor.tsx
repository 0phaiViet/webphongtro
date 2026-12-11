import { useState } from 'react';
import { Check } from 'lucide-react';
import { Modal } from '../../../shared/components/ui';
import type { Room } from '../../../shared/types/models';
import { roomImages } from '../../../shared/data/room-images';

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
          setPending(true);
          setSubmitError('');
          try {
            await onSubmit({
              id: room?.id || Date.now(),
              title: String(form.get('title')).trim(),
              address: String(form.get('address')).trim(),
              district: String(form.get('district')),
              price: Number(form.get('price')),
              area: Number(form.get('area')),
              type: String(form.get('type')),
              amenities,
              image,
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
            Khu vực
            <select name="district" defaultValue={room?.district || 'Thủ Đức'}>
              {['Bình Thạnh', 'Thủ Đức', 'Phú Nhuận', 'Gò Vấp'].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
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
            defaultValue={room?.address}
            required
            maxLength={200}
            pattern=".*\S.*"
            placeholder="Số nhà, tên đường, phường"
          />
        </label>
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
        <fieldset className="image-picker">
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
        </fieldset>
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
