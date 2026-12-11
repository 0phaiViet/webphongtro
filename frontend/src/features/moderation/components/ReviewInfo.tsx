import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Info } from 'lucide-react';
import { Modal } from '../../../shared/components/ui';
import type { ReviewStatus } from '../../../shared/types/models';
import { api } from '../../../services/api';
import type { ReviewCheck, ReviewEvent, RoomReview } from '../../../services/api';

export const reviewLabels: Record<ReviewStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  hidden: 'Đã ẩn',
};
export function ReviewBadge({ status }: { status?: ReviewStatus }) {
  return status ? (
    <span className={`review-badge review-${status}`}>
      <i />
      {reviewLabels[status]}
    </span>
  ) : null;
}
export function ReviewChecks({ checks }: { checks: ReviewCheck[] }) {
  return (
    <div className="review-checks">
      <div className="review-checks-heading">
        <CheckCircle2 size={17} />
        <strong>Kiểm tra tự động</strong>
      </div>
      <p className="subtle">
        Tin không có cảnh báo được duyệt tự động. Tin có dấu hiệu cần xem lại sẽ chờ quản trị viên.
      </p>
      {checks.length ? (
        checks.map((check) => (
          <div key={check.code} className={`review-check check-${check.level}`}>
            {check.level === 'warning' ? <AlertCircle size={16} /> : <Info size={16} />}
            <span>{check.message}</span>
          </div>
        ))
      ) : (
        <div className="review-check check-ok">
          <CheckCircle2 size={16} />
          <span>
            Chưa phát hiện cảnh báo theo các quy tắc hiện có. Thông tin thực tế vẫn cần được kiểm
            tra.
          </span>
        </div>
      )}
    </div>
  );
}
const eventLabels: Record<string, string> = {
  submitted: 'Gửi duyệt',
  approved: 'Chấp thuận',
  rejected: 'Từ chối',
  hidden: 'Ẩn tin',
};
export function ReviewHistory({ events }: { events: ReviewEvent[] }) {
  return (
    <section className="review-history">
      <h3>
        <Clock3 size={16} />
        Lịch sử kiểm duyệt
      </h3>
      {events.length ? (
        events.map((event) => (
          <article key={event.id}>
            <span className="review-history-dot" />
            <div>
              <strong>
                {event.action === 'approved' && event.actorRole === 'system'
                  ? 'Duyệt tự động'
                  : eventLabels[event.action]}
                <span> · Phiên bản {event.submissionVersion}</span>
              </strong>
              <small>
                {event.actor} · {new Date(event.createdAt).toLocaleString('vi-VN')}
              </small>
              {event.reason && <p>{event.reason}</p>}
              <details>
                <summary>Nội dung tại thời điểm xử lý</summary>
                <dl>
                  {Object.entries(event.snapshot)
                    .filter(([key]) =>
                      [
                        'title',
                        'address',
                        'price',
                        'description',
                        'district',
                        'area',
                        'type',
                        'image',
                        'amenities',
                      ].includes(key),
                    )
                    .map(([key, value]) => (
                      <div key={key}>
                        <dt>
                          {{
                            title: 'Tiêu đề',
                            address: 'Địa chỉ',
                            price: 'Giá thuê',
                            description: 'Mô tả',
                            district: 'Khu vực',
                            area: 'Diện tích',
                            type: 'Loại phòng',
                            image: 'Ảnh',
                            amenities: 'Tiện ích',
                          }[key] || key}
                        </dt>
                        <dd>{Array.isArray(value) ? value.join(', ') : String(value ?? '')}</dd>
                      </div>
                    ))}
                </dl>
              </details>
            </div>
          </article>
        ))
      ) : (
        <p className="subtle">Chưa có lịch sử xét duyệt.</p>
      )}
    </section>
  );
}
export function OwnerReviewDialog({
  roomId,
  title,
  onClose,
  onChange,
}: {
  roomId: number;
  title: string;
  onClose: () => void;
  onChange: () => Promise<void>;
}) {
  const [review, setReview] = useState<RoomReview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api.rooms
      .review(roomId)
      .then((value) => {
        if (active) setReview(value);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [roomId]);
  return (
    <Modal wide title="Tình trạng duyệt tin" onClose={onClose}>
      <h3 className="review-owner-title">{title}</h3>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {review ? (
        <>
          <div className="review-state-line">
            <ReviewBadge status={review.reviewStatus} />
            <span>Phiên bản {review.submissionVersion}</span>
          </div>
          {review.reviewNote && (
            <div className="review-reason">
              <strong>Kết quả kiểm duyệt</strong>
              <p>{review.reviewNote}</p>
            </div>
          )}
          <p className="info-box">
            Tin chỉ xuất hiện trong tìm kiếm và gợi ý cho người thuê sau khi được duyệt và còn
            trống. Tin mới hoặc sửa nội dung được kiểm tra tự động; có cảnh báo sẽ chờ quản trị
            viên.
          </p>
          <ReviewChecks checks={review.checks} />
          {['rejected', 'hidden'].includes(review.reviewStatus) && (
            <button
              className="button button-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  setReview(await api.rooms.resubmit(roomId));
                  await onChange();
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Không thể gửi duyệt lại.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? 'Đang gửi...' : 'Gửi duyệt lại'}
            </button>
          )}
          <ReviewHistory events={review.history} />
        </>
      ) : (
        !error && <p className="subtle">Đang tải lịch sử kiểm duyệt...</p>
      )}
    </Modal>
  );
}
