import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Brand, EmptyState, Modal, StatusBadge } from '../../shared/components/ui';
import { NotificationBell } from '../../shared/components/NotificationBell';
import { money } from '../../shared/lib/utils';
import { api } from '../../services/api';
import type { AdminRoom, AdminRoomDetail, ReviewStats, User } from '../../services/api';
import type { ReviewStatus } from '../../shared/types/models';
import { ReviewBadge, ReviewChecks, ReviewHistory, reviewLabels } from './components/ReviewInfo';
import './moderation.css';

const emptyStats: ReviewStats = { pending: 0, approved: 0, rejected: 0, hidden: 0, total: 0 };
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Không thể xử lý yêu cầu.';

export default function AdminApp({
  user,
  onLogout,
}: {
  user: User;
  onLogout: () => Promise<void>;
}) {
  const [view, setView] = useState<'overview' | 'rooms'>('overview');
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  const sidebar = useRef<HTMLElement>(null);
  const [stats, setStats] = useState(emptyStats);
  const [status, setStatus] = useState<ReviewStatus | 'all'>('pending');
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AdminRoom[]>([]);
  const [total, setTotal] = useState(0);
  const [size, setSize] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const requestVersion = useRef(0);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const change = () => {
      setMobile(media.matches);
      if (!media.matches) setMenu(false);
    };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!mobile || !menu) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebar.current?.querySelector<HTMLElement>('button')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false);
      if (event.key !== 'Tab') return;
      const items = sidebar.current?.querySelectorAll<HTMLElement>('button:not(:disabled)');
      if (!items?.length) return;
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keydown);
      previous?.focus();
    };
  }, [menu, mobile]);
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const [nextStats, result] = await Promise.all([
        api.admin.stats(),
        api.admin.rooms(status, appliedQuery, page),
      ]);
      if (version !== requestVersion.current) return;
      setStats(nextStats);
      setRows(result.items);
      setTotal(result.total);
      setSize(result.size);
    } catch (error) {
      if (version === requestVersion.current) setError(errorText(error));
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [status, appliedQuery, page]);
  useEffect(() => {
    void load();
    return () => {
      requestVersion.current++;
    };
  }, [load]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  function choose(next: ReviewStatus | 'all') {
    setStatus(next);
    setPage(1);
    setView('rooms');
    setMenu(false);
  }
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="app-shell live-app admin-app">
      {menu && <div className="sidebar-overlay" onClick={() => setMenu(false)} />}
      <aside
        ref={sidebar}
        inert={mobile && !menu}
        className={`sidebar ${menu ? 'is-open' : ''}`}
        aria-label="Điều hướng quản trị"
      >
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-button sidebar-close"
            aria-label="Đóng menu"
            onClick={() => setMenu(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="workspace-selector">
          <span className="workspace-icon">
            <ShieldCheck size={20} />
          </span>
          <span>
            <small>KHÔNG GIAN QUẢN TRỊ</small>
            <strong>Quản trị viên</strong>
          </span>
        </div>
        <span className="nav-section-label">QUẢN LÝ NỀN TẢNG</span>
        <nav className="primary-nav">
          <button
            className={`nav-item ${view === 'overview' ? 'active' : ''}`}
            onClick={() => {
              setView('overview');
              setMenu(false);
            }}
          >
            <LayoutDashboard size={19} />
            Tổng quan kiểm duyệt
          </button>
          <button
            className={`nav-item ${view === 'rooms' ? 'active' : ''}`}
            onClick={() => {
              setView('rooms');
              setMenu(false);
            }}
          >
            <ClipboardCheck size={19} />
            Kiểm duyệt tin{stats.pending > 0 && <span className="nav-badge">{stats.pending}</span>}
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-ai-card">
            <ShieldCheck size={23} />
            <h3>
              Rõ thông tin.
              <br />
              An tâm tìm trọ.
            </h3>
            <p>Mỗi tin được xem xét trước khi công khai. Tất cả quyết định đều có lịch sử.</p>
          </div>
          <button
            className="sidebar-profile"
            onClick={async () => {
              try {
                await onLogout();
              } catch (error) {
                setError(errorText(error));
              }
            }}
          >
            <span className="avatar">QT</span>
            <span>
              <strong>{user.name}</strong>
            <small>Quản trị viên · Đăng xuất</small>
            </span>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              aria-label="Mở menu điều hướng"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Menu size={22} />
            </button>
            <ShieldCheck size={16} />
            <span className="breadcrumb-current">
              Quản trị / {view === 'overview' ? 'Tổng quan' : 'Kiểm duyệt tin'}
            </span>
          </div>
          <div className="topbar-right">
            <span className="demo-pill">Tự động duyệt · Admin xử lý cảnh báo</span>
            <button
              className="icon-button"
              disabled={loading}
              aria-label="Tải lại danh sách"
              onClick={() => void load()}
            >
              <RefreshCw size={18} />
            </button>
            <NotificationBell
              onNavigate={(targetPage) => {
                if (targetPage === 'rooms') choose('pending');
                else setView('overview');
              }}
            />
          </div>
        </header>
        <main className="main-content">
          <div className="page-intro">
            <div>
              <div className="eyebrow">
                <span className="tiny-line" />
                MỘT NỀN TẢNG ĐÁNG TIN CẬY
              </div>
              <h1>
                {view === 'overview'
                  ? 'Mỗi tin đăng, thêm một sự an tâm.'
                  : 'Kiểm duyệt tin phòng trọ.'}
              </h1>
              <p>Tin đạt quy tắc được duyệt tự động. Xem xét các tin có cảnh báo trong hàng chờ.</p>
            </div>
            <span className="admin-count-label">
              <ShieldCheck size={16} />
              {stats.total} tin trên hệ thống
            </span>
          </div>
          {error && (
            <div className="live-error" role="alert">
              <span>{error}</span>
              <button aria-label="Đóng lỗi" onClick={() => setError('')}>
                <X size={17} />
              </button>
            </div>
          )}
          {view === 'overview' && (
            <section className="admin-welcome">
              <div>
                <span className="hero-label">DUYỆT CÓ TRÁCH NHIỆM</span>
                <h2>
                  Thông tin rõ ràng.
                  <br />
                  Kết nối vững tin.
                </h2>
                <p>
                  Tin không có cảnh báo được hệ thống tự động duyệt.
                  <br />
                  Bạn xét duyệt các tin cần kiểm tra thêm và có thể ẩn tin đã công khai.
                </p>
                <button className="button button-primary" onClick={() => choose('pending')}>
                  Xem hàng chờ duyệt
                  <ArrowRight size={16} />
                </button>
              </div>
              <div className="admin-shield-art" aria-hidden="true">
                <ShieldCheck size={105} strokeWidth={1} />
                <span>✳</span>
              </div>
            </section>
          )}
          <section className="stat-grid admin-stats">
            {(['pending', 'approved', 'rejected', 'hidden'] as ReviewStatus[]).map((value) => (
              <button
                className={`stat-card admin-stat-${value}`}
                key={value}
                onClick={() => choose(value)}
              >
                <span className="stat-top">
                  {reviewLabels[value]}
                  {value === 'approved' ? (
                    <CheckCircle2 size={18} />
                  ) : value === 'hidden' ? (
                    <EyeOff size={18} />
                  ) : (
                    <ClipboardCheck size={18} />
                  )}
                </span>
                <strong>{stats[value]}</strong>
                <small>
                  {value === 'pending'
                    ? 'Cần được xem xét'
                    : value === 'approved'
                      ? 'Có thể công khai khi còn trống'
                      : value === 'rejected'
                        ? 'Chờ chủ trọ chỉnh sửa'
                        : 'Đã ngừng công khai'}
                </small>
              </button>
            ))}
          </section>
          <section className="panel admin-list-panel">
            <div className="panel-heading">
              <div>
                <h2>
                  Danh sách tin đăng <span className="count-pill">{total}</span>
                </h2>
                <p>
                  Tin mới và tin sửa được kiểm tra tự động; tin có cảnh báo sẽ chờ bạn xét duyệt.
                </p>
              </div>
            </div>
            <div className="table-toolbar">
              <div className="tabs">
                {(['all', 'pending', 'approved', 'rejected', 'hidden'] as const).map((value) => (
                  <button
                    className={status === value ? 'active' : ''}
                    key={value}
                    onClick={() => {
                      setStatus(value);
                      setPage(1);
                    }}
                  >
                    {value === 'all' ? 'Tất cả' : reviewLabels[value]}
                  </button>
                ))}
              </div>
              <form
                className="admin-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedQuery(query.trim());
                  setPage(1);
                }}
              >
                <label className="inline-search">
                  <Search size={16} />
                  <input
                    aria-label="Tìm tin theo phòng hoặc chủ trọ"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tên phòng, địa chỉ, chủ trọ..."
                    maxLength={200}
                  />
                </label>
                <button className="button button-outline button-small">Tìm</button>
              </form>
            </div>
            {loading ? (
              <div className="admin-loading" role="status">
                Đang tải các tin đăng...
              </div>
            ) : rows.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Tin đăng</th>
                      <th>Chủ trọ</th>
                      <th>Giá / Diện tích</th>
                      <th>Trạng thái duyệt</th>
                      <th>Kiểm tra tự động</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((room) => (
                      <tr key={room.id}>
                        <td>
                          <div className="table-room">
                            <img src={room.image} alt="" />
                            <span>
                              <strong>{room.title}</strong>
                              <small>
                                {room.district} · Phiên bản {room.submissionVersion}
                              </small>
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong className="admin-owner-name">{room.owner}</strong>
                          <small className="admin-owner-email">{room.ownerEmail}</small>
                        </td>
                        <td>
                          <strong>{money(room.price)}</strong>
                          <small className="admin-table-small">
                            {room.area} m² · {room.type}
                          </small>
                        </td>
                        <td>
                          <ReviewBadge status={room.reviewStatus} />
                        </td>
                        <td>
                          <span
                            className={`admin-check-count ${room.checks.some((c) => c.level === 'warning') ? 'has-warning' : ''}`}
                          >
                            {room.checks.length
                              ? `${room.checks.length} dấu hiệu cần xem`
                              : 'Không có cảnh báo'}
                          </span>
                        </td>
                        <td>
                          <button className="text-button" onClick={() => setSelected(room.id)}>
                            {room.reviewStatus === 'pending' ? 'Xem và duyệt' : 'Xem chi tiết'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={<ClipboardCheck size={28} />}
                title="Không có tin trong danh sách này"
                text="Các tin tương ứng sẽ xuất hiện khi chủ trọ gửi hoặc khi bạn đổi bộ lọc."
              />
            )}
            <div className="table-footer">
              <span>
                {total} tin · Trang {Math.min(page, pages)} / {pages}
              </span>
              <div className="admin-pagination">
                <button
                  className="icon-button"
                  aria-label="Trang trước"
                  disabled={loading || page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  className="icon-button"
                  aria-label="Trang sau"
                  disabled={loading || page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </section>
        </main>
        <footer className="site-footer">
          <span>Trọ Vui · Không gian quản trị</span>
          <span>Lịch sử rõ ràng, quyết định có trách nhiệm</span>
        </footer>
      </div>
      {selected !== null && (
        <AdminReviewDialog
          id={selected}
          onClose={() => setSelected(null)}
          onDone={async () => {
            await load();
            setMessage('Đã lưu quyết định kiểm duyệt và lịch sử xử lý.');
          }}
        />
      )}
      {message && (
        <div className="toast" role="status">
          {message}
          <button aria-label="Đóng thông báo" onClick={() => setMessage('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function AdminReviewDialog({
  id,
  onClose,
  onDone,
}: {
  id: number;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [room, setRoom] = useState<AdminRoomDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<'approved' | 'rejected' | 'hidden'>('approved');
  const [reason, setReason] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const value = await api.admin.room(id);
      setRoom(value);
      setAction(value.reviewStatus === 'approved' ? 'hidden' : 'approved');
      setReason('');
    } catch (error) {
      setError(errorText(error));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <Modal wide title="Xem xét tin đăng" onClose={onClose}>
      {loading ? (
        <p className="subtle">Đang tải nội dung mới nhất...</p>
      ) : (
        room && (
          <>
            <img className="detail-hero-image" src={room.image} alt={room.title} />
            <div className="admin-detail-heading">
              <div>
                <h2>{room.title}</h2>
                <p>
                  {room.address}, {room.district}
                </p>
              </div>
              <ReviewBadge status={room.reviewStatus} />
            </div>
            <div className="detail-price-row">
              <strong>
                {money(room.price)}
                <small> / tháng</small>
              </strong>
              <span>
                {room.area} m² · {room.type}
              </span>
              <StatusBadge status={room.status} />
            </div>
            <div className="admin-owner-card">
              <span className="avatar">{room.owner.slice(0, 1)}</span>
              <div>
                <strong>{room.owner}</strong>
                <small>{room.ownerEmail}</small>
              </div>
              <span>Phiên bản {room.submissionVersion}</span>
            </div>
            <section className="detail-section">
              <h3>Nội dung chủ trọ cung cấp</h3>
              <p>{room.description}</p>
              <div className="detail-amenities">
                {room.amenities.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </section>
            <ReviewChecks checks={room.checks} />
            {room.reviewNote && (
              <div className="review-reason">
                <strong>Phản hồi gần nhất</strong>
                <p>{room.reviewNote}</p>
              </div>
            )}
            {['pending', 'approved'].includes(room.reviewStatus) && (
              <form
                className="admin-decision form-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError('');
                  try {
                    await api.admin.review(room.id, action, reason.trim(), room.submissionVersion);
                    await onDone();
                    onClose();
                  } catch (error) {
                    setError(errorText(error));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <h3>Quyết định kiểm duyệt</h3>
                {room.reviewStatus === 'pending' ? (
                  <fieldset className="admin-decision-choices">
                    <legend className="sr-only">Hành động</legend>
                    <label className={action === 'approved' ? 'selected' : ''}>
                      <input
                        type="radio"
                        name="action"
                        value="approved"
                        checked={action === 'approved'}
                        onChange={() => setAction('approved')}
                      />
                      <CheckCircle2 size={18} />
                      <span>Chấp thuận tin</span>
                    </label>
                    <label className={action === 'rejected' ? 'selected reject-choice' : ''}>
                      <input
                        type="radio"
                        name="action"
                        value="rejected"
                        checked={action === 'rejected'}
                        onChange={() => setAction('rejected')}
                      />
                      <X size={18} />
                      <span>Từ chối tin</span>
                    </label>
                  </fieldset>
                ) : (
                  <p className="info-box">
                    Tin đang được duyệt. Bạn có thể ẩn tin nếu phát hiện vấn đề; lịch sử và hợp đồng
                    được giữ lại.
                  </p>
                )}
                <label className="field">
                  {action === 'approved'
                    ? 'Ghi chú (không bắt buộc)'
                    : 'Lý do gửi cho chủ trọ (bắt buộc)'}
                  <textarea
                    aria-label="Lý do kiểm duyệt"
                    required={action !== 'approved'}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={
                      action === 'approved'
                        ? 'Ghi chú về nội dung đã kiểm tra...'
                        : 'Mô tả rõ vấn đề để chủ trọ điều chỉnh...'
                    }
                  />
                </label>
                <button
                  className={`button ${action === 'approved' ? 'button-primary' : 'admin-button-danger'}`}
                  disabled={busy || (action !== 'approved' && !reason.trim())}
                >
                  {busy
                    ? 'Đang lưu...'
                    : action === 'approved'
                      ? 'Duyệt và cho phép công khai'
                      : action === 'rejected'
                        ? 'Xác nhận từ chối'
                        : 'Ẩn tin đăng'}
                </button>
                <p className="subtle">
                  Quyết định áp dụng cho phiên bản đang hiển thị. Nếu chủ trọ sửa tin trong lúc xem,
                  hệ thống sẽ yêu cầu bạn tải lại.
                </p>
              </form>
            )}
            <ReviewHistory events={room.history} />
          </>
        )
      )}
      {error && (
        <div className="form-error" role="alert">
          {error}
          <button
            className="text-button admin-reload-detail"
            disabled={busy}
            onClick={() => void load()}
          >
            Tải lại tin
          </button>
        </div>
      )}
    </Modal>
  );
}
