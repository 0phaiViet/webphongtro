import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowUpRight,
  Check,
  Heart,
  MapPin,
  Maximize2,
  Snowflake,
  Sofa,
  Sprout,
  X,
} from 'lucide-react';
import type { Room } from '../types/models';
import { shortPrice } from '../lib/utils';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'compact' : ''}`}>
      <span className="brand-mark">
        <svg viewBox="0 0 48 48" role="img" aria-label="Trọ Vui">
          <path d="M7 22.5 24 8l17 14.5v17H7z" fill="currentColor" opacity=".12" />
          <path d="M7 22.5 24 8l17 14.5M13 20v19h22V20" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 39V27h8v12M34 11h5v7" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m38 4 1.6 3.4L43 9l-3.4 1.6L38 14l-1.6-3.4L33 9l3.4-1.6z" fill="#d4a957" />
        </svg>
      </span>
      <span>
        Trọ<span className="brand-light">Vui</span>
        <span className="brand-dot">®</span>
      </span>
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key !== 'Tab') return;
      const elements = ref.current?.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex="0"]',
      );
      if (!elements?.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === ref.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal ${wide ? 'modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        ref={ref}
      >
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" aria-label="Đóng hộp thoại" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function RoomCard({
  room,
  saved,
  onSave,
  onOpen,
}: {
  room: Room;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  return (
    <article className="room-card">
      <div className="room-image-wrap">
        <button className="image-link" onClick={onOpen} aria-label={`Xem ${room.title}`}>
          <img
            src={room.image}
            alt={room.title}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.visibility = 'hidden';
            }}
          />
        </button>
        {room.tag && (
          <span
            className={`room-tag ${room.tag === 'Giá tốt' ? 'tag-price' : room.tag === 'Mới đăng' ? 'tag-new' : ''}`}
          >
            {room.tag === 'Nổi bật' && <Sprout size={12} />}
            {room.tag}
          </span>
        )}
        <button
          className={`save-button ${saved ? 'is-saved' : ''}`}
          aria-label={saved ? 'Bỏ lưu phòng' : 'Lưu phòng'}
          aria-pressed={saved}
          onClick={onSave}
        >
          <Heart size={17} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <span className="image-count">
          <span /> 1 / 1
        </span>
      </div>
      <div className="room-card-body">
        <div className="room-card-meta">
          <span>
            <Maximize2 size={13} />
            {room.area} m²
          </span>
          <span className="room-type">{room.type}</span>
        </div>
        <button className="room-title" onClick={onOpen}>
          {room.title}
        </button>
        <p className="room-address">
          <MapPin size={13} />
          <span>{room.district}</span>
        </p>
        <div className="room-amenities">
          {room.amenities.slice(0, 3).map((item) => (
            <span key={item}>
              {item === 'Máy lạnh' ? (
                <Snowflake size={12} />
              ) : item === 'Nội thất' ? (
                <Sofa size={12} />
              ) : (
                <Check size={12} />
              )}
              {item}
            </span>
          ))}
        </div>
        <div className="room-card-footer">
          <p>
            <strong>{shortPrice(room.price)} triệu</strong>
            <span> / tháng</span>
          </p>
          <button className="detail-button" onClick={onOpen} aria-label={`Chi tiết ${room.title}`}>
            <ArrowUpRight size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = {
    available: 'Còn trống',
    occupied: 'Đang thuê',
    maintenance: 'Bảo trì',
    paid: 'Đã thanh toán',
    unpaid: 'Chờ thanh toán',
    pending_review: 'Chờ duyệt thanh toán',
    payment_rejected: 'Cần xác nhận lại',
  };
  return (
    <span className={`status-badge status-${status}`}>
      <i />
      {labels[status] || status}
    </span>
  );
}
