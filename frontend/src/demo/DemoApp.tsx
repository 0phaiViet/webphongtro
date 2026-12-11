import { RoomEditor } from '../features/rooms/components/RoomEditor';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FileText,
  Heart,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Brand, Modal } from '../shared/components/ui';
import { InvoiceDetail, InvoiceEditor, RoomDetail } from './components/dialogs';
import { initialInvoices, initialRooms, tenants } from './data/mock';
import { invoiceTotal, money, useStoredState } from '../shared/lib/utils';
import Discover from '../features/rooms/pages/DiscoverPage';
import Chat from './pages/Chat';
import { Invoices, Overview, Rental, Rooms, Tenants } from './pages/Management';
import type { Invoice, Page, Role, Room } from '../shared/types/models';

type NavItem = { page: Page; label: string; icon: LucideIcon };
const tenantNav: NavItem[] = [
  { page: 'discover', label: 'Khám phá phòng', icon: Search },
  { page: 'saved', label: 'Phòng đã lưu', icon: Heart },
  { page: 'rental', label: 'Phòng đang thuê', icon: House },
];
const landlordNav: NavItem[] = [
  { page: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { page: 'rooms', label: 'Quản lý phòng', icon: Building2 },
  { page: 'tenants', label: 'Người thuê & hợp đồng', icon: Users },
  { page: 'invoices', label: 'Hóa đơn & thu tiền', icon: FileText },
];
const titles: Record<Page, string> = {
  discover: 'Khám phá phòng',
  saved: 'Phòng đã lưu',
  rental: 'Phòng đang thuê',
  chat: 'Trợ lý Trọ Vui AI',
  overview: 'Tổng quan',
  rooms: 'Quản lý phòng',
  tenants: 'Người thuê & hợp đồng',
  invoices: 'Hóa đơn & thu tiền',
};

function validPage(hash: string, role: Role): Page {
  const page = hash.replace('#', '') as Page;
  return [
    ...(role === 'tenant' ? tenantNav : landlordNav).map((item) => item.page),
    'chat',
  ].includes(page)
    ? page
    : role === 'tenant'
      ? 'discover'
      : 'overview';
}

export default function DemoApp() {
  const [role, setRole] = useStoredState<Role>('trovui-role-v1', 'tenant');
  const [page, setPage] = useState<Page>(() => validPage(location.hash, role));
  const [rooms, setRooms] = useStoredState<Room[]>('trovui-rooms-v1', initialRooms);
  const [saved, setSaved] = useStoredState<number[]>('trovui-saved-v1', []);
  const [invoices, setInvoices] = useStoredState<Invoice[]>('trovui-invoices-v1', initialInvoices);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [notificationRead, setNotificationRead] = useStoredState<boolean>(
    'trovui-notifications-read-v1',
    false,
  );
  const [help, setHelp] = useState(false);
  const [profile, setProfile] = useState(false);
  const [detailRoom, setDetailRoom] = useState<Room | null>(null);
  const [editingRoom, setEditingRoom] = useState<Room | 'new' | null>(null);
  const [newInvoice, setNewInvoice] = useState(false);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notificationRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handler = () => {
      setPage(validPage(location.hash, role));
      setSidebarOpen(false);
      setNotifications(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, [role]);
  useEffect(() => {
    document.title = `${titles[page]} · Trọ Vui`;
  }, [page]);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (!notifications) return;
    const close = (e: MouseEvent) => {
      if (!notificationRef.current?.contains(e.target as Node)) setNotifications(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifications(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [notifications]);
  useEffect(() => {
    if (!sidebarOpen) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = sidebarRef.current?.querySelector<HTMLElement>('button');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        navRef.current?.focus();
      }
      if (e.key === 'Tab') {
        const elements = sidebarRef.current?.querySelectorAll<HTMLElement>('button, select');
        if (!elements?.length) return;
        if (e.shiftKey && document.activeElement === elements[0]) {
          e.preventDefault();
          elements[elements.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === elements[elements.length - 1]) {
          e.preventDefault();
          elements[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [sidebarOpen]);

  function navigate(next: Page) {
    setPage(next);
    location.hash = next;
    setSidebarOpen(false);
    setNotifications(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function changeRole(next: Role) {
    setRole(next);
    const nextPage = next === 'tenant' ? 'discover' : 'overview';
    setPage(nextPage);
    location.hash = nextPage;
    setSidebarOpen(false);
    setNotifications(false);
  }
  function notify(message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(''), 5000);
  }
  function toggleSave(id: number) {
    setSaved((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  }

  const detailInvoice = invoices.find((item) => item.id === detailInvoiceId);
  const tenant = tenants.find((item) => item.id === tenantId);
  const unpaid = invoices.filter(
    (item) =>
      item.status === 'unpaid' && (role === 'landlord' || item.tenant === 'Nguyễn Minh Anh'),
  );
  const nav = role === 'tenant' ? tenantNav : landlordNav;
  const managementProps = {
    rooms,
    invoices,
    onNavigate: navigate,
    onAddRoom: () => setEditingRoom('new'),
    onEditRoom: (room: Room) => setEditingRoom(room),
    onAddInvoice: () => setNewInvoice(true),
    onInvoice: (invoice: Invoice) => setDetailInvoiceId(invoice.id),
    onTenant: (id: number) => setTenantId(id),
  };

  return (
    <div className="app-shell">
      <a
        href="#main-content"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Đi đến nội dung chính
      </a>
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
      <aside
        ref={sidebarRef}
        className={`sidebar ${sidebarOpen ? 'is-open' : ''}`}
        aria-label="Thanh điều hướng"
      >
        <div className="sidebar-brand">
          <button
            aria-label="Trọ Vui — Trang chủ"
            onClick={() => navigate(role === 'tenant' ? 'discover' : 'overview')}
          >
            <Brand />
          </button>
          <button
            className="icon-button sidebar-close"
            aria-label="Đóng menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={21} />
          </button>
        </div>
        <div className="workspace-selector">
          <span className="workspace-icon">
            {role === 'tenant' ? <House size={19} /> : <Building2 size={19} />}
          </span>
          <label>
            <small>BẠN ĐANG LÀ</small>
            <select
              value={role}
              onChange={(e) => changeRole(e.target.value as Role)}
              aria-label="Chuyển vai trò sử dụng"
            >
              <option value="tenant">Người thuê trọ</option>
              <option value="landlord">Chủ nhà trọ</option>
            </select>
          </label>
          <ChevronDown size={14} />
        </div>
        <span className="nav-section-label">KHÔNG GIAN CỦA BẠN</span>
        <nav className="primary-nav">
          {nav.map((item) => (
            <button
              className={`nav-item ${page === item.page ? 'active' : ''}`}
              key={item.page}
              aria-current={page === item.page ? 'page' : undefined}
              onClick={() => navigate(item.page)}
            >
              <item.icon size={19} strokeWidth={1.65} />
              <span>{item.label}</span>
              {item.page === 'saved' && saved.length > 0 && (
                <span className="nav-badge">{saved.length}</span>
              )}
              {item.page === 'invoices' && unpaid.length > 0 && (
                <span className="nav-badge">{unpaid.length}</span>
              )}
              {page === item.page && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <span className="nav-section-label ai-nav-label">THÊM MỘT NGƯỜI ĐỒNG HÀNH</span>
        <button
          className={`nav-item ai-nav ${page === 'chat' ? 'active' : ''}`}
          onClick={() => navigate('chat')}
          aria-current={page === 'chat' ? 'page' : undefined}
        >
          <Sparkles size={19} strokeWidth={1.6} />
          <span>Trợ lý Trọ Vui</span>
          <span className="ai-badge">AI</span>
        </button>
        <div className="sidebar-bottom">
          <div className="sidebar-ai-card">
            <span className="sidebar-sparkle">✳</span>
            <span className="small-star">✦</span>
            <h3>
              {role === 'tenant' ? (
                <>
                  Phòng hợp gu,
                  <br />
                  cứ để AI lo.
                </>
              ) : (
                <>
                  Quản lý nhẹ tênh,
                  <br />
                  có AI bên cạnh.
                </>
              )}
            </h3>
            <p>
              {role === 'tenant'
                ? 'Kể về căn phòng bạn mơ ước. Mình sẽ cùng bạn tìm.'
                : 'Hỏi nhanh về phòng trọ và hóa đơn của bạn.'}
            </p>
            <button onClick={() => navigate('chat')}>
              Trò chuyện ngay
              <ArrowRight size={15} />
            </button>
          </div>
          <button
            className="sidebar-help"
            onClick={() => {
              setHelp(true);
              setSidebarOpen(false);
            }}
          >
            <CircleHelp size={17} />
            <span>Trung tâm trợ giúp</span>
            <ArrowUpRightIcon />
          </button>
          <button
            className="sidebar-profile"
            onClick={() => {
              setProfile(true);
              setSidebarOpen(false);
            }}
          >
            <span className="avatar profile-avatar">{role === 'tenant' ? 'MA' : 'VH'}</span>
            <span>
              <strong>{role === 'tenant' ? 'Minh Anh' : 'Văn Hoàng'}</strong>
              <small>{role === 'tenant' ? 'Tìm một chốn an yên' : 'Chủ nhà · An Nhiên'}</small>
            </span>
            <Settings2 size={17} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              ref={navRef}
              className="icon-button mobile-menu"
              aria-label="Mở menu điều hướng"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <span className="breadcrumb-home">
              <House size={15} />
              Trọ Vui
            </span>
            <ChevronRight size={13} />
            <span className="breadcrumb-current">{titles[page]}</span>
          </div>
          <div className="topbar-right">
            <span className="topbar-greeting">
              Chào {role === 'tenant' ? 'Minh Anh' : 'anh Hoàng'} <span className="wave">☀</span>
            </span>
            <button
              className="icon-button help-button"
              aria-label="Trợ giúp"
              onClick={() => setHelp(true)}
            >
              <CircleHelp size={19} />
            </button>
            <div ref={notificationRef} className="notification-container">
              <button
                className="icon-button notification-button"
                onClick={() => setNotifications((value) => !value)}
                aria-expanded={notifications}
                aria-label="Thông báo"
              >
                <Bell size={19} />
                {!notificationRead && unpaid.length > 0 && <i />}
              </button>
              {notifications && (
                <div className="notification-popover">
                  <div className="popover-heading">
                    <h3>Thông báo</h3>
                    <button
                      onClick={() => setNotificationRead(true)}
                      aria-label="Đánh dấu đã đọc tất cả"
                    >
                      <Check size={16} />
                    </button>
                  </div>
                  {unpaid.length > 0 ? (
                    unpaid.map((invoice) => (
                      <button
                        className="notification-item"
                        key={invoice.id}
                        onClick={() => {
                          setDetailInvoiceId(invoice.id);
                          setNotifications(false);
                          setNotificationRead(true);
                        }}
                      >
                        <span className="file-icon">
                          <FileText size={17} />
                        </span>
                        <span>
                          <strong>Hóa đơn đang chờ thanh toán</strong>
                          <small>
                            {invoice.room} · {money(invoiceTotal(invoice))}
                          </small>
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="subtle notification-empty">Bạn đã xem hết các thông báo.</p>
                  )}
                  <div className="popover-footer">Thông báo từ dữ liệu mẫu</div>
                </div>
              )}
            </div>
            <span className="topbar-divider" />
            <button
              className="avatar topbar-avatar"
              onClick={() => setProfile(true)}
              aria-label="Thông tin tài khoản"
            >
              {role === 'tenant' ? 'MA' : 'VH'}
            </button>
          </div>
        </header>
        <main
          id="main-content"
          className={`main-content ${page === 'chat' ? 'chat-page' : ''}`}
          tabIndex={-1}
        >
          {page === 'discover' && (
            <Discover
              rooms={rooms}
              saved={saved}
              onSave={toggleSave}
              onOpen={setDetailRoom}
              onChat={() => navigate('chat')}
            />
          )}
          {page === 'saved' && (
            <Discover
              savedOnly
              rooms={rooms}
              saved={saved}
              onSave={toggleSave}
              onOpen={setDetailRoom}
              onChat={() => navigate('chat')}
            />
          )}
          {page === 'rental' && (
            <Rental invoices={invoices} onInvoice={managementProps.onInvoice} notify={notify} />
          )}
          {page === 'chat' && (
            <Chat key={role} role={role} rooms={rooms} invoices={invoices} onOpen={setDetailRoom} />
          )}
          {page === 'overview' && <Overview {...managementProps} />}
          {page === 'rooms' && <Rooms {...managementProps} />}
          {page === 'tenants' && <Tenants {...managementProps} />}
          {page === 'invoices' && <Invoices {...managementProps} />}
        </main>
        <footer className="site-footer">
          <span>© 2026 Trọ Vui. Một chốn ở, vạn niềm vui.</span>
          <span>
            Được tạo với sự quan tâm <Heart size={11} />
            <span className="footer-dot">·</span>
            <button onClick={() => setHelp(true)}>Trợ giúp</button>
          </span>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          <span>{toast}</span>
          <button aria-label="Đóng thông báo" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {detailRoom && (
        <RoomDetail
          room={detailRoom}
          saved={saved.includes(detailRoom.id)}
          onSave={() => toggleSave(detailRoom.id)}
          onClose={() => setDetailRoom(null)}
          notify={notify}
        />
      )}
      {editingRoom && (
        <RoomEditor
          room={editingRoom === 'new' ? undefined : editingRoom}
          onClose={() => setEditingRoom(null)}
          onSubmit={(room) => {
            const nextCode = `P${String(
              Math.max(0, ...rooms.map((item) => Number(item.code?.slice(1) || 0))) + 1,
            ).padStart(3, '0')}`;
            const savedRoom = { ...room, code: room.code || nextCode };
            setRooms((previous) =>
              previous.some((item) => item.id === savedRoom.id)
                ? previous.map((item) => (item.id === savedRoom.id ? savedRoom : item))
                : [savedRoom, ...previous],
            );
            setEditingRoom(null);
            notify('Đã lưu thông tin phòng.');
          }}
        />
      )}
      {newInvoice && (
        <InvoiceEditor
          invoices={invoices}
          onClose={() => setNewInvoice(false)}
          onSubmit={(invoice) => {
            setInvoices((previous) => [invoice, ...previous]);
            setNewInvoice(false);
            notify('Đã tạo hóa đơn và tính tổng chi phí.');
          }}
        />
      )}
      {detailInvoice && (
        <InvoiceDetail
          invoice={detailInvoice}
          canMarkPaid={role === 'landlord'}
          onClose={() => setDetailInvoiceId(null)}
          onPaid={() => {
            setInvoices((previous) =>
              previous.map((item) =>
                item.id === detailInvoice.id ? { ...item, status: 'paid' } : item,
              ),
            );
            notify('Đã đánh dấu hóa đơn đã thu.');
          }}
          notify={notify}
        />
      )}
      {tenant && (
        <Modal title="Thông tin người thuê" onClose={() => setTenantId(null)}>
          <div className="profile-dialog">
            <span className={`avatar large-avatar ${tenant.color}`}>{tenant.initials}</span>
            <h2>{tenant.name}</h2>
            <p>{tenant.room} · Nhà An Nhiên</p>
          </div>
          <div className="rental-facts">
            <span>
              Hợp đồng<strong>HĐ-{tenant.id.toString().padStart(3, '0')}/2026</strong>
            </span>
            <span>
              Trạng thái<strong>Còn hiệu lực</strong>
            </span>
            <span>
              Ngày bắt đầu<strong>{tenant.start}</strong>
            </span>
            <span>
              Ngày kết thúc<strong>{tenant.end}</strong>
            </span>
          </div>
          <div className="info-box">
            <ShieldCheck size={19} />
            <p>
              Hồ sơ minh họa. Tài liệu hợp đồng và thông tin liên lạc thực tế sẽ được quản lý qua hệ
              thống.
            </p>
          </div>
          <button
            className="button button-primary w-full"
            onClick={() => {
              setTenantId(null);
              navigate('invoices');
            }}
          >
            Xem danh sách hóa đơn
            <ArrowRight size={16} />
          </button>
        </Modal>
      )}
      {help && (
        <Modal title="Chào mừng đến với Trọ Vui" onClose={() => setHelp(false)}>
          <div className="help-intro">
            <Brand />
            <p>Một chốn ở, vạn niềm vui.</p>
          </div>
          <p className="subtle">
            Trọ Vui giúp bạn tìm phòng phù hợp và quản lý việc thuê trọ thuận tiện hơn.
          </p>
          <div className="help-features">
            <div>
              <Search size={20} />
              <span>
                <strong>Với người thuê</strong>
                <p>
                  Tìm và lọc phòng, lưu yêu thích, xem phòng đang thuê, hóa đơn và ghi nhận yêu cầu
                  hỗ trợ.
                </p>
              </span>
            </div>
            <div>
              <Building2 size={20} />
              <span>
                <strong>Với chủ trọ</strong>
                <p>
                  Chọn vai trò ở thanh bên để đăng phòng, quản lý phòng, xem người thuê và tạo hóa
                  đơn điện nước.
                </p>
              </span>
            </div>
            <div>
              <Sparkles size={20} />
              <span>
                <strong>Trợ lý thông minh</strong>
                <p>Tra cứu thông tin và gợi ý phòng phù hợp theo nhu cầu của bạn.</p>
              </span>
            </div>
          </div>
          <div className="info-box">
            <ShieldCheck size={20} />
            <p>Đây là mã QR minh họa, không dùng để chuyển tiền.</p>
          </div>
          <button className="button button-primary w-full" onClick={() => setHelp(false)}>
            Bắt đầu khám phá
            <ArrowRight size={16} />
          </button>
        </Modal>
      )}
      {profile && (
        <Modal title="Không gian của bạn" onClose={() => setProfile(false)}>
          <div className="profile-dialog">
            <span className="avatar large-avatar">{role === 'tenant' ? 'MA' : 'VH'}</span>
            <h2>{role === 'tenant' ? 'Nguyễn Minh Anh' : 'Nguyễn Văn Hoàng'}</h2>
            <p>Thông tin tài khoản</p>
          </div>
          <label className="field">
            Trải nghiệm với vai trò
            <select
              value={role}
              onChange={(e) => {
                changeRole(e.target.value as Role);
                setProfile(false);
              }}
            >
              <option value="tenant">Người thuê trọ</option>
              <option value="landlord">Chủ nhà trọ</option>
            </select>
          </label>
          <div className="info-box">
            <CalendarDays size={19} />
            <p>
              Các màn hình sử dụng dữ liệu minh họa tháng 10/2026. Bạn có thể chuyển qua lại giữa
              hai vai trò để trải nghiệm.
            </p>
          </div>
          <button
            className="button button-outline w-full"
            onClick={() => {
              setProfile(false);
              navigate(role === 'tenant' ? 'discover' : 'overview');
            }}
          >
            <LogOut size={16} />
            Về trang chính
          </button>
        </Modal>
      )}
    </div>
  );
}

function ArrowUpRightIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>
  );
}
