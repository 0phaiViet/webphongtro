import { useEffect, useState } from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import { Modal, StatusBadge } from '../../../shared/components/ui';
import { money, invoiceTotal, monthLabel } from '../../../shared/lib/utils';
import { api } from '../../../services/api';
import type { Payment, Rental, ServerInvoice, User } from '../../../services/api';
import type { Room } from '../../../shared/types/models';

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Không thể xử lý yêu cầu.';

export function LiveInvoice({
  invoice,
  owner,
  close,
  refresh,
}: {
  invoice: ServerInvoice;
  owner: boolean;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    api.invoices
      .payment(invoice.id)
      .then((value) => {
        if (active) setPayment(value);
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [invoice.id]);
  return (
    <Modal title="Chi tiết hóa đơn" onClose={close}>
      <div className="invoice-detail-top">
        <span className="file-icon">
          <FileText size={22} />
        </span>
        <div>
          <h3>{invoice.room}</h3>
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
          Kỳ thu<strong>{invoice.month}</strong>
        </span>
      </div>
      <div className="bill-lines">
        <div>
          <span>Tiền thuê phòng</span>
          <strong>{money(invoice.rent)}</strong>
        </div>
        <div>
          <span>
            Điện: {invoice.electricityPrevious} → {invoice.electricityCurrent}
            <small>
              {invoice.electricityCurrent - invoice.electricityPrevious} kWh ×{' '}
              {money(invoice.electricityRate)}
            </small>
          </span>
          <strong>
            {money(
              (invoice.electricityCurrent - invoice.electricityPrevious) * invoice.electricityRate,
            )}
          </strong>
        </div>
        <div>
          <span>
            Nước: {invoice.waterPrevious} → {invoice.waterCurrent}
            <small>
              {invoice.waterCurrent - invoice.waterPrevious} m³ × {money(invoice.waterRate)}
            </small>
          </span>
          <strong>
            {money((invoice.waterCurrent - invoice.waterPrevious) * invoice.waterRate)}
          </strong>
        </div>
        <div>
          <span>Dịch vụ</span>
          <strong>{money(invoice.service)}</strong>
        </div>
        <div className="bill-total">
          <span>Tổng thanh toán</span>
          <strong>{money(invoice.total)}</strong>
        </div>
      </div>
      {invoice.status === 'paid' ? (
        <div className="paid-banner">
          <CheckCircle2 size={22} />
          Chủ trọ đã xác nhận thu tiền.
        </div>
      ) : (
        <>
          {payment?.configured ? (
            <div className="live-qr">
              <img
                src={payment.qrImageUrl}
                alt="Mã QR chuyển khoản ngân hàng"
                referrerPolicy="no-referrer"
              />
              {!owner && invoice.status === 'pending_review' && (
                <div className="info-box">
                  Bạn đã báo thanh toán. Hóa đơn đang chờ chủ trọ đối chiếu và duyệt.
                </div>
              )}
              {!owner && (invoice.status === 'unpaid' || invoice.status === 'payment_rejected') && (
                <button
                  className="button button-primary payment-confirm-button"
                  disabled={pending}
                  onClick={async () => {
                    setPending(true);
                    setError('');
                    setFeedback('');
                    try {
                      await api.invoices.submitPaymentConfirmation(invoice.id);
                      await refresh();
                      setFeedback('Đã gửi xác nhận cho chủ trọ. Hóa đơn đang chờ duyệt.');
                    } catch (error) {
                      setError(errorText(error));
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  {pending
                    ? 'Đang gửi...'
                    : invoice.status === 'payment_rejected'
                      ? 'Gửi lại xác nhận đã thanh toán'
                      : 'Đã thanh toán'}
                </button>
              )}
              <p>
                {payment.accountName} · {payment.bankAccount}
              </p>
              <p>
                Nội dung chuyển khoản: <strong>{payment.content}</strong>
              </p>
              <p className="subtle">
                Kiểm tra tên người nhận, số tài khoản và số tiền trong ứng dụng ngân hàng trước khi
                chuyển. Trạng thái hóa đơn được chủ trọ xác nhận thủ công.
              </p>
            </div>
          ) : (
            <div className="info-box">{payment?.message || 'Đang lấy thông tin thanh toán...'}</div>
          )}
          {owner && (
            <form
              className="form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                setPending(true);
                setError('');
                const note = String(new FormData(e.currentTarget).get('note'));
                try {
                  await api.invoices.paid(invoice.id, note);
                  await refresh();
                } catch (error) {
                  setError(errorText(error));
                } finally {
                  setPending(false);
                }
              }}
            >
              <label className="field">
                Ghi chú xác nhận thu tiền
                <input
                  name="note"
                  required
                  minLength={3}
                  maxLength={200}
                  placeholder="Ví dụ: Đã đối chiếu giao dịch ngân hàng ngày..."
                />
              </label>
              <button disabled={pending} className="button button-primary">
                {pending
                  ? 'Đang lưu...'
                  : invoice.status === 'pending_review'
                    ? 'Duyệt thanh toán'
                    : 'Xác nhận đã thu tiền'}
              </button>
              {invoice.status === 'pending_review' && (
                <button
                  type="button"
                  className="button button-outline"
                  disabled={pending}
                  onClick={async (event) => {
                    const form = event.currentTarget.form;
                    const note = String(
                      new FormData(form || undefined).get('note') ||
                        'Vui lòng kiểm tra lại giao dịch với chủ trọ.',
                    );
                    setPending(true);
                    setError('');
                    setFeedback('');
                    try {
                      await api.invoices.rejectPaymentConfirmation(invoice.id, note);
                      await refresh();
                      setFeedback('Đã từ chối xác nhận và thông báo cho người thuê.');
                    } catch (error) {
                      setError(errorText(error));
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  Từ chối xác nhận
                </button>
              )}
              <p className="subtle">
                Chỉ xác nhận sau khi đã kiểm tra giao dịch thực tế. Hệ thống lưu người xác nhận và
                thời điểm thu.
              </p>
            </form>
          )}
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className="profile-saved" role="status">
          {feedback}
        </p>
      )}
    </Modal>
  );
}

export function LiveInvoiceEditor({
  rentals,
  invoices,
  close,
  done,
}: {
  rentals: Rental[];
  invoices: ServerInvoice[];
  close: () => void;
  done: () => Promise<void>;
}) {
  const active = rentals.filter((r) => r.status === 'active');
  const [id, setId] = useState(active[0]?.id || 0);
  const [month, setMonth] = useState(new Date().toLocaleDateString('sv-SE').slice(0, 7));
  const [readings, setReadings] = useState({
    electricityPrevious: 0,
    electricityCurrent: 0,
    waterPrevious: 0,
    waterCurrent: 0,
  });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const rental = active.find((r) => r.id === id);
  useEffect(() => {
    const bill = invoices
      .filter((invoice) => invoice.rentalId === id && invoice.month < month)
      .sort((left, right) => right.month.localeCompare(left.month))[0];
    setReadings({
      electricityPrevious: bill?.electricityCurrent || 0,
      electricityCurrent: bill?.electricityCurrent || 0,
      waterPrevious: bill?.waterCurrent || 0,
      waterCurrent: bill?.waterCurrent || 0,
    });
  }, [id, month, invoices]);
  const hasPreviousInvoice = invoices.some(
    (invoice) => invoice.rentalId === id && invoice.month < month,
  );
  const fields = [
    ...(!hasPreviousInvoice
      ? [['electricityPrevious', 'Ch\u1ec9 s\u1ed1 đi\u1ec7n c\u0169 (kWh)'] as const]
      : []),
    ['electricityCurrent', 'Ch\u1ec9 s\u1ed1 đi\u1ec7n m\u1edbi (kWh)'] as const,
    ...(!hasPreviousInvoice
      ? [['waterPrevious', 'Ch\u1ec9 s\u1ed1 n\u01b0\u1edbc c\u0169 (m\u00b3)'] as const]
      : []),
    ['waterCurrent', 'Ch\u1ec9 s\u1ed1 n\u01b0\u1edbc m\u1edbi (m\u00b3)'] as const,
  ];
  return (
    <Modal title="Tạo hóa đơn tháng" onClose={close}>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          setError('');
          try {
            await api.invoices.create({ rentalId: id, month, ...readings });
            await done();
            close();
          } catch (error) {
            setError(errorText(error));
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="field">
          Hợp đồng
          <select value={id} onChange={(e) => setId(Number(e.target.value))}>
            {active.map((r) => (
              <option value={r.id} key={r.id}>
                {r.room} · {r.tenant}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Kỳ thu
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
        </label>
        <div className="form-grid">
          {fields.map(([key, label]) => (
            <label className="field" key={key}>
              {label}
              <input
                type="number"
                min={0}
                max={100000000}
                required
                value={readings[key]}
                onChange={(e) => setReadings({ ...readings, [key]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
        {hasPreviousInvoice && (
          <p className="subtle">
            {
              'Ch\u1ec9 s\u1ed1 c\u0169 \u0111\u01b0\u1ee3c t\u1ef1 l\u1ea5y t\u1eeb h\u00f3a \u0111\u01a1n g\u1ea7n nh\u1ea5t c\u1ee7a h\u1ee3p \u0111\u1ed3ng n\u00e0y.'
            }
          </p>
        )}
        {rental ? (
          <>
            <div className="rate-list">
              <span>
                Tiền thuê<strong>{money(rental.rent)}</strong>
              </span>
              <span>
                Đơn giá điện / nước
                <strong>
                  {money(rental.electricityRate)} / {money(rental.waterRate)}
                </strong>
              </span>
              <span>
                Phí dịch vụ<strong>{money(rental.service)}</strong>
              </span>
            </div>
            <div className="invoice-preview">
              <strong>
                Tạm tính<b>{money(invoiceTotal({ ...rental, ...readings }))}</b>
              </strong>
            </div>
            <p className="subtle">
              Đơn giá lấy từ hợp đồng. Máy chủ kiểm tra và tính lại tổng tiền khi lưu.
            </p>
          </>
        ) : (
          <p className="info-box">Bạn cần tạo hợp đồng thuê phòng trước.</p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-primary" disabled={pending || !rental}>
          {pending ? 'Đang lưu...' : 'Tạo hóa đơn'}
        </button>
      </form>
    </Modal>
  );
}

export function RentalEditor({
  rooms,
  close,
  done,
}: {
  rooms: Room[];
  close: () => void;
  done: () => Promise<void>;
}) {
  const available = rooms.filter((r) => r.ownerManaged && r.status === 'available');
  const [tenant, setTenant] = useState<Pick<User, 'id' | 'name' | 'email'> | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [roomId, setRoomId] = useState(available[0]?.id || 0);
  return (
    <Modal wide title="Tạo hợp đồng thuê phòng" onClose={close}>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!tenant) {
            setError('Tra cứu và chọn người thuê trước khi tạo hợp đồng.');
            return;
          }
          const form = new FormData(e.currentTarget);
          setPending(true);
          setError('');
          try {
            await api.rentals.create({
              roomId,
              tenantId: tenant.id,
              startDate: String(form.get('startDate')),
              endDate: String(form.get('endDate')),
              rent: Number(form.get('rent')),
              deposit: Number(form.get('deposit')),
              electricityRate: Number(form.get('electricityRate')),
              waterRate: Number(form.get('waterRate')),
              service: Number(form.get('service')),
              additionalTerms: String(form.get('additionalTerms') || ''),
            });
            await done();
            close();
          } catch (error) {
            setError(errorText(error));
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="field">
          Phòng còn trống
          <select value={roomId} onChange={(e) => setRoomId(Number(e.target.value))}>
            {available.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Email tài khoản người thuê
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setTenant(null);
            }}
            placeholder="Email đã đăng ký trong hệ thống"
          />
        </label>
        <button
          type="button"
          className="button button-outline"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError('');
            try {
              const results = await api.rentals.lookup(email);
              setTenant(results[0] || null);
              if (!results.length) setError('Chưa có tài khoản người thuê với email này.');
            } catch (error) {
              setError(errorText(error));
            } finally {
              setPending(false);
            }
          }}
        >
          Tra cứu người thuê
        </button>
        {tenant && (
          <p className="info-box">
            Đã chọn: {tenant.name} · {tenant.email}
          </p>
        )}
        <div className="form-grid">
          <label className="field">
            Ngày bắt đầu
            <input name="startDate" type="date" required />
          </label>
          <label className="field">
            Ngày kết thúc
            <input name="endDate" type="date" required />
          </label>
          {[
            ['rent', 'Tiền thuê / tháng', rooms.find((r) => r.id === roomId)?.price || 3000000],
            ['deposit', 'Tiền cọc', 3000000],
            ['electricityRate', 'Đơn giá điện / kWh', 3500],
            ['waterRate', 'Đơn giá nước / m³', 15000],
            ['service', 'Dịch vụ / tháng', 150000],
          ].map(([key, label, value]) => (
            <label className="field" key={key}>
              {label}
              <input
                key={`${key}-${roomId}`}
                name={String(key)}
                type="number"
                min={key === 'rent' ? 100000 : 0}
                max={100000000}
                step={1}
                defaultValue={value}
                required
              />
            </label>
          ))}
        </div>
        <label className="field">
          Thỏa thuận bổ sung trong hợp đồng
          <textarea
            name="additionalTerms"
            rows={4}
            maxLength={4000}
            placeholder="Nhập các thỏa thuận riêng hai bên đã thống nhất. Nội dung này sẽ được lưu cố định trong bản hợp đồng."
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button button-primary"
          disabled={pending || !available.length || !tenant}
        >
          {pending ? 'Đang lưu...' : 'Tạo hợp đồng'}
        </button>
      </form>
    </Modal>
  );
}

export function BankEditor({ close }: { close: () => void }) {
  const [bank, setBank] = useState({ bankBin: '', bankAccount: '', bankName: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(true);
  useEffect(() => {
    let active = true;
    api.bank
      .get()
      .then((b) => {
        if (active)
          setBank({
            bankBin: b.bankBin || '',
            bankAccount: b.bankAccount || '',
            bankName: b.bankName || '',
          });
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <Modal title="Tài khoản nhận tiền thuê" onClose={close}>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError('');
          setPending(true);
          try {
            await api.bank.save(bank);
            close();
          } catch (error) {
            setError(errorText(error));
          } finally {
            setPending(false);
          }
        }}
      >
        <p className="subtle">
          Thông tin này được dùng để hiển thị QR VietQR trên hóa đơn. Vui lòng kiểm tra chính xác
          tài khoản nhận tiền.
        </p>
        <label className="field">
          Mã BIN ngân hàng (6 chữ số)
          <input
            required
            pattern="[0-9]{6}"
            value={bank.bankBin}
            onChange={(e) => setBank({ ...bank, bankBin: e.target.value })}
            placeholder="Ví dụ: 970436"
          />
        </label>
        <label className="field">
          Số tài khoản
          <input
            required
            pattern="[0-9]{6,32}"
            value={bank.bankAccount}
            onChange={(e) => setBank({ ...bank, bankAccount: e.target.value })}
          />
        </label>
        <label className="field">
          Tên người thụ hưởng
          <input
            required
            maxLength={100}
            value={bank.bankName}
            onChange={(e) => setBank({ ...bank, bankName: e.target.value })}
          />
        </label>
        <p className="subtle">
          Ảnh QR được tải từ VietQR.io với số tài khoản, tên người nhận, số tiền và nội dung chuyển
          khoản. Hệ thống hiện đối soát thanh toán thủ công.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-primary" disabled={pending}>
          {pending ? 'Đang xử lý...' : 'Lưu tài khoản'}
        </button>
      </form>
    </Modal>
  );
}
