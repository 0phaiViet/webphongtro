import { useEffect, useState } from 'react';
import { Download, FileCheck2, ShieldCheck } from 'lucide-react';
import { Modal } from '../../../shared/components/ui';
import { money } from '../../../shared/lib/utils';
import { api, type Rental, type RentalContract, type User } from '../../../services/api';

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Không thể xử lý yêu cầu.';
export function RentalContractDialog({
  rental,
  user,
  close,
  refresh,
}: {
  rental: Rental;
  user: User;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [contract, setContract] = useState<RentalContract | null>(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setContract(await api.rentals.contract(rental.id));
      setMissing(false);
    } catch (problem) {
      if (
        problem instanceof Error &&
        'status' in problem &&
        (problem as { status?: number }).status === 404
      )
        setMissing(true);
      else setError(errorText(problem));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [rental.id]);

  const isOwner = user.role === 'landlord';
  const signerTurn =
    contract &&
    (isOwner ? contract.status === 'pending_landlord' : contract.status === 'pending_tenant');
  const contractStatus =
    contract?.status === 'signed'
      ? 'Đã được hai bên ký'
      : contract?.status === 'pending_landlord'
        ? 'Chờ chủ trọ ký'
        : contract?.status === 'pending_tenant'
          ? 'Chờ người thuê ký'
          : contract?.status === 'rejected'
            ? 'Đã bị từ chối'
            : '';

  async function start() {
    setPending(true);
    setError('');
    try {
      setContract(await api.rentals.startContract(rental.id));
      setMissing(false);
      await refresh();
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setPending(false);
    }
  }

  async function sign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      setContract(await api.rentals.signContract(rental.id, password));
      setPassword('');
      setConsent(false);
      await refresh();
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setPending(false);
    }
  }

  async function reject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    const reason = String(new FormData(event.currentTarget).get('reason') || '');
    try {
      setContract(await api.rentals.rejectContract(rental.id, password, reason));
      setPassword('');
      setRejectMode(false);
      await refresh();
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal wide title="Hợp đồng thuê phòng điện tử" onClose={close}>
      {loading ? (
        <p className="subtle">Đang tải hợp đồng...</p>
      ) : missing && isOwner ? (
        <div className="contract-start-box">
          <FileCheck2 size={28} />
          <h3>Tạo hợp đồng điện tử</h3>
          <p>
            Hợp đồng sẽ được tạo từ các thông tin thuê hiện có. Người thuê sẽ nhận thông báo để xem
            và ký sau khi bạn ký trước.
          </p>
          <button className="button button-primary" disabled={pending} onClick={() => void start()}>
            {pending ? 'Đang tạo...' : 'Tạo hợp đồng để ký'}
          </button>
        </div>
      ) : missing ? (
        <p className="info-box">Chủ trọ chưa tạo hợp đồng điện tử cho lần thuê này.</p>
      ) : (
        contract && (
          <>
            <div className="contract-status-line">
              <span>
                <FileCheck2 size={19} />
                {contract.snapshot.contractNumber}
              </span>
              <b className={`contract-state contract-${contract.status}`}>{contractStatus}</b>
            </div>
            <div className="contract-paper" id="rental-contract-paper">
              <h2>Hợp đồng thuê phòng trọ</h2>
              <p className="contract-paper-subtitle">
                Mã {contract.snapshot.contractNumber} · Tạo ngày{' '}
                {new Date(contract.snapshot.createdAt).toLocaleDateString('vi-VN')}
              </p>
              <h3>Các bên tham gia</h3>
              <div className="contract-parties">
                <p>
                  <b>Bên cho thuê</b>
                  <br />
                  {contract.snapshot.landlord.name}
                  <br />
                  {contract.snapshot.landlord.email}
                  <br />
                  {contract.snapshot.landlord.phone || 'Chưa có số điện thoại'}
                </p>
                <p>
                  <b>Bên thuê</b>
                  <br />
                  {contract.snapshot.tenant.name}
                  <br />
                  {contract.snapshot.tenant.email}
                  <br />
                  {contract.snapshot.tenant.phone || 'Chưa có số điện thoại'}
                </p>
              </div>
              <h3>Phòng thuê</h3>
              <p>
                <b>
                  {contract.snapshot.room.code} · {contract.snapshot.room.title}
                </b>
                <br />
                {contract.snapshot.room.address}, {contract.snapshot.room.district}
              </p>
              <h3>Thời hạn và chi phí</h3>
              <div className="contract-terms-grid">
                <span>
                  Thời hạn
                  <strong>
                    {contract.snapshot.terms.startDate} – {contract.snapshot.terms.endDate}
                  </strong>
                </span>
                <span>
                  Tiền thuê<strong>{money(contract.snapshot.terms.rent)} / tháng</strong>
                </span>
                <span>
                  Tiền cọc<strong>{money(contract.snapshot.terms.deposit)}</strong>
                </span>
                <span>
                  Điện<strong>{money(contract.snapshot.terms.electricityRate)} / kWh</strong>
                </span>
                <span>
                  Nước<strong>{money(contract.snapshot.terms.waterRate)} / m³</strong>
                </span>
                <span>
                  Dịch vụ<strong>{money(contract.snapshot.terms.service)} / tháng</strong>
                </span>
              </div>
              <h3>Điều khoản</h3>
              <ol className="contract-clauses">
                {contract.snapshot.clauses.map((clause) => (
                  <li key={clause}>{clause}</li>
                ))}
              </ol>
              <p className="contract-additional-terms">
                <b>Thỏa thuận bổ sung:</b>
                <br />
                {contract.snapshot.additionalTerms || 'Không có thỏa thuận bổ sung.'}
              </p>
              <h3>Lịch sử ký</h3>
              {contract.signatures.length ? (
                <ul className="contract-signature-list">
                  {contract.signatures.map((signature) => (
                    <li key={signature.role}>
                      <ShieldCheck size={16} />
                      <span>
                        {signature.role === 'landlord' ? 'Chủ trọ' : 'Người thuê'}:{' '}
                        <b>{signature.name}</b>
                        <small>{new Date(signature.signedAt).toLocaleString('vi-VN')}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="subtle">Chưa có chữ ký. Chủ trọ ký trước, người thuê ký sau.</p>
              )}
              <p className="contract-hash">
                Mã kiểm tra nội dung (SHA-256): {contract.contractHash}
              </p>
            </div>
            <div className="contract-actions">
              <button className="button button-outline" onClick={() => window.print()}>
                <Download size={16} />
                Tải / in hợp đồng PDF
              </button>
            </div>
            {signerTurn && !rejectMode && (
              <form className="form-stack contract-sign-form" onSubmit={sign}>
                <h3>{isOwner ? 'Chủ trọ ký xác nhận' : 'Người thuê ký xác nhận'}</h3>
                <p>
                  Bạn đang ký với tài khoản <b>{user.name}</b>. Nhập lại mật khẩu để xác nhận chữ ký
                  điện tử; hệ thống sẽ lưu thời điểm ký và mã hash của hợp đồng.
                </p>
                <label className="field">
                  Mật khẩu tài khoản
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    maxLength={72}
                  />
                </label>
                <label className="contract-consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  Tôi đã đọc, hiểu và đồng ý với nội dung hợp đồng điện tử này.
                </label>
                <div className="contract-action-row">
                  <button className="button button-primary" disabled={pending || !consent}>
                    {pending ? 'Đang ghi nhận...' : 'Ký hợp đồng điện tử'}
                  </button>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setRejectMode(true)}
                  >
                    Không đồng ý
                  </button>
                </div>
              </form>
            )}
            {signerTurn && rejectMode && (
              <form className="form-stack contract-sign-form" onSubmit={reject}>
                <h3>Không đồng ý với hợp đồng</h3>
                <label className="field">
                  Lý do
                  <textarea name="reason" rows={3} required maxLength={500} />
                </label>
                <label className="field">
                  Mật khẩu tài khoản
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    maxLength={72}
                  />
                </label>
                <div className="contract-action-row">
                  <button className="button button-outline" disabled={pending}>
                    {pending ? 'Đang gửi...' : 'Gửi từ chối'}
                  </button>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setRejectMode(false)}
                  >
                    Quay lại
                  </button>
                </div>
              </form>
            )}
            {contract.status === 'signed' && (
              <p className="contract-complete-note">
                <ShieldCheck size={18} /> Hai bên đã ký. Hợp đồng đã hoàn tất.
              </p>
            )}
          </>
        )
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
