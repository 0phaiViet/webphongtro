import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Heart,
  MapPin,
  Maximize2,
  ShieldCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Modal, StatusBadge } from '../../shared/components/ui';
import { tenants } from '../data/mock';
import { invoiceTotal, money, monthLabel } from '../../shared/lib/utils';
import type { Invoice, Room } from '../../shared/types/models';

export function RoomDetail({
  room,
  saved,
  onSave,
  onClose,
  notify,
}: {
  room: Room;
  saved: boolean;
  onSave: () => void;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const [schedule, setSchedule] = useState(false);
  const [activeImage, setActiveImage] = useState(room.image);
  useEffect(() => setActiveImage(room.image), [room.image]);
  return (
    <Modal wide title="Một không gian dành cho bạn" onClose={onClose}>
      <img className="detail-hero-image" src={activeImage} alt={room.title} />
      {(room.images?.length || 0) > 1 && (
        <div className="detail-image-gallery" aria-label="Ảnh phòng">
          {room.images!.map((photo, index) => (
            <button key={photo.id} type="button" className={activeImage === photo.url ? 'selected' : ''} onClick={() => setActiveImage(photo.url)} aria-label={`Xem ảnh phòng ${index + 1}`} aria-pressed={activeImage === photo.url}>
              <img src={photo.url} alt={`Ảnh phòng ${index + 1}`} />
            </button>
          ))}
        </div>
      )}
      <div className="detail-heading">
        <div>
          <span className="room-type">{room.type}</span>
          <h2>{room.title}</h2>
          <p className="room-address">
            <MapPin size={15} />
            {room.address}, {room.district}
          </p>
        </div>
        <button className={`button button-outline ${saved ? 'saved-detail' : ''}`} onClick={onSave}>
          <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
          {saved ? 'Đã lưu' : 'Lưu phòng'}
        </button>
      </div>
      {room.mapUrl && <a className="button button-outline map-directions-button" href={room.mapUrl} target="_blank" rel="noreferrer">Mở vị trí trên Google Maps</a>}
      <div className="detail-price-row">
        <strong>
          {money(room.price)}
          <small> / tháng</small>
        </strong>
        <span>
          <Maximize2 size={17} />
          {room.area} m²
        </span>
        <StatusBadge status={room.status} />
      </div>
      <div className="detail-section">
        <h3>Về căn phòng này</h3>
        <p>{room.description}</p>
      </div>
      <div className="detail-section">
        <h3>Những tiện ích cho bạn</h3>
        <div className="detail-amenities">
          {room.amenities.map((item) => (
            <span key={item}>
              <Check size={16} />
              {item}
            </span>
          ))}
        </div>
      </div>
      <div className="info-box">
        <ShieldCheck size={20} />
        <p>
          Thông tin và hình ảnh dùng để minh họa giao diện. Giá thuê, tiện ích và lịch xem phòng
          chưa được xác minh thực tế.
        </p>
      </div>
      {!schedule ? (
        <button
          className="button button-primary w-full"
          disabled={room.status !== 'available'}
          onClick={() => setSchedule(true)}
        >
          <CalendarDays size={17} />
          {room.status === 'available' ? 'Đặt lịch xem phòng' : 'Phòng hiện chưa nhận lịch xem'}
        </button>
      ) : (
        <form
          className="form-stack schedule-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const appointment = {
              roomId: room.id,
              name: String(form.get('name')).trim(),
              phone: String(form.get('phone')),
              date: String(form.get('date')),
              time: String(form.get('time')),
            };
            try {
              const previous = JSON.parse(localStorage.getItem('trovui-appointments-v1') || '[]');
              localStorage.setItem(
                'trovui-appointments-v1',
                JSON.stringify([...previous, appointment]),
              );
              notify('Đã lưu lịch xem. Lịch hẹn chưa được gửi đến chủ trọ.');
              setSchedule(false);
            } catch {
              notify('Không thể lưu lịch xem. Vui lòng thử lại.');
            }
          }}
        >
          <h3>Hẹn một buổi ghé thăm</h3>
          <div className="form-grid">
            <label className="field">
              Họ tên
              <input
                required
                name="name"
                autoComplete="name"
                maxLength={100}
                pattern=".*\S.*"
                placeholder="Tên của bạn"
              />
            </label>
            <label className="field">
              Số điện thoại
              <input
                required
                name="phone"
                type="tel"
                autoComplete="tel"
                pattern="0[0-9]{9}"
                title="Nhập 10 chữ số, bắt đầu bằng số 0"
                placeholder="09xxxxxxxx"
              />
            </label>
            <label className="field">
              Ngày xem
              <input
                required
                type="date"
                name="date"
                min={new Date().toLocaleDateString('sv-SE')}
              />
            </label>
            <label className="field">
              Giờ xem
              <select name="time">
                {['09:00', '10:00', '14:00', '15:00', '16:00', '17:00'].map((time) => (
                  <option key={time}>{time}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="subtle small-text">Lịch hẹn chưa được gửi đến chủ trọ.</p>
          <button className="button button-primary">Lưu lịch xem</button>
        </form>
      )}
    </Modal>
  );
}

export function InvoiceEditor({
  invoices,
  onSubmit,
  onClose,
}: {
  invoices: Invoice[];
  onSubmit: (invoice: Invoice) => void;
  onClose: () => void;
}) {
  const [tenantId, setTenantId] = useState(1);
  const [month, setMonth] = useState('2026-10');
  const [error, setError] = useState('');
  const tenant = tenants.find((item) => item.id === tenantId)!;
  const [costs, setCosts] = useState({
    rent: 3000000,
    electricityPrevious: 1312,
    electricityCurrent: 1384,
    electricityRate: 3500,
    waterPrevious: 90,
    waterCurrent: 95,
    waterRate: 15000,
    service: 150000,
  });
  const total = invoiceTotal({ ...costs } as Invoice);
  const fields: { key: keyof typeof costs; label: string; min?: number }[] = [
    { key: 'rent', label: 'Tiền phòng (đ)', min: 100000 },
    { key: 'service', label: 'Phí dịch vụ (đ)' },
    { key: 'electricityPrevious', label: 'Chỉ số điện cũ (kWh)' },
    { key: 'electricityCurrent', label: 'Chỉ số điện mới (kWh)', min: costs.electricityPrevious },
    { key: 'electricityRate', label: 'Đơn giá điện (đ / kWh)' },
    { key: 'waterPrevious', label: 'Chỉ số nước cũ (m³)' },
    { key: 'waterCurrent', label: 'Chỉ số nước mới (m³)', min: costs.waterPrevious },
    { key: 'waterRate', label: 'Đơn giá nước (đ / m³)' },
  ];
  return (
    <Modal wide title="Tạo hóa đơn tháng" onClose={onClose}>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (invoices.some((item) => item.room === tenant.room && item.month === month)) {
            setError('Phòng này đã có hóa đơn cho tháng đã chọn. Vui lòng chọn kỳ thu khác.');
            return;
          }
          if (
            costs.electricityCurrent < costs.electricityPrevious ||
            costs.waterCurrent < costs.waterPrevious
          ) {
            setError('Chỉ số mới phải lớn hơn hoặc bằng chỉ số cũ.');
            return;
          }
          onSubmit({
            ...costs,
            id: `HD-${month.replace('-', '')}-${tenant.room.replace('Phòng ', '')}`,
            room: tenant.room,
            tenant: tenant.name,
            month,
            status: 'unpaid',
          });
        }}
      >
        <p className="subtle">Điện, nước và tổng tiền được tính tự động từ chỉ số bạn nhập.</p>
        <div className="form-grid">
          <label className="field">
            Phòng / Người thuê
            <select
              value={tenantId}
              onChange={(e) => {
                const id = Number(e.target.value);
                setTenantId(id);
                setCosts((previous) => ({
                  ...previous,
                  rent: id === 1 ? 3000000 : 3500000,
                  electricityPrevious: id === 1 ? 1312 : 1005,
                  electricityCurrent: id === 1 ? 1384 : 1080,
                  waterPrevious: id === 1 ? 90 : 56,
                  waterCurrent: id === 1 ? 95 : 62,
                }));
                setError('');
              }}
            >
              {tenants.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.room} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Kỳ thu
            <input
              type="month"
              required
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setError('');
              }}
            />
          </label>
          {fields.map((field) => (
            <label className="field" key={field.key}>
              {field.label}
              <input
                type="number"
                min={field.min || 0}
                max={100000000}
                step={1}
                required
                value={costs[field.key]}
                onChange={(e) => setCosts({ ...costs, [field.key]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
        <div className="invoice-preview">
          <span>
            Điện: {Math.max(0, costs.electricityCurrent - costs.electricityPrevious)} kWh{' '}
            <b>
              {money(
                Math.max(0, costs.electricityCurrent - costs.electricityPrevious) *
                  costs.electricityRate,
              )}
            </b>
          </span>
          <span>
            Nước: {Math.max(0, costs.waterCurrent - costs.waterPrevious)} m³{' '}
            <b>{money(Math.max(0, costs.waterCurrent - costs.waterPrevious) * costs.waterRate)}</b>
          </span>
          <strong>
            Tổng cộng <b>{money(total)}</b>
          </strong>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button className="button button-outline" type="button" onClick={onClose}>
            Hủy
          </button>
          <button className="button button-primary" type="submit">
            Tạo hóa đơn mẫu
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function InvoiceDetail({
  invoice,
  canMarkPaid,
  onPaid,
  onClose,
  notify,
}: {
  invoice: Invoice;
  canMarkPaid: boolean;
  onPaid: () => void;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const electricity = invoice.electricityCurrent - invoice.electricityPrevious;
  const water = invoice.waterCurrent - invoice.waterPrevious;
  const total = invoiceTotal(invoice);
  return (
    <Modal title="Chi tiết hóa đơn" onClose={onClose}>
      <div className="invoice-detail-top">
        <span className="invoice-logo">TV</span>
        <div>
          <h3>NHÀ AN NHIÊN</h3>
          <p>
            {invoice.id} · {monthLabel(invoice.month)}
          </p>
        </div>
        <StatusBadge status={invoice.status} />
      </div>
      <div className="invoice-recipient">
        <span>
          Người thuê<strong>{invoice.tenant}</strong>
        </span>
        <span>
          Phòng<strong>{invoice.room}</strong>
        </span>
      </div>
      <div className="bill-lines">
        <div>
          <span>Tiền thuê phòng</span>
          <strong>{money(invoice.rent)}</strong>
        </div>
        <div>
          <span>
            Tiền điện
            <small>
              {invoice.electricityPrevious} → {invoice.electricityCurrent} · {electricity} kWh ×{' '}
              {money(invoice.electricityRate)}
            </small>
          </span>
          <strong>{money(electricity * invoice.electricityRate)}</strong>
        </div>
        <div>
          <span>
            Tiền nước
            <small>
              {invoice.waterPrevious} → {invoice.waterCurrent} · {water} m³ ×{' '}
              {money(invoice.waterRate)}
            </small>
          </span>
          <strong>{money(water * invoice.waterRate)}</strong>
        </div>
        <div>
          <span>Internet, vệ sinh, giữ xe</span>
          <strong>{money(invoice.service)}</strong>
        </div>
        <div className="bill-total">
          <span>Tổng thanh toán</span>
          <strong>{money(total)}</strong>
        </div>
      </div>
      {invoice.status === 'unpaid' ? (
        <>
          <div className="qr-payment">
            <QRCodeSVG
              value={`TROVUI_DEMO|${invoice.id}|${total}|NOT_A_PAYMENT`}
              size={144}
              level="M"
              marginSize={2}
            />
            <div>
              <span className="demo-pill">QR MINH HỌA</span>
              <h3>Thanh toán qua ngân hàng</h3>
              <p>
                Chưa cấu hình tài khoản ngân hàng.
                <br />
                Mã này chỉ chứa dữ liệu hóa đơn mẫu,
                <br />
                không dùng để chuyển tiền.
              </p>
              <button
                className="text-button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(invoice.id);
                    notify('Đã sao chép mã hóa đơn.');
                  } catch {
                    notify(`Mã hóa đơn: ${invoice.id}`);
                  }
                }}
              >
                <Copy size={13} />
                Sao chép mã hóa đơn
              </button>
            </div>
          </div>
          {canMarkPaid && (
            <>
              <button className="button button-primary w-full" onClick={onPaid}>
                <CheckCircle2 size={17} />
                Xác nhận đã thu
              </button>
              <p className="small-text subtle text-center">
                Trạng thái được cập nhật trong ứng dụng. Không có giao dịch ngân hàng.
              </p>
            </>
          )}
        </>
      ) : (
        <div className="paid-banner">
          <CheckCircle2 size={22} />
          <span>Hóa đơn đã được đánh dấu thanh toán trong dữ liệu mẫu.</span>
        </div>
      )}
    </Modal>
  );
}
