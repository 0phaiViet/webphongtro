import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  Download,
  FileText,
  House,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { EmptyState, StatusBadge } from '../../shared/components/ui';
import { tenants } from '../data/mock';
import { invoiceTotal, money, monthLabel, useStoredState } from '../../shared/lib/utils';
import type { Invoice, Page, Room } from '../../shared/types/models';

interface ManagementProps {
  rooms: Room[];
  invoices: Invoice[];
  onNavigate: (page: Page) => void;
  onAddRoom: () => void;
  onEditRoom: (room: Room) => void;
  onAddInvoice: () => void;
  onInvoice: (invoice: Invoice) => void;
  onTenant: (id: number) => void;
}

function Intro({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow: string;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-intro">
      <div>
        <div className="eyebrow">
          <span className="tiny-line" />
          {eyebrow}
        </div>
        <h1>
          {title}
          <span className="green-text">.</span>
        </h1>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}

export function Overview({
  rooms,
  invoices,
  onNavigate,
  onAddRoom,
  onAddInvoice,
  onInvoice,
}: ManagementProps) {
  const managed = rooms.filter((room) => room.ownerManaged);
  const occupied = managed.filter((room) => room.status === 'occupied').length;
  const current = invoices.filter((item) => item.month === '2026-10');
  const paid = current
    .filter((item) => item.status === 'paid')
    .reduce((sum, item) => sum + invoiceTotal(item), 0);
  const unpaid = current.filter((item) => item.status === 'unpaid');
  const expected = current.reduce((sum, item) => sum + invoiceTotal(item), 0);
  return (
    <>
      <Intro
        eyebrow="KHÔNG GIAN QUẢN LÝ"
        title="Một ngày quản lý thật nhẹ nhàng"
        text="Chào anh Hoàng, đây là tình hình nhà trọ của anh trong tháng 10/2026."
        action={
          <span className="city-pill">
            <CalendarDays size={15} />
            Tháng 10, 2026
          </span>
        }
      />
      <section className="owner-welcome">
        <div>
          <span className="hero-label">NHÀ AN NHIÊN · BẢN MINH HỌA</span>
          <h2>
            Nhà trọ gọn gàng.
            <br />
            Chủ nhà thảnh thơi.
          </h2>
          <p>Thông tin phòng, người thuê và hóa đơn — tất cả ở một nơi.</p>
          <button className="button button-primary" onClick={onAddRoom}>
            <Plus size={16} />
            Đăng phòng mới
          </button>
        </div>
        <div className="owner-house-art" aria-hidden="true">
          <House size={120} strokeWidth={0.8} />
          <span className="art-leaf">✳</span>
          <span className="art-small-house">
            <Building2 size={62} strokeWidth={1} />
          </span>
        </div>
      </section>
      <div className="stat-grid">
        <Stat
          icon={<Building2 size={21} />}
          label="Tổng số phòng"
          value={String(managed.length).padStart(2, '0')}
          note={`${managed.filter((room) => room.status === 'available').length} phòng đang trống`}
        />
        <Stat
          icon={<Users size={21} />}
          label="Phòng đang thuê"
          value={String(occupied).padStart(2, '0')}
          note={`Tỷ lệ lấp đầy ${managed.length ? Math.round((occupied / managed.length) * 100) : 0}%`}
        />
        <Stat
          icon={<Wallet size={21} />}
          label="Đã thu trong tháng"
          value={money(paid)}
          note={`${current.filter((item) => item.status === 'paid').length} hóa đơn đã thanh toán`}
        />
        <Stat
          icon={<FileText size={21} />}
          label="Cần thu trong tháng"
          value={money(unpaid.reduce((sum, item) => sum + invoiceTotal(item), 0))}
          note={`${unpaid.length} hóa đơn chờ thanh toán`}
        />
      </div>
      <div className="overview-columns">
        <section className="panel">
          <div className="panel-heading">
            <h2>Tình hình thu tiền</h2>
            <span className="subtle">Tháng 10/2026</span>
          </div>
          <div className="revenue-total">
            <small>Tổng giá trị hóa đơn</small>
            <strong>{money(expected)}</strong>
          </div>
          <div
            className="collection-bar"
            role="img"
            aria-label={`Đã thu ${money(paid)} trên tổng ${money(expected)}`}
          >
            <span style={{ width: `${expected ? (paid / expected) * 100 : 0}%` }} />
          </div>
          <div className="collection-legend">
            <span>
              <i />
              Đã thu <b>{money(paid)}</b>
            </span>
            <span>
              <i />
              Chưa thu <b>{money(expected - paid)}</b>
            </span>
          </div>
          <div className="info-box">
            <ShieldCheck size={20} />
            <p>Tổng hợp tình hình thu tiền từ các hóa đơn.</p>
          </div>
        </section>
        <section className="panel quick-actions">
          <div className="panel-heading">
            <h2>Thao tác thường dùng</h2>
            <span className="soft-icon">
              <ArrowUpRight size={18} />
            </span>
          </div>
          <button onClick={onAddRoom}>
            <span className="action-icon">
              <Plus size={19} />
            </span>
            <span>
              <strong>Đăng phòng cho thuê</strong>
              <small>Thêm một không gian mới</small>
            </span>
            <ArrowRight size={17} />
          </button>
          <button onClick={onAddInvoice}>
            <span className="action-icon peach">
              <FileText size={19} />
            </span>
            <span>
              <strong>Tạo hóa đơn tháng</strong>
              <small>Tính tiền điện, nước và dịch vụ</small>
            </span>
            <ArrowRight size={17} />
          </button>
          <button onClick={() => onNavigate('chat')}>
            <span className="action-icon lavender">
              <CircleHelp size={19} />
            </span>
            <span>
              <strong>Hỏi trợ lý Trọ Vui</strong>
              <small>Tra cứu thông tin nhanh chóng</small>
            </span>
            <ArrowRight size={17} />
          </button>
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Hóa đơn cần theo dõi</h2>
            <p>Những khoản thanh toán đang chờ được hoàn tất</p>
          </div>
          <button className="text-button" onClick={() => onNavigate('invoices')}>
            Tất cả hóa đơn
            <ArrowRight size={15} />
          </button>
        </div>
        <InvoiceTable invoices={unpaid} onInvoice={onInvoice} />
      </section>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <i>{icon}</i>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

export function Rooms({ rooms, onAddRoom, onEditRoom }: ManagementProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const managed = rooms.filter((room) => room.ownerManaged);
  const visible = managed.filter(
    (room) =>
      (status === 'all' || room.status === status) &&
      `${room.title} ${room.district}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <Intro
        eyebrow="MỖI CĂN PHÒNG, MỘT CÂU CHUYỆN"
        title="Phòng trọ của bạn"
        text="Theo dõi tình trạng phòng và cập nhật tin đăng thật dễ dàng."
        action={
          <button className="button button-primary" onClick={onAddRoom}>
            <Plus size={17} />
            Đăng phòng mới
          </button>
        }
      />
      <div className="summary-strip">
        <span>
          <i className="dot green" />
          {managed.filter((room) => room.status === 'available').length} phòng trống
        </span>
        <span>
          <i className="dot blue" />
          {managed.filter((room) => room.status === 'occupied').length} đang thuê
        </span>
        <span>
          <i className="dot orange" />
          {managed.filter((room) => room.status === 'maintenance').length} bảo trì
        </span>
      </div>
      <section className="panel">
        <div className="table-toolbar">
          <div className="tabs">
            {[
              ['all', 'Tất cả'],
              ['available', 'Còn trống'],
              ['occupied', 'Đang thuê'],
              ['maintenance', 'Bảo trì'],
            ].map(([value, label]) => (
              <button
                className={status === value ? 'active' : ''}
                key={value}
                onClick={() => setStatus(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="inline-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên phòng..."
              aria-label="Tìm phòng đang quản lý"
            />
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Thông tin phòng</th>
                <th>Diện tích</th>
                <th>Giá thuê / tháng</th>
                <th>Trạng thái</th>
                <th>
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((room) => (
                <tr key={room.id}>
                  <td>
                    <div className="table-room">
                      <img src={room.image} alt="" />
                      <span>
                        <strong>{room.title}</strong>
                        <small>Mã phòng: {room.code || `P${String(room.id).padStart(3, '0')}`}</small>
                        <small>
                          <MapPin size={11} />
                          {room.district}, TP. HCM
                        </small>
                      </span>
                    </div>
                  </td>
                  <td>{room.area} m²</td>
                  <td className="font-semibold">{money(room.price)}</td>
                  <td>
                    <StatusBadge status={room.status} />
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      onClick={() => onEditRoom(room)}
                      aria-label={`Sửa ${room.title}`}
                    >
                      <Pencil size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <EmptyState
            icon={<Building2 size={28} />}
            title="Chưa có phòng phù hợp"
            text="Thay đổi tìm kiếm hoặc thêm một phòng mới để bắt đầu."
          />
        )}
        <div className="table-footer">
          Hiển thị {visible.length} / {managed.length} phòng
          <span>Quản lý nhà trọ</span>
        </div>
      </section>
    </>
  );
}

export function Tenants({ onTenant }: ManagementProps) {
  const [query, setQuery] = useState('');
  const visible = tenants.filter((item) =>
    `${item.name} ${item.room}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <Intro
        eyebrow="NHỮNG NGƯỜI HÀNG XÓM THÂN QUEN"
        title="Người thuê & hợp đồng"
        text="Thông tin người thuê và thời hạn hợp đồng trong nhà trọ của bạn."
      />
      <section className="panel">
        <div className="panel-heading">
          <h2>
            Người thuê hiện tại <span className="count-pill">{tenants.length}</span>
          </h2>
          <label className="inline-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Tìm người thuê"
              placeholder="Tìm tên, số phòng..."
            />
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Người thuê</th>
                <th>Phòng</th>
                <th>Ngày bắt đầu</th>
                <th>Ngày kết thúc</th>
                <th>Hợp đồng</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((tenant) => (
                <tr key={tenant.id}>
                  <td>
                    <div className="tenant-name">
                      <span className={`avatar ${tenant.color}`}>{tenant.initials}</span>
                      <span>
                        <strong>{tenant.name}</strong>
                        <small>Thông tin mẫu</small>
                      </span>
                    </div>
                  </td>
                  <td>{tenant.room}</td>
                  <td>{tenant.start}</td>
                  <td>{tenant.end}</td>
                  <td>
                    <span className="status-badge status-occupied">
                      <i />
                      Còn hiệu lực
                    </span>
                  </td>
                  <td>
                    <button className="text-button" onClick={() => onTenant(tenant.id)}>
                      Chi tiết
                      <ArrowUpRight size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <EmptyState
            icon={<Users size={26} />}
            title="Không tìm thấy người thuê"
            text="Thử một tên hoặc số phòng khác."
          />
        )}
      </section>
      <div className="info-box">
        <ShieldCheck size={20} />
        <p>
          Danh sách hợp đồng là dữ liệu minh họa. Xác thực người dùng và quản lý hợp đồng thực tế sẽ
          sẽ được cập nhật khi có thông tin.
        </p>
      </div>
    </>
  );
}

export function Invoices({ invoices, onAddInvoice, onInvoice }: ManagementProps) {
  const [status, setStatus] = useState('all');
  const [month, setMonth] = useState('');
  const visible = invoices.filter(
    (item) => (status === 'all' || item.status === status) && (!month || item.month === month),
  );
  function exportCsv() {
    const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [
        ['Mã hóa đơn', 'Phòng', 'Người thuê', 'Tháng', 'Tổng (VND)', 'Trạng thái'],
        ...visible.map((item) => [
          item.id,
          item.room,
          item.tenant,
          item.month,
          invoiceTotal(item),
          item.status === 'paid' ? 'Đã thanh toán' : 'Chờ thanh toán',
        ]),
      ]
        .map((row) => row.map(quote).join(','))
        .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tro-vui-hoa-don.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <Intro
        eyebrow="RÕ RÀNG TỪNG KHOẢN THU"
        title="Hóa đơn & thu tiền"
        text="Tính điện nước, tổng hợp chi phí và theo dõi thanh toán mỗi tháng."
        action={
          <button className="button button-primary" onClick={onAddInvoice}>
            <Plus size={17} />
            Tạo hóa đơn
          </button>
        }
      />
      <div className="stat-grid three-stats">
        <Stat
          icon={<FileText size={20} />}
          label="Tổng hóa đơn"
          value={String(invoices.length).padStart(2, '0')}
          note="Tất cả các kỳ đã tạo"
        />
        <Stat
          icon={<ArrowDownLeft size={20} />}
          label="Đã thanh toán"
          value={money(
            invoices
              .filter((item) => item.status === 'paid')
              .reduce((sum, item) => sum + invoiceTotal(item), 0),
          )}
          note={`${invoices.filter((item) => item.status === 'paid').length} hóa đơn`}
        />
        <Stat
          icon={<Banknote size={20} />}
          label="Chờ thanh toán"
          value={money(
            invoices
              .filter((item) => item.status === 'unpaid')
              .reduce((sum, item) => sum + invoiceTotal(item), 0),
          )}
          note={`${invoices.filter((item) => item.status === 'unpaid').length} hóa đơn`}
        />
      </div>
      <section className="panel">
        <div className="table-toolbar">
          <div className="tabs">
            {[
              ['all', 'Tất cả'],
              ['unpaid', 'Chờ thanh toán'],
              ['paid', 'Đã thanh toán'],
            ].map(([value, label]) => (
              <button
                className={status === value ? 'active' : ''}
                key={value}
                onClick={() => setStatus(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="toolbar-actions">
            <label className="month-filter">
              <span className="sr-only">Lọc tháng hóa đơn</span>
              <select value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="">Tất cả các tháng</option>
                {[...new Set(invoices.map((item) => item.month))]
                  .sort()
                  .reverse()
                  .map((value) => (
                    <option value={value} key={value}>
                      {monthLabel(value)}
                    </option>
                  ))}
              </select>
            </label>
            <button className="button button-outline button-small" onClick={exportCsv}>
              <Download size={15} />
              Xuất CSV
            </button>
          </div>
        </div>
        <InvoiceTable invoices={visible} onInvoice={onInvoice} />
        <div className="table-footer">
          {visible.length} hóa đơn
          <span>
            Tổng cộng: {money(visible.reduce((sum, item) => sum + invoiceTotal(item), 0))}
          </span>
        </div>
      </section>
    </>
  );
}

function InvoiceTable({
  invoices,
  onInvoice,
}: {
  invoices: Invoice[];
  onInvoice: (invoice: Invoice) => void;
}) {
  return invoices.length ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Hóa đơn / Phòng</th>
            <th>Người thuê</th>
            <th>Kỳ thu</th>
            <th>Tổng tiền</th>
            <th>Trạng thái</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id}>
              <td>
                <div className="invoice-cell">
                  <span className="file-icon">
                    <FileText size={18} />
                  </span>
                  <span>
                    <strong>{invoice.room}</strong>
                    <small>{invoice.id}</small>
                  </span>
                </div>
              </td>
              <td>{invoice.tenant}</td>
              <td>{monthLabel(invoice.month)}</td>
              <td className="font-semibold">{money(invoiceTotal(invoice))}</td>
              <td>
                <StatusBadge status={invoice.status} />
              </td>
              <td>
                <button className="text-button" onClick={() => onInvoice(invoice)}>
                  Xem
                  <ArrowUpRight size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <EmptyState
      icon={<ClipboardList size={27} />}
      title="Không có hóa đơn ở đây"
      text="Các hóa đơn tương ứng sẽ xuất hiện khi bạn tạo hoặc thay đổi bộ lọc."
    />
  );
}

export function Rental({
  invoices,
  onInvoice,
  notify,
}: {
  invoices: Invoice[];
  onInvoice: (invoice: Invoice) => void;
  notify: (message: string) => void;
}) {
  const mine = invoices.filter((item) => item.tenant === 'Nguyễn Minh Anh');
  const [showForm, setShowForm] = useState(false);
  const [tickets, setTickets] = useStoredState<{ id: number; title: string; content: string }[]>(
    'trovui-tickets-v1',
    [],
  );
  return (
    <>
      <Intro
        eyebrow="CHỐN VỀ CỦA BẠN"
        title="Phòng đang thuê"
        text="Mọi thông tin về căn phòng và hành trình ở trọ của bạn, ngay tại đây."
      />
      <div className="rental-layout">
        <section className="panel rental-summary">
          <img
            className="rental-image"
            src="https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=85"
            alt="Không gian phòng đang thuê mẫu"
          />
          <div className="rental-body">
            <span className="status-badge status-occupied">
              <i />
              Đang thuê
            </span>
            <h2>Phòng 201 · Nhà An Nhiên</h2>
            <p>
              <MapPin size={15} />
              42 Đường số 8, Linh Trung, Thủ Đức, TP. HCM
            </p>
            <div className="rental-facts">
              <span>
                Giá thuê<strong>3.000.000 đ / tháng</strong>
              </span>
              <span>
                Diện tích<strong>26 m²</strong>
              </span>
              <span>
                Bắt đầu thuê<strong>01/06/2026</strong>
              </span>
              <span>
                Hết hạn hợp đồng<strong>31/05/2027</strong>
              </span>
              <span>
                Tiền đặt cọc<strong>3.000.000 đ</strong>
              </span>
              <span>
                Chủ trọ<strong>Nguyễn Văn Hoàng</strong>
              </span>
            </div>
            <div className="info-box">
              <FileText size={18} />
              <p>Hợp đồng và thông tin người thuê là dữ liệu mẫu.</p>
            </div>
          </div>
        </section>
        <div className="rental-side">
          <section className="panel">
            <div className="panel-heading">
              <h2>Chi phí hàng tháng</h2>
              <Wallet size={18} />
            </div>
            <div className="rate-list">
              <span>
                Tiền điện<strong>3.500 đ / kWh</strong>
              </span>
              <span>
                Tiền nước<strong>15.000 đ / m³</strong>
              </span>
              <span>
                Internet, vệ sinh, giữ xe<strong>150.000 đ / tháng</strong>
              </span>
            </div>
            <p className="subtle small-text">Đơn giá minh họa cho giao diện.</p>
          </section>
          <section className="panel">
            <div className="panel-heading">
              <h2>Cần một chút hỗ trợ?</h2>
              <Wrench size={18} />
            </div>
            <p className="subtle">Ghi lại vấn đề về điện, nước hoặc thiết bị trong phòng.</p>
            <button
              className="button button-outline w-full"
              onClick={() => setShowForm((value) => !value)}
            >
              <Mail size={16} />
              {showForm ? 'Đóng biểu mẫu' : 'Tạo yêu cầu hỗ trợ'}
            </button>
            {showForm && (
              <form
                className="form-stack support-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  setTickets((previous) => [
                    {
                      id: Date.now(),
                      title: String(form.get('title')).trim(),
                      content: String(form.get('content')).trim(),
                    },
                    ...previous,
                  ]);
                  setShowForm(false);
                  notify('Đã lưu yêu cầu. Yêu cầu chưa được gửi đến chủ trọ.');
                }}
              >
                <label className="field">
                  Vấn đề
                  <input
                    name="title"
                    required
                    maxLength={100}
                    pattern=".*\S.*"
                    placeholder="Ví dụ: Máy lạnh không mát"
                  />
                </label>
                <label className="field">
                  Mô tả
                  <textarea
                    name="content"
                    required
                    maxLength={1000}
                    placeholder="Mô tả thêm vấn đề bạn gặp..."
                  />
                </label>
                <button className="button button-primary" type="submit">
                  Gửi yêu cầu
                </button>
              </form>
            )}
            {tickets.length > 0 && (
              <div className="ticket-list">
                {tickets.map((ticket) => (
                  <div key={ticket.id}>
                    <strong>{ticket.title}</strong>
                    <p>{ticket.content}</p>
                    <small>Chưa gửi</small>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Hóa đơn của bạn</h2>
            <p>Theo dõi chi phí thuê phòng qua từng tháng</p>
          </div>
          <FileText size={20} />
        </div>
        <InvoiceTable invoices={mine} onInvoice={onInvoice} />
      </section>
    </>
  );
}
