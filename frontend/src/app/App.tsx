import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  FileText,
  Heart,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { Brand, EmptyState, Modal, StatusBadge } from '../shared/components/ui';
import { NotificationBell } from '../shared/components/NotificationBell';
import { RoomEditor } from '../features/rooms/components/RoomEditor';
import Discover from '../features/rooms/pages/DiscoverPage';
import { money, monthLabel } from '../shared/lib/utils';
import type { Room, Role } from '../shared/types/models';
import { api, ApiError } from '../services/api';
import type { Appointment, Rental, ServerInvoice, Ticket, User } from '../services/api';
import {
  BankEditor,
  LiveInvoice,
  LiveInvoiceEditor,
  RentalEditor,
} from '../features/management/components/ManagementDialogs';
import { RentalContractDialog } from '../features/management/components/RentalContractDialog';
import LiveChat from '../features/chat/ChatPage';
import AdminApp from '../features/moderation/AdminApp';
import { OwnerReviewDialog, ReviewBadge } from '../features/moderation/components/ReviewInfo';
import '../styles/app.css';

type Page =
  | 'discover'
  | 'saved'
  | 'rental'
  | 'overview'
  | 'rooms'
  | 'tenants'
  | 'invoices'
  | 'chat'
  | 'profile'
  | 'bank'
  | 'requests';
const tenantNav = [
  { page: 'discover', label: 'Khám phá phòng', icon: Search },
  { page: 'saved', label: 'Phòng đã lưu', icon: Heart },
  { page: 'rental', label: 'Phòng đang thuê', icon: House },
  { page: 'invoices', label: 'Hóa đơn', icon: FileText },
  { page: 'requests', label: 'Lịch xem & hỗ trợ', icon: FileText },
  { page: 'chat', label: 'Trợ lý Trọ Vui', icon: Sparkles },
] as const;
const ownerNav = [
  { page: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { page: 'rooms', label: 'Quản lý phòng', icon: Building2 },
  { page: 'tenants', label: 'Người thuê & hợp đồng', icon: Users },
  { page: 'invoices', label: 'Hóa đơn & thu tiền', icon: FileText },
  { page: 'bank', label: 'Tài khoản ngân hàng', icon: Settings2 },
  { page: 'requests', label: 'Lịch xem & hỗ trợ', icon: House },
  { page: 'chat', label: 'Trợ lý Trọ Vui', icon: Sparkles },
] as const;
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Không thể xử lý yêu cầu.');

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [saved, setSaved] = useState<number[]>([]);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [invoices, setInvoices] = useState<ServerInvoice[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [page, setPage] = useState<Page>('discover');
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [editRoom, setEditRoom] = useState<Room | 'new' | null>(null);
  const [roomDetail, setRoomDetail] = useState<Room | null>(null);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [createInvoice, setCreateInvoice] = useState(false);
  const [createRental, setCreateRental] = useState(false);
  const [bank, setBank] = useState(false);
  const [endRental, setEndRental] = useState<Rental | null>(null);
  const [contractRental, setContractRental] = useState<Rental | null>(null);
  const [reviewRoom, setReviewRoom] = useState<Room | null>(null);
  useEffect(() => {
    let active = true;
    api.auth
      .me()
      .then((value) => {
        if (active) {
          setUser(value);
          setPage(value.role === 'landlord' ? 'overview' : 'discover');
        }
      })
      .catch((e) => {
        if (active && !(e instanceof ApiError && e.status === 401))
          setError('Chưa thể tải thông tin tài khoản. Vui lòng thử lại sau.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const refresh = useCallback(async () => {
    if (!user || user.role === 'admin') return;
    setLoading(true);
    try {
      const [publicRooms, managed, favorites, leases, bills, requests, visits] = await Promise.all([
        api.rooms.list(),
        user.role === 'landlord' ? api.rooms.mine() : Promise.resolve([]),
        user.role === 'tenant' ? api.favorites.list() : Promise.resolve([]),
        api.rentals.list(),
        api.invoices.list(),
        api.tickets.list(),
        api.appointments.list(),
      ]);
      setRooms([...new Map([...publicRooms, ...managed].map((room) => [room.id, room])).values()]);
      setSaved(favorites);
      setRentals(leases);
      setInvoices(bills);
      setTickets(requests);
      setAppointments(visits);
      setError('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setUser(null);
      setError(errorText(e));
      throw e;
    } finally {
      setLoading(false);
    }
  }, [user]);
  useEffect(() => {
    if (user) void refresh().catch(() => {});
  }, [user, refresh]);
  useEffect(() => {
    const handler = () => {
      setPage((current) => {
        const candidate = location.hash.slice(1);
        const nav = user?.role === 'landlord' ? ownerNav : tenantNav;
        return candidate === 'profile' || nav.some((n) => n.page === candidate && n.page !== 'bank')
          ? (candidate as Page)
          : current;
      });
      setMenu(false);
    };
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, [user]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  function navigate(next: Page) {
    setPage(next);
    location.hash = next;
    setMenu(false);
    window.scrollTo({ top: 0 });
  }
  async function action(work: () => Promise<unknown>, success: string) {
    try {
      await work();
      await refresh();
      setMessage(success);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }
  if (checking)
    return (
      <div className="loading-screen">
        <Brand />
        <p>Đang kết nối Trọ Vui...</p>
      </div>
    );
  if (!user)
    return (
      <AuthScreen
        error={error}
        onLogin={(value) => {
          setUser(value);
          setError('');
          setPage(value.role === 'landlord' ? 'overview' : 'discover');
          location.hash = value.role === 'landlord' ? 'overview' : 'discover';
        }}
      />
    );
  if (user.role === 'admin')
    return (
      <AdminApp
        user={user}
        onLogout={async () => {
          await api.auth.logout();
          setUser(null);
          setError('');
          setRooms([]);
          setInvoices([]);
          setRentals([]);
        }}
      />
    );
  const owner = user.role === 'landlord';
  const nav = owner ? ownerNav : tenantNav;
  const managed = rooms.filter((r) => r.ownerManaged);
  const contractsAwaitingSignature = rentals.filter((r) =>
    ['pending_landlord', 'pending_tenant'].includes(r.contractStatus),
  );
  const activeRentalsWithoutPendingContract = rentals.filter(
    (r) =>
      r.status === 'active' && !['pending_landlord', 'pending_tenant'].includes(r.contractStatus),
  );
  const bill = invoices.find((i) => i.id === invoiceId);
  const currentMonth = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  const currentInvoices = invoices.filter((i) => i.month === currentMonth);
  const paid = currentInvoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total, 0);
  const unpaid = currentInvoices
    .filter((i) => i.status !== 'paid')
    .reduce((s, i) => s + i.total, 0);
  return (
    <div className="app-shell live-app">
      {menu && <div className="sidebar-overlay" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? 'is-open' : ''}`}>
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
        <span className="nav-section-label">KHÔNG GIAN CỦA BẠN</span>
        <nav className="primary-nav">
          {nav.map((item) => (
            <button
              key={item.page}
              className={`nav-item ${page === item.page || (item.page === 'bank' && bank) ? 'active' : ''}`}
              aria-current={
                page === item.page || (item.page === 'bank' && bank) ? 'page' : undefined
              }
              onClick={() =>
                item.page === 'bank' ? (setBank(true), setMenu(false)) : navigate(item.page)
              }
            >
              <item.icon size={19} />
              <span>{item.label}</span>
              {item.page === 'saved' && saved.length > 0 && (
                <span className="nav-badge">{saved.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-account">
            <button className="sidebar-profile" onClick={() => navigate('profile')}>
              <span className="avatar">
                {user.name
                  .split(' ')
                  .slice(-2)
                  .map((s) => s[0])
                  .join('')}
              </span>
              <span>
                <strong>{user.name}</strong>
                <small>{owner ? 'Chủ trọ' : 'Người thuê'}</small>
              </span>
            </button>
            <button
              className="account-logout"
              aria-label="Đăng xuất"
              title="Đăng xuất"
              onClick={async () => {
                try {
                  await api.auth.logout();
                  setUser(null);
                  setRooms([]);
                  setInvoices([]);
                  setRentals([]);
                  setError('');
                } catch (e) {
                  setError(errorText(e));
                }
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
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
            <House size={16} />
            <span className="breadcrumb-current">
              {page === 'profile' ? 'Trang cá nhân' : nav.find((n) => n.page === page)?.label}
            </span>
          </div>
          <div className="topbar-right">
            <NotificationBell
              onNavigate={(targetPage) => {
                if (targetPage === 'profile' || nav.some((item) => item.page === targetPage))
                  navigate(targetPage as Page);
              }}
            />
          </div>
        </header>
        <main className="main-content">
          <div aria-live="polite">
            {error && (
              <div className="live-error" role="alert">
                <span>{error}</span>
                <button aria-label="Đóng lỗi" onClick={() => setError('')}>
                  <X size={17} />
                </button>
              </div>
            )}
            {loading && <p className="subtle live-loading">Đang tải dữ liệu...</p>}
          </div>
          {page === 'profile' && <ProfilePage user={user} onSaved={setUser} />}
          {(page === 'discover' || page === 'saved') && (
            <Discover
              savedOnly={page === 'saved'}
              rooms={rooms}
              saved={saved}
              onOpen={setRoomDetail}
              onSave={(id) =>
                void action(
                  () => api.favorites.set(id, !saved.includes(id)),
                  'Đã cập nhật danh sách yêu thích.',
                )
              }
              onChat={() => navigate('chat')}
            />
          )}
          {page === 'overview' && (
            <>
              <Intro
                title={`Chào ${user.name.split(' ').at(-1)}, một ngày thật vui.`}
                text={`Tình hình nhà trọ của bạn · ${monthLabel(currentMonth)}`}
                action={
                  <button className="button button-primary" onClick={() => setEditRoom('new')}>
                    <Plus size={16} />
                    Đăng phòng
                  </button>
                }
              />
              <section className="owner-welcome">
                <div>
                  <span className="hero-label">KHÔNG GIAN QUẢN LÝ CỦA BẠN</span>
                  <h2>
                    Nhà trọ gọn gàng.
                    <br />
                    Chủ nhà thảnh thơi.
                  </h2>
                  <p>Quản lý phòng, hợp đồng và hóa đơn trong cùng một nơi.</p>
                  <button className="button button-primary" onClick={() => setCreateInvoice(true)}>
                    Tạo hóa đơn tháng
                    <FileText size={16} />
                  </button>
                </div>
                <div className="owner-house-art">
                  <House size={115} strokeWidth={1} />
                </div>
              </section>
              <div className="stat-grid">
                {[
                  ['Tổng số phòng', managed.length],
                  ['Đang thuê', managed.filter((r) => r.status === 'occupied').length],
                  ['Đã thu trong tháng', money(paid)],
                  ['Chờ thu trong tháng', money(unpaid)],
                ].map(([label, value]) => (
                  <div className="stat-card" key={label}>
                    <span className="subtle">{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Hóa đơn đang chờ</h2>
                  <button className="text-button" onClick={() => navigate('invoices')}>
                    Xem tất cả
                  </button>
                </div>
                <Bills
                  invoices={invoices.filter((i) => i.status !== 'paid')}
                  onOpen={(i) => setInvoiceId(i.id)}
                />
              </section>
            </>
          )}
          {page === 'rooms' && (
            <>
              <Intro
                title="Phòng trọ của bạn."
                text="Tin hợp lệ được duyệt tự động. Tin có cảnh báo sẽ chờ quản trị viên xem xét."
                action={
                  <button className="button button-primary" onClick={() => setEditRoom('new')}>
                    <Plus size={16} />
                    Đăng phòng mới
                  </button>
                }
              />
              <section className="panel">
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Phòng</th>
                        <th>Giá thuê</th>
                        <th>Diện tích</th>
                        <th>Trạng thái phòng</th>
                        <th>Kiểm duyệt tin</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {managed.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <div className="table-room">
                              <img src={r.image} alt="" />
                              <div>
                                <strong>{r.title}</strong>
                                <small>
                                  Mã phòng: {r.code || `P${String(r.id).padStart(3, '0')}`}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>{money(r.price)}</td>
                          <td>{r.area} m²</td>
                          <td>
                            <StatusBadge status={r.status} />
                          </td>
                          <td>
                            <button
                              className="owner-review-button"
                              onClick={() => setReviewRoom(r)}
                              aria-label={`Xem kiểm duyệt: ${r.title}`}
                            >
                              <ReviewBadge status={r.reviewStatus} />
                              <small>Xem phản hồi và lịch sử</small>
                            </button>
                          </td>
                          <td>
                            <button className="text-button" onClick={() => setEditRoom(r)}>
                              Chỉnh sửa
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!managed.length && (
                  <EmptyState
                    icon={<Building2 size={25} />}
                    title="Chưa có phòng"
                    text="Đăng phòng đầu tiên để bắt đầu quản lý."
                  />
                )}
              </section>
            </>
          )}
          {page === 'tenants' && (
            <>
              <Intro
                title="Người thuê & hợp đồng."
                text="Tra cứu người thuê theo email, tạo và kết thúc hợp đồng."
                action={
                  <button className="button button-primary" onClick={() => setCreateRental(true)}>
                    <Plus size={16} />
                    Tạo hợp đồng
                  </button>
                }
              />
              <section className="panel">
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Người thuê</th>
                        <th>Phòng</th>
                        <th>Thời hạn</th>
                        <th>Giá thuê</th>
                        <th>Trạng thái</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rentals.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.tenant}</strong>
                            <p className="small-text">{r.tenantEmail}</p>
                          </td>
                          <td>{r.room}</td>
                          <td>
                            {r.startDate} → {r.endDate}
                          </td>
                          <td>{money(r.rent)}</td>
                          <td>
                            {r.contractStatus === 'pending_landlord'
                              ? 'Chờ chủ trọ ký'
                              : r.contractStatus === 'pending_tenant'
                                ? 'Chờ người thuê ký'
                                : r.contractStatus === 'signed'
                                  ? r.status === 'active'
                                    ? 'Đang hiệu lực'
                                    : 'Đã kết thúc'
                                  : r.status === 'active'
                                    ? 'Đang hiệu lực · chưa tạo bản điện tử'
                                    : 'Đã kết thúc'}
                          </td>
                          <td>
                            <div className="contract-table-actions">
                              {(r.status === 'active' || r.contractStatus !== 'legacy') && (
                                <button
                                  className="text-button"
                                  onClick={() => setContractRental(r)}
                                >
                                  {r.contractStatus === 'legacy'
                                    ? 'Tạo hợp đồng điện tử'
                                    : 'Xem hợp đồng'}
                                </button>
                              )}
                              {r.status === 'active' && (
                                <button className="text-button" onClick={() => setEndRental(r)}>
                                  Kết thúc
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!rentals.length && (
                  <EmptyState
                    icon={<Users size={25} />}
                    title="Chưa có hợp đồng"
                    text="Người thuê cần đăng ký tài khoản trước khi được thêm vào hợp đồng."
                  />
                )}
              </section>
            </>
          )}
          {page === 'invoices' && (
            <>
              <Intro
                title={owner ? 'Hóa đơn & thu tiền.' : 'Hóa đơn của bạn.'}
                text={
                  owner
                    ? 'Chi phí được tính từ đơn giá trong hợp đồng. Thanh toán được chủ trọ đối chiếu thủ công.'
                    : 'Theo dõi chi phí thuê phòng và tình trạng thanh toán.'
                }
                action={
                  owner ? (
                    <button
                      className="button button-primary"
                      onClick={() => setCreateInvoice(true)}
                    >
                      <Plus size={16} />
                      Tạo hóa đơn
                    </button>
                  ) : undefined
                }
              />
              <section className="panel">
                <Bills invoices={invoices} onOpen={(i) => setInvoiceId(i.id)} />
              </section>
            </>
          )}
          {page === 'rental' && (
            <>
              <Intro
                title="Phòng đang thuê."
                text="Thông tin hợp đồng và đơn giá thuê phòng của bạn."
              />
              {contractsAwaitingSignature.length > 0 && (
                <section className="panel contract-pending-panel">
                  <div className="panel-heading">
                    <h2>Hợp đồng điện tử cần xác nhận</h2>
                  </div>
                  {contractsAwaitingSignature.map((r) => (
                    <div className="contract-pending-row" key={r.id}>
                      <div>
                        <strong>{r.room}</strong>
                        <p>
                          {r.contractStatus === 'pending_tenant'
                            ? 'Chủ trọ đã ký. Hợp đồng đang chờ bạn xác nhận.'
                            : 'Hợp đồng đang chờ chủ trọ ký trước.'}
                        </p>
                      </div>
                      <button
                        className="button button-primary"
                        onClick={() => setContractRental(r)}
                      >
                        Xem hợp đồng
                      </button>
                    </div>
                  ))}
                </section>
              )}
              {activeRentalsWithoutPendingContract.map((r) => (
                <section className="panel live-rental" key={r.id}>
                  <img src={r.image} alt={r.room} />
                  <div>
                    <StatusBadge status="occupied" />
                    <h2>{r.room}</h2>
                    <p className="subtle">
                      {r.address}, {r.district}
                    </p>
                    {r.mapUrl && (
                      <a
                        className="button button-outline map-directions-button"
                        href={r.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Mở vị trí trên Google Maps
                      </a>
                    )}
                    <div className="rental-facts">
                      <span>
                        Tiền thuê<strong>{money(r.rent)} / tháng</strong>
                      </span>
                      <span>
                        Tiền cọc<strong>{money(r.deposit)}</strong>
                      </span>
                      <span>
                        Thời hạn
                        <strong>
                          {r.startDate} → {r.endDate}
                        </strong>
                      </span>
                      <span>
                        Dịch vụ<strong>{money(r.service)} / tháng</strong>
                      </span>
                      <span>
                        Chủ trọ
                        <strong>{r.owner}</strong>
                        <strong>
                          {r.ownerPhone ? (
                            <a href={`tel:${r.ownerPhone}`}>SĐT: {r.ownerPhone}</a>
                          ) : (
                            'Chưa cung cấp số điện thoại'
                          )}
                        </strong>
                      </span>
                      <span>
                        Điện / nước
                        <strong>
                          {money(r.electricityRate)} / kWh · {money(r.waterRate)} / m³
                        </strong>
                      </span>
                    </div>
                    <button
                      className="button button-outline"
                      onClick={() => setContractRental(r)}
                    >
                      <FileText size={16} />
                      Xem hợp đồng
                    </button>
                  </div>
                </section>
              ))}
              {!activeRentalsWithoutPendingContract.length &&
                !contractsAwaitingSignature.length && (
                  <EmptyState
                    icon={<House size={26} />}
                    title="Bạn chưa có phòng đang thuê"
                    text="Hợp đồng sẽ xuất hiện sau khi chủ trọ tạo hợp đồng với tài khoản của bạn."
                  />
                )}
            </>
          )}
          {page === 'requests' && (
            <>
              <Intro
                title="Lịch xem & hỗ trợ."
                text={
                  owner
                    ? 'Theo dõi lịch hẹn và yêu cầu từ người thuê.'
                    : 'Theo dõi lịch xem và gửi yêu cầu hỗ trợ cho chủ trọ.'
                }
              />
              <section className="panel">
                <div className="panel-heading">
                  <h2>Lịch xem phòng</h2>
                </div>
                {appointments.length ? (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Phòng</th>
                          <th>Người xem</th>
                          <th>Lịch hẹn</th>
                          <th>Trạng thái</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {appointments.map((a) => (
                          <tr key={a.id}>
                            <td>{a.room}</td>
                            <td>
                              {a.name}
                              <p>{a.phone}</p>
                            </td>
                            <td>
                              {a.date} · {a.time}
                            </td>
                            <td>
                              {a.status === 'pending'
                                ? 'Chờ xác nhận'
                                : a.status === 'confirmed'
                                  ? 'Đã xác nhận'
                                  : a.status === 'completed'
                                    ? 'Hoàn thành'
                                    : 'Đã hủy'}
                            </td>
                            <td>
                              {a.status !== 'cancelled' && a.status !== 'completed' && (
                                <div className="toolbar-actions">
                                  {owner && a.status === 'pending' && (
                                    <button
                                      className="text-button"
                                      onClick={() =>
                                        void action(
                                          () => api.appointments.update(a.id, 'confirmed'),
                                          'Đã xác nhận lịch hẹn.',
                                        )
                                      }
                                    >
                                      Xác nhận
                                    </button>
                                  )}
                                  {owner && a.status === 'confirmed' && (
                                    <button
                                      className="text-button"
                                      onClick={() =>
                                        void action(
                                          () => api.appointments.update(a.id, 'completed'),
                                          'Đã hoàn thành lịch xem phòng.',
                                        )
                                      }
                                    >
                                      Hoàn thành
                                    </button>
                                  )}
                                  <button
                                    className="text-button"
                                    onClick={() =>
                                      void action(
                                        () => api.appointments.update(a.id, 'cancelled'),
                                        'Đã hủy lịch hẹn.',
                                      )
                                    }
                                  >
                                    Hủy lịch
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="subtle">Chưa có lịch xem phòng.</p>
                )}
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Yêu cầu hỗ trợ</h2>
                </div>
                {tickets.map((t) => (
                  <div className="live-ticket" key={t.id}>
                    <div>
                      <strong>{t.title}</strong>
                      <p>{t.content}</p>
                      <small>
                        {t.room} ·{' '}
                        {t.status === 'open'
                          ? 'Chờ chủ trọ xác nhận'
                          : t.status === 'confirmed'
                            ? 'Đã xác nhận · đang xử lý'
                            : 'Đã xử lý'}
                      </small>
                    </div>
                    {owner && t.status === 'open' && (
                      <button
                        className="button button-outline"
                        onClick={() =>
                          void action(
                            () => api.tickets.confirm(t.id),
                            'Đã xác nhận tiếp nhận yêu cầu.',
                          )
                        }
                      >
                        Xác nhận
                      </button>
                    )}
                    {owner && t.status === 'confirmed' && (
                      <button
                        className="button button-outline"
                        onClick={() =>
                          void action(() => api.tickets.resolve(t.id), 'Đã xử lý yêu cầu.')
                        }
                      >
                        Đã xử lý
                      </button>
                    )}
                  </div>
                ))}
                {!tickets.length && <p className="subtle">Chưa có yêu cầu hỗ trợ.</p>}
                {!owner && rentals.some((r) => r.status === 'active') && (
                  <form
                    className="form-stack support-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const data = new FormData(form);
                      if (
                        await action(
                          () =>
                            api.tickets.create({
                              rentalId: Number(data.get('rentalId')),
                              title: String(data.get('title')),
                              content: String(data.get('content')),
                            }),
                          'Đã gửi yêu cầu đến chủ trọ.',
                        )
                      )
                        form.reset();
                    }}
                  >
                    <label className="field">
                      Phòng cần hỗ trợ
                      <select name="rentalId">
                        {rentals
                          .filter((r) => r.status === 'active')
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.room}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="field">
                      Vấn đề
                      <input name="title" required maxLength={100} />
                    </label>
                    <label className="field">
                      Mô tả
                      <textarea name="content" required maxLength={2000} />
                    </label>
                    <button className="button button-primary">Gửi yêu cầu hỗ trợ</button>
                  </form>
                )}
              </section>
            </>
          )}
          {page === 'chat' && <LiveChat rooms={rooms} onOpen={setRoomDetail} />}
        </main>
        <footer className="site-footer">
          <span>© 2026 Trọ Vui · Một chốn ở, vạn niềm vui.</span>
        </footer>
      </div>
      {message && (
        <div className="toast" role="status">
          {message}
          <button aria-label="Đóng thông báo" onClick={() => setMessage('')}>
            <X size={17} />
          </button>
        </div>
      )}
      {editRoom && (
        <RoomEditor
          live
          room={editRoom === 'new' ? undefined : editRoom}
          onClose={() => setEditRoom(null)}
          onSubmit={async (room) => {
            if (editRoom === 'new') await api.rooms.create(room);
            else await api.rooms.update(room.id, room);
            await refresh();
            setMessage(
              'Đã lưu phòng. Tin được kiểm tra tự động; xem kết quả tại cột Kiểm duyệt tin.',
            );
            setEditRoom(null);
          }}
        />
      )}
      {roomDetail && (
        <LiveRoom
          room={roomDetail}
          close={() => setRoomDetail(null)}
          onSuccess={async () => {
            await refresh();
            setMessage('Đã gửi lịch xem phòng đến chủ trọ.');
          }}
        />
      )}
      {reviewRoom && (
        <OwnerReviewDialog
          roomId={reviewRoom.id}
          title={reviewRoom.title}
          onClose={() => setReviewRoom(null)}
          onChange={refresh}
        />
      )}
      {contractRental && (
        <RentalContractDialog
          rental={contractRental}
          user={user}
          close={() => setContractRental(null)}
          refresh={refresh}
        />
      )}
      {bill && (
        <LiveInvoice
          invoice={bill}
          owner={owner}
          close={() => setInvoiceId(null)}
          refresh={refresh}
        />
      )}
      {createInvoice && (
        <LiveInvoiceEditor
          rentals={rentals}
          invoices={invoices}
          close={() => setCreateInvoice(false)}
          done={refresh}
        />
      )}
      {createRental && (
        <RentalEditor rooms={managed} close={() => setCreateRental(false)} done={refresh} />
      )}
      {bank && <BankEditor close={() => setBank(false)} />}
      {endRental && (
        <Modal title="Kết thúc hợp đồng" onClose={() => setEndRental(null)}>
          <p className="subtle">
            Kết thúc hợp đồng của {endRental.tenant} tại {endRental.room}? Phòng sẽ trở lại trạng
            thái còn trống; lịch sử hóa đơn vẫn được giữ.
          </p>
          <div className="modal-actions">
            <button className="button button-outline" onClick={() => setEndRental(null)}>
              Giữ hợp đồng
            </button>
            <button
              className="button button-primary"
              onClick={async () => {
                if (await action(() => api.rentals.end(endRental.id), 'Đã kết thúc hợp đồng.'))
                  setEndRental(null);
              }}
            >
              Xác nhận kết thúc
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ProfilePage({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const [profile, setProfile] = useState<User>(user);
  const [changePasswordPage, setChangePasswordPage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    api.auth
      .profile()
      .then((value) => {
        if (active) setProfile(value);
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      });
    return () => {
      active = false;
    };
  }, []);
  if (changePasswordPage)
    return (
      <section className="profile-page">
        <div className="page-intro">
          <div>
            <span className="eyebrow">BẢO MẬT TÀI KHOẢN</span>
            <h1>Đổi mật khẩu</h1>
            <p>Cập nhật mật khẩu để bảo vệ tài khoản của bạn.</p>
          </div>
          <button className="button button-outline" onClick={() => setChangePasswordPage(false)}>
            Quay lại trang cá nhân
          </button>
        </div>
        <PasswordChangeForm />
      </section>
    );
  return (
    <section className="profile-page">
      <div className="page-intro">
        <div>
          <span className="eyebrow">TÀI KHOẢN CỦA BẠN</span>
          <h1>Trang cá nhân</h1>
          <p>Cập nhật thông tin để thuận tiện khi quản lý và liên hệ.</p>
        </div>
      </div>
      <form
        className="panel profile-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          setError('');
          setSaved(false);
          try {
            const result = await api.auth.updateProfile({
              name: String(data.get('name')).trim(),
              phone: String(data.get('phone')).trim(),
              birthDate: String(data.get('birthDate')) || null,
              gender: String(data.get('gender')) || null,
              hometown: String(data.get('hometown')).trim(),
            });
            setProfile(result);
            onSaved(result);
            setSaved(true);
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="profile-form-heading">
          <span className="avatar profile-avatar">
            {profile.name
              .split(' ')
              .slice(-2)
              .map((part) => part[0])
              .join('')}
          </span>
          <div>
            <h2>{profile.name}</h2>
            <p>{profile.role === 'landlord' ? 'Chủ trọ' : 'Người thuê'}</p>
          </div>
        </div>
        <div className="profile-fields">
          <label className="field">
            Họ và tên
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={profile.name}
              key={`name-${profile.name}`}
            />
          </label>
          <label className="field">
            Email
            <input type="email" value={profile.email} readOnly />
          </label>
          <label className="field">
            Ngày sinh
            <input
              type="date"
              name="birthDate"
              defaultValue={profile.birthDate || ''}
              key={`birth-${profile.birthDate}`}
            />
          </label>
          <label className="field">
            Giới tính
            <select
              name="gender"
              defaultValue={profile.gender || ''}
              key={`gender-${profile.gender}`}
            >
              <option value="">Chưa chọn</option>
              <option>Nam</option>
              <option>Nữ</option>
              <option>Khác</option>
            </select>
          </label>
          <label className="field">
            Số điện thoại
            <input
              name="phone"
              type="tel"
              maxLength={20}
              defaultValue={profile.phone || ''}
              key={`phone-${profile.phone}`}
            />
          </label>
          <label className="field">
            Quê quán
            <input
              name="hometown"
              maxLength={120}
              placeholder="Tỉnh / thành phố"
              defaultValue={profile.hometown || ''}
              key={`home-${profile.hometown}`}
            />
          </label>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="profile-saved" role="status">
            Đã lưu thông tin cá nhân.
          </p>
        )}
        <button className="button button-primary" disabled={busy}>
          {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </form>
      <button
        className="button button-outline password-open-button"
        onClick={() => setChangePasswordPage(true)}
      >
        Đổi mật khẩu
      </button>
    </section>
  );
}

function PasswordChangeForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="panel profile-form password-change-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        const currentPassword = String(form.get('currentPassword'));
        const newPassword = String(form.get('newPassword'));
        if (newPassword !== String(form.get('confirmPassword'))) {
          setError('Mật khẩu xác nhận chưa trùng khớp.');
          setSaved(false);
          return;
        }
        setBusy(true);
        setError('');
        setSaved(false);
        try {
          await api.auth.changePassword(currentPassword, newPassword);
          target.reset();
          setSaved(true);
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="password-section-heading">
        <div>
          <span className="eyebrow">BẢO MẬT</span>
          <h2>Đổi mật khẩu</h2>
        </div>
        <p className="subtle">Dùng mật khẩu mới dài ít nhất 10 ký tự.</p>
      </div>
      <div className="profile-fields">
        <label className="field">
          Mật khẩu hiện tại
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            maxLength={72}
            required
          />
        </label>
        <label className="field">
          Mật khẩu mới
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={72}
            required
          />
        </label>
        <label className="field">
          Nhập lại mật khẩu mới
          <input
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={72}
            required
          />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="profile-saved" role="status">
          Đã đổi mật khẩu thành công.
        </p>
      )}
      <button className="button button-primary" disabled={busy}>
        {busy ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
      </button>
    </form>
  );
}

function Intro({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="page-intro">
      <div>
        <div className="eyebrow">
          <span className="tiny-line" />
          TRỌ VUI · KHÔNG GIAN CỦA BẠN
        </div>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}
function Bills({
  invoices,
  onOpen,
}: {
  invoices: ServerInvoice[];
  onOpen: (i: ServerInvoice) => void;
}) {
  return invoices.length ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Phòng / Mã hóa đơn</th>
            <th>Người thuê</th>
            <th>Kỳ thu</th>
            <th>Tổng tiền</th>
            <th>Trạng thái</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {invoices.map((i) => (
            <tr key={i.id}>
              <td>
                <strong>{i.room}</strong>
                <p className="small-text">{i.id}</p>
              </td>
              <td>{i.tenant}</td>
              <td>{i.month}</td>
              <td>{money(i.total)}</td>
              <td>
                <StatusBadge status={i.status} />
              </td>
              <td>
                <button className="text-button" onClick={() => onOpen(i)}>
                  Xem chi tiết
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="subtle">Chưa có hóa đơn trong danh sách này.</p>
  );
}

function AuthScreen({
  onLogin,
  error: serverError,
}: {
  onLogin: (user: User) => void;
  error: string;
}) {
  const [register, setRegister] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [codeVerified, setCodeVerified] = useState(false);
  const [email, setEmail] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  return (
    <div className="auth-page">
      <div className="auth-story">
        <Brand />
        <div>
          <span className="hero-label">MỘT CHỐN Ở, VẠN NIỀM VUI</span>
          <h1>
            Chào một chốn ở.
            <br />
            Chào những
            <br />
            <em>khởi đầu mới.</em>
          </h1>
          <p>Tìm phòng phù hợp và quản lý cuộc sống thuê trọ của bạn ở cùng một nơi.</p>
        </div>
        <span className="subtle">Trọ Vui · Kết nối chủ nhà và người thuê</span>
      </div>
      <section className="auth-card">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <span className="eyebrow">CHÀO MỪNG BẠN</span>
        <h2>
          {forgot
            ? !codeSent
              ? 'Quên mật khẩu'
              : !codeVerified
                ? 'Nhập mã xác nhận'
                : 'Đặt mật khẩu mới'
            : register
              ? 'Bắt đầu cùng Trọ Vui'
              : 'Thật vui khi gặp lại bạn'}
        </h2>
        <p className="subtle">
          {forgot
            ? !codeSent
              ? 'Nhập email tài khoản để nhận mã xác nhận.'
              : !codeVerified
                ? `Nhập mã 6 số đã gửi đến ${resetEmail}.`
                : 'Mã đã được xác nhận. Tạo mật khẩu mới cho tài khoản.'
            : register
              ? 'Tạo tài khoản để tìm phòng hoặc quản lý nhà trọ.'
              : 'Đăng nhập để tiếp tục hành trình của bạn.'}
        </p>
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setError('');
            setNotice('');
            setPending(true);
            try {
              if (forgot) {
                if (!codeSent) {
                  const requestedEmail = String(data.get('email')).trim();
                  await api.auth.requestPasswordReset(requestedEmail);
                  setResetEmail(requestedEmail);
                  setCodeSent(true);
                  setNotice(
                    'Nếu email có tài khoản, mã xác nhận gồm 6 số đã được gửi. Mã có hiệu lực trong 10 phút.',
                  );
                } else if (!codeVerified) {
                  const code = String(data.get('code'));
                  await api.auth.verifyPasswordResetCode(resetEmail, code);
                  setResetCode(code);
                  setCodeVerified(true);
                  setNotice('Mã xác nhận chính xác. Bây giờ hãy tạo mật khẩu mới.');
                } else {
                  const password = String(data.get('newPassword'));
                  if (password !== String(data.get('confirmPassword')))
                    throw new Error('Mật khẩu xác nhận chưa trùng khớp.');
                  await api.auth.resetPassword(resetEmail, resetCode, password);
                  setForgot(false);
                  setCodeSent(false);
                  setCodeVerified(false);
                  setResetCode('');
                  setNotice('Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.');
                }
              } else if (register) {
                await api.auth.register({
                  name: String(data.get('name')),
                  email: String(data.get('email')),
                  password: String(data.get('password')),
                  role: String(data.get('role')) as Exclude<Role, 'admin'>,
                });
                setRegister(false);
                setNotice('Đăng ký thành công. Bạn có thể đăng nhập ngay.');
              } else {
                onLogin(
                  await api.auth.login(String(data.get('email')), String(data.get('password'))),
                );
              }
            } catch (error) {
              setError(errorText(error));
            } finally {
              setPending(false);
            }
          }}
        >
          {register && !forgot && (
            <>
              <label className="field">
                Họ tên
                <input name="name" autoComplete="name" required maxLength={100} />
              </label>
              <label className="field">
                Tôi muốn
                <select name="role">
                  <option value="tenant">Tìm phòng và thuê trọ</option>
                  <option value="landlord">Đăng phòng và quản lý nhà trọ</option>
                </select>
              </label>
            </>
          )}
          {(!forgot || !codeSent) && (
            <label className="field">
              Email
              <input
                name="email"
                autoComplete="email"
                type="email"
                required
                maxLength={190}
                placeholder="ban@example.com"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
              />
            </label>
          )}
          {forgot && codeSent && !codeVerified && (
            <label className="field">
              Mã xác nhận
              <input
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                value={resetCode}
                onChange={(event) => setResetCode(event.currentTarget.value)}
                placeholder="6 chữ số trong email"
              />
            </label>
          )}
          {forgot && codeVerified && (
            <>
              <label className="field">
                Mật khẩu mới
                <input
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  required
                  placeholder="Ít nhất 10 ký tự"
                />
              </label>
              <label className="field">
                Nhập lại mật khẩu mới
                <input
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  required
                />
              </label>
            </>
          )}
          {!forgot && (
            <label className="field">
              Mật khẩu
              <input
                name="password"
                type="password"
                autoComplete={register ? 'new-password' : 'current-password'}
                required
                minLength={register ? 10 : 1}
                maxLength={72}
                placeholder={register ? 'Ít nhất 10 ký tự' : 'Mật khẩu của bạn'}
              />
            </label>
          )}
          {(error || serverError) && (
            <p className="form-error" role="alert">
              {error || serverError}
            </p>
          )}
          {notice && (
            <div className="info-box" role="status">
              {notice}
            </div>
          )}
          <button disabled={pending} className="button button-primary">
            {pending
              ? 'Đang xử lý...'
              : forgot
                ? !codeSent
                  ? 'Gửi mã xác nhận'
                  : !codeVerified
                    ? 'Xác nhận mã'
                    : 'Đặt lại mật khẩu'
                : register
                  ? 'Tạo tài khoản'
                  : 'Đăng nhập'}
          </button>
        </form>
        {forgot ? (
          <>
            {codeSent && !codeVerified && (
              <p className="auth-switch">
                <button
                  type="button"
                  disabled={pending}
                  onClick={async () => {
                    setError('');
                    setNotice('');
                    setPending(true);
                    try {
                      await api.auth.requestPasswordReset(resetEmail);
                      setResetCode('');
                      setNotice(
                        'Nếu email có tài khoản, mã xác nhận mới đã được gửi. Mã mới có hiệu lực trong 10 phút.',
                      );
                    } catch (e) {
                      setError(errorText(e));
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  Gửi lại mã
                </button>
                <span> · </span>
                <button
                  type="button"
                  onClick={() => {
                    setCodeSent(false);
                    setError('');
                    setNotice('');
                  }}
                >
                  Đổi email
                </button>
              </p>
            )}
            <p className="auth-switch">
              <button
                type="button"
                onClick={() => {
                  setForgot(false);
                  setCodeSent(false);
                  setCodeVerified(false);
                  setResetCode('');
                  setError('');
                  setNotice('');
                }}
              >
                Quay lại đăng nhập
              </button>
            </p>
          </>
        ) : (
          <>
            <p className="auth-switch">
              {register ? 'Đã có tài khoản?' : 'Bạn chưa có tài khoản?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setRegister(!register);
                  setError('');
                  setNotice('');
                }}
              >
                {register ? 'Đăng nhập' : 'Đăng ký ngay'}
              </button>
            </p>
            {!register && (
              <p className="auth-switch">
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setForgot(true);
                    setError('');
                    setNotice('');
                  }}
                >
                  Quên mật khẩu?
                </button>
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function LiveRoom({
  room,
  close,
  onSuccess,
}: {
  room: Room;
  close: () => void;
  onSuccess: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [activeImage, setActiveImage] = useState(room.image);
  const [ownerContact, setOwnerContact] = useState<{ name: string; phone: string } | null>(null);
  useEffect(() => setActiveImage(room.image), [room.image]);
  useEffect(() => {
    let active = true;
    api.rooms
      .get(room.id)
      .then((details) => {
        if (active)
          setOwnerContact({ name: details.ownerName || '', phone: details.ownerPhone || '' });
      })
      .catch(() => {
        if (active) setOwnerContact({ name: '', phone: '' });
      });
    return () => {
      active = false;
    };
  }, [room.id]);
  return (
    <Modal wide title={room.title} onClose={close}>
      <img className="detail-hero-image" src={activeImage} alt={room.title} />
      {(room.images?.length || 0) > 1 && (
        <div className="detail-image-gallery" aria-label="Ảnh phòng">
          {room.images!.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              className={activeImage === photo.url ? 'selected' : ''}
              onClick={() => setActiveImage(photo.url)}
              aria-label={`Xem ảnh phòng ${index + 1}`}
              aria-pressed={activeImage === photo.url}
            >
              <img src={photo.url} alt={`Ảnh phòng ${index + 1}`} />
            </button>
          ))}
        </div>
      )}
      <div className="detail-price-row">
        <strong>
          {money(room.price)}
          <small> / tháng</small>
        </strong>
        <span>{room.area} m²</span>
        <span>{room.type}</span>
      </div>
      <p className="subtle">
        {room.address}, {room.district}
      </p>
      <div className="rental-facts room-owner-facts" aria-label="Thông tin chủ trọ">
        <span>
          Chủ trọ
          <strong>{ownerContact?.name || 'Chủ trọ'}</strong>
          <strong>
            {!ownerContact ? (
              'Đang tải thông tin liên hệ...'
            ) : ownerContact.phone ? (
              <a href={`tel:${ownerContact.phone}`}>SĐT: {ownerContact.phone}</a>
            ) : (
              'Chưa cung cấp số điện thoại'
            )}
          </strong>
        </span>
      </div>
      {room.mapUrl && (
        <a
          className="button button-outline map-directions-button"
          href={room.mapUrl}
          target="_blank"
          rel="noreferrer"
        >
          Mở vị trí trên Google Maps
        </a>
      )}
      <div className="detail-section">
        <h3>Về căn phòng</h3>
        <p>{room.description}</p>
      </div>
      <div className="detail-amenities">
        {room.amenities.map((a) => (
          <span key={a}>{a}</span>
        ))}
      </div>
      {room.status === 'available' && (
        <form
          className="form-stack schedule-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setPending(true);
            setError('');
            try {
              await api.appointments.create({
                roomId: room.id,
                name: String(data.get('name')),
                phone: String(data.get('phone')),
                date: String(data.get('date')),
                time: String(data.get('time')),
              });
              await onSuccess();
              close();
            } catch (error) {
              setError(errorText(error));
            } finally {
              setPending(false);
            }
          }}
        >
          <h3>Hẹn một buổi ghé thăm</h3>
          <div className="form-grid">
            <label className="field">
              Họ tên
              <input name="name" required maxLength={100} />
            </label>
            <label className="field">
              Số điện thoại
              <input
                name="phone"
                type="tel"
                required
                pattern="0[0-9]{9}"
                title="10 chữ số, bắt đầu bằng số 0"
              />
            </label>
            <label className="field">
              Ngày xem
              <input
                type="date"
                name="date"
                required
                min={new Date().toLocaleDateString('sv-SE')}
              />
            </label>
            <label className="field">
              Giờ xem
              <select name="time">
                {['09:00', '10:00', '14:00', '15:00', '16:00', '17:00'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button button-primary" disabled={pending}>
            {pending ? 'Đang gửi...' : 'Gửi lịch xem phòng'}
          </button>
        </form>
      )}
    </Modal>
  );
}
