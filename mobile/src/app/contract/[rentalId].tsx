import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { useAuth } from '@/contexts/auth-context';
import { ApiRequestError, getRentalContract, rejectRentalContract, signRentalContract, type RentalContract } from '@/services/account';

const colors = { ink: '#203e30', green: '#285e47', muted: '#738176', cream: '#f8faf8', line: '#e3eadc', white: '#fff', red: '#9e4638', orange: '#d8894c' };

function money(value: number) {
  return new Intl.NumberFormat('vi-VN').format(value || 0) + ' đ';
}

function htmlEscape(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] || character);
}

function contractHtml(contract: RentalContract) {
  const snapshot = contract.snapshot;
  const term = snapshot.terms;
  const parties = [
    ['Bên cho thuê', snapshot.landlord],
    ['Bên thuê', snapshot.tenant],
  ].map(([label, person]) => {
    const data = person as RentalContract['snapshot']['landlord'];
    return `<section class="party"><h3>${htmlEscape(label)}</h3><p><b>${htmlEscape(data.name)}</b><br>${htmlEscape(data.email)}<br>${htmlEscape(data.phone || 'Chưa có số điện thoại')}</p></section>`;
  }).join('');
  const clauses = snapshot.clauses.map((clause, index) => `<li>${htmlEscape(clause)}</li>`).join('');
  const signatures = contract.signatures.length
    ? contract.signatures.map((signature) => `<p><b>${signature.role === 'landlord' ? 'Chủ trọ' : 'Người thuê'}:</b> ${htmlEscape(signature.name)}<br><small>${htmlEscape(new Date(signature.signedAt).toLocaleString('vi-VN'))}</small></p>`).join('')
    : '<p>Chưa có chữ ký. Chủ trọ ký trước, người thuê ký sau.</p>';
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${htmlEscape(snapshot.contractNumber)}</title><style>
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body { color: #203e30; font-family: Arial, "Noto Sans", sans-serif; font-size: 11pt; line-height: 1.55; }
    h1 { text-align: center; font-size: 18pt; margin: 0 0 4px; }
    h2 { font-size: 13pt; margin: 20px 0 8px; border-bottom: 1px solid #dfe8dc; padding-bottom: 4px; }
    h3 { font-size: 11pt; margin: 0 0 4px; }
    .meta { color: #66766b; text-align: center; margin: 0 0 18px; }
    .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .party { padding: 10px; border: 1px solid #dfe8dc; border-radius: 6px; }
    .party p { margin: 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 6px 4px; border-bottom: 1px solid #edf0eb; vertical-align: top; }
    td:last-child { text-align: right; font-weight: 700; }
    li { margin-bottom: 8px; }
    .hash { word-break: break-all; color: #66766b; font-size: 8pt; }
    .signatures p { border-bottom: 1px solid #edf0eb; padding-bottom: 6px; }
  </style></head><body>
    <h1>HỢP ĐỒNG THUÊ PHÒNG TRỌ</h1>
    <p class="meta">Mã ${htmlEscape(snapshot.contractNumber)} · Tạo ngày ${htmlEscape(new Date(contract.createdAt).toLocaleDateString('vi-VN'))}</p>
    <h2>Các bên tham gia</h2><div class="parties">${parties}</div>
    <h2>Phòng thuê</h2><p><b>${htmlEscape(snapshot.room.code)} · ${htmlEscape(snapshot.room.title)}</b><br>${htmlEscape(snapshot.room.address)}, ${htmlEscape(snapshot.room.district)}</p>
    <h2>Thời hạn và chi phí</h2><table>
      <tr><td>Thời hạn thuê</td><td>${htmlEscape(term.startDate)} – ${htmlEscape(term.endDate)}</td></tr>
      <tr><td>Tiền thuê mỗi tháng</td><td>${htmlEscape(money(term.rent))}</td></tr>
      <tr><td>Tiền đặt cọc</td><td>${htmlEscape(money(term.deposit))}</td></tr>
      <tr><td>Giá điện</td><td>${htmlEscape(money(term.electricityRate))} / kWh</td></tr>
      <tr><td>Giá nước</td><td>${htmlEscape(money(term.waterRate))} / m³</td></tr>
      <tr><td>Dịch vụ mỗi tháng</td><td>${htmlEscape(money(term.service))}</td></tr>
    </table>
    <h2>Điều khoản</h2><ol>${clauses}</ol>
    <h2>Thỏa thuận bổ sung</h2><p>${htmlEscape(snapshot.additionalTerms || 'Không có thỏa thuận bổ sung.')}</p>
    <h2>Lịch sử ký</h2><div class="signatures">${signatures}</div>
    <p class="hash">Mã kiểm tra nội dung (SHA-256): ${htmlEscape(contract.contractHash)}</p>
  </body></html>`;
}

function contractStatus(status: RentalContract['status']) {
  const labels: Record<RentalContract['status'], string> = {
    pending_landlord: 'Chờ chủ trọ ký',
    pending_tenant: 'Chờ bạn ký',
    signed: 'Hai bên đã ký',
    rejected: 'Đã bị từ chối',
  };
  return labels[status];
}

export default function RentalContractScreen() {
  const { rentalId: rawId } = useLocalSearchParams<{ rentalId: string }>();
  const rentalId = Number(rawId);
  const { user, loading: authLoading } = useAuth();
  const [contract, setContract] = useState<RentalContract | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user]);

  useEffect(() => {
    let active = true;
    if (!Number.isInteger(rentalId) || rentalId < 1) {
      setError('Không xác định được hợp đồng thuê.');
      setLoading(false);
      return;
    }
    void getRentalContract(rentalId).then((value) => {
      if (active) setContract(value);
    }).catch((problem: unknown) => {
      if (!active) return;
      if (problem instanceof ApiRequestError && problem.status === 404) setMissing(true);
      else setError(problem instanceof Error ? problem.message : 'Không tải được hợp đồng.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [rentalId]);

  async function sign() {
    if (!contract || !consent || !password) {
      setError('Hãy xác nhận đã đọc hợp đồng và nhập mật khẩu tài khoản.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      setContract(await signRentalContract(contract.rentalId, password));
      setPassword('');
      setConsent(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không ký được hợp đồng.');
    } finally {
      setSaving(false);
    }
  }

  async function reject() {
    if (!contract || !password || !reason.trim()) {
      setError('Nhập lý do từ chối và mật khẩu tài khoản.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      setContract(await rejectRentalContract(contract.rentalId, password, reason.trim()));
      setPassword('');
      setReason('');
      setRejectMode(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không gửi được phản hồi hợp đồng.');
    } finally {
      setSaving(false);
    }
  }

  async function sharePdf() {
    if (!contract) return;
    setPdfBusy(true);
    setPdfError('');
    try {
      const { uri } = await Print.printToFileAsync({ html: contractHtml(contract), width: 595 });
      if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị chưa hỗ trợ chia sẻ tệp PDF.');
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: `Hợp đồng ${contract.snapshot.contractNumber}`,
      });
    } catch (problem) {
      setPdfError(problem instanceof Error ? problem.message : 'Không xuất được PDF hợp đồng.');
    } finally {
      setPdfBusy(false);
    }
  }

  const signerTurn = Boolean(
    contract && (
      (user?.role === 'landlord' && contract.status === 'pending_landlord') ||
      (user?.role === 'tenant' && contract.status === 'pending_tenant')
    ),
  );

  if (authLoading || !user) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} style={styles.loader} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Quay lại phòng đang thuê</Text></Pressable>
        <Text style={styles.eyebrow}>HỒ SƠ THUÊ PHÒNG</Text>
        <Text style={styles.title}>Hợp đồng điện tử</Text>
        {loading ? <ActivityIndicator color={colors.green} style={styles.loader} /> : missing ? (
          <View style={styles.notice}><Text style={styles.sectionTitle}>Chủ trọ chưa tạo hợp đồng điện tử</Text><Text style={styles.body}>Bạn có thể liên hệ chủ trọ để trao đổi về hợp đồng của lần thuê này.</Text></View>
        ) : error && !contract ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : contract ? (
          <>
            <View style={styles.statusCard}>
              <Text style={styles.contractNumber}>{contract.snapshot.contractNumber}</Text>
              <Text style={styles.status}>{contractStatus(contract.status)}</Text>
              <Text style={styles.meta}>Tạo ngày {new Date(contract.createdAt).toLocaleDateString('vi-VN')}</Text>
            </View>

            <View style={styles.paper}>
              <Text style={styles.paperTitle}>HỢP ĐỒNG THUÊ PHÒNG TRỌ</Text>
              <Text style={styles.meta}>Mã hợp đồng: {contract.snapshot.contractNumber}</Text>

              <Text style={styles.sectionTitle}>Các bên tham gia</Text>
              <Party title="Bên cho thuê" name={contract.snapshot.landlord.name} email={contract.snapshot.landlord.email} phone={contract.snapshot.landlord.phone} />
              <Party title="Bên thuê" name={contract.snapshot.tenant.name} email={contract.snapshot.tenant.email} phone={contract.snapshot.tenant.phone} />

              <Text style={styles.sectionTitle}>Phòng thuê</Text>
              <Text style={styles.body}><Text style={styles.bold}>{contract.snapshot.room.code} · {contract.snapshot.room.title}</Text>{'\n'}{contract.snapshot.room.address}, {contract.snapshot.room.district}</Text>

              <Text style={styles.sectionTitle}>Thời hạn và chi phí</Text>
              <Info label="Thời hạn thuê" value={`${contract.snapshot.terms.startDate} – ${contract.snapshot.terms.endDate}`} />
              <Info label="Tiền thuê mỗi tháng" value={money(contract.snapshot.terms.rent)} />
              <Info label="Tiền đặt cọc" value={money(contract.snapshot.terms.deposit)} />
              <Info label="Giá điện" value={`${money(contract.snapshot.terms.electricityRate)} / kWh`} />
              <Info label="Giá nước" value={`${money(contract.snapshot.terms.waterRate)} / m³`} />
              <Info label="Dịch vụ mỗi tháng" value={money(contract.snapshot.terms.service)} />

              <Text style={styles.sectionTitle}>Điều khoản</Text>
              {contract.snapshot.clauses.map((clause, index) => <Text key={`${index}-${clause}`} style={styles.clause}>{index + 1}. {clause}</Text>)}
              <Text style={styles.bold}>Thỏa thuận bổ sung</Text>
              <Text style={styles.body}>{contract.snapshot.additionalTerms || 'Không có thỏa thuận bổ sung.'}</Text>

              <Text style={styles.sectionTitle}>Lịch sử ký</Text>
              {contract.signatures.length ? contract.signatures.map((signature) => <View key={signature.role} style={styles.signature}><Text style={styles.body}>{signature.role === 'landlord' ? 'Chủ trọ' : 'Người thuê'}: <Text style={styles.bold}>{signature.name}</Text></Text><Text style={styles.meta}>{new Date(signature.signedAt).toLocaleString('vi-VN')}</Text></View>) : <Text style={styles.meta}>Chưa có chữ ký. Chủ trọ ký trước, người thuê ký sau.</Text>}
              <Text selectable style={styles.hash}>SHA-256: {contract.contractHash}</Text>
            </View>

            <Pressable disabled={pdfBusy} onPress={() => void sharePdf()} style={[styles.secondaryButton, styles.pdfButton, pdfBusy && styles.disabled]}>
              <Text style={styles.secondaryText}>{pdfBusy ? 'Đang tạo PDF...' : 'Tải / chia sẻ hợp đồng PDF'}</Text>
            </Pressable>
            {pdfError ? <Text accessibilityRole="alert" style={styles.error}>{pdfError}</Text> : null}

            {signerTurn ? (
              <View style={styles.actionCard}>
                {rejectMode ? (
                  <>
                    <Text style={styles.sectionTitle}>Từ chối hợp đồng</Text>
                    <TextInput value={reason} onChangeText={setReason} maxLength={500} multiline textAlignVertical="top" placeholder="Nhập lý do cần trao đổi lại..." style={[styles.input, styles.multiline]} />
                    <PasswordInput password={password} setPassword={setPassword} />
                    <Pressable disabled={saving} onPress={() => void reject()} style={[styles.dangerButton, saving && styles.disabled]}><Text style={styles.buttonText}>{saving ? 'Đang gửi...' : 'Gửi từ chối'}</Text></Pressable>
                    <Pressable onPress={() => { setRejectMode(false); setError(''); }} style={styles.secondaryButton}><Text style={styles.secondaryText}>Quay lại ký hợp đồng</Text></Pressable>
                  </>
                ) : (
                  <>
                    <Text style={styles.sectionTitle}>Xác nhận chữ ký điện tử</Text>
                    <Text style={styles.body}>Việc xác nhận sẽ ghi nhận tài khoản, thời điểm ký và mã kiểm tra nội dung hợp đồng.</Text>
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => setConsent((value) => !value)} style={styles.consent}><View style={[styles.checkbox, consent && styles.checkboxChecked]}>{consent ? <Text style={styles.checkmark}>✓</Text> : null}</View><Text style={styles.body}>Tôi đã đọc, hiểu và đồng ý với nội dung hợp đồng này.</Text></Pressable>
                    <PasswordInput password={password} setPassword={setPassword} />
                    <Pressable disabled={saving || !consent} onPress={() => void sign()} style={[styles.primaryButton, (!consent || saving) && styles.disabled]}><Text style={styles.buttonText}>{saving ? 'Đang ghi nhận...' : 'Ký hợp đồng điện tử'}</Text></Pressable>
                    <Pressable disabled={saving} onPress={() => setRejectMode(true)} style={styles.secondaryButton}><Text style={styles.secondaryText}>Không đồng ý</Text></Pressable>
                  </>
                )}
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              </View>
            ) : null}
            {contract.status === 'signed' ? <Text style={styles.signedNotice}>Hợp đồng đã hoàn tất chữ ký điện tử của hai bên.</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Party({ title, name, email, phone }: { title: string; name: string; email: string; phone: string }) {
  return <View style={styles.party}><Text style={styles.bold}>{title}</Text><Text style={styles.body}>{name}</Text><Text style={styles.meta}>{email}</Text><Text style={styles.meta}>{phone || 'Chưa có số điện thoại'}</Text></View>;
}

function Info({ label, value }: { label: string; value: string }) {
  return <View style={styles.info}><Text style={styles.meta}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>;
}

function PasswordInput({ password, setPassword }: { password: string; setPassword: (value: string) => void }) {
  return <View style={styles.field}><Text style={styles.bold}>Mật khẩu tài khoản để xác nhận</Text><TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={72} style={styles.input} /></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream }, content: { padding: 18, paddingBottom: 40, gap: 14 }, loader: { padding: 40 }, back: { alignSelf: 'flex-start', paddingVertical: 8 }, backText: { color: colors.green, fontWeight: '700', fontSize: 15 }, eyebrow: { color: colors.orange, fontWeight: '800', fontSize: 12, letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' }, statusCard: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, padding: 16, gap: 7 }, contractNumber: { color: colors.ink, fontSize: 18, fontWeight: '800' }, status: { alignSelf: 'flex-start', color: colors.green, backgroundColor: '#eef4e9', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6, fontSize: 13, fontWeight: '800' }, meta: { color: colors.muted, fontSize: 13, lineHeight: 19 }, paper: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, padding: 18, gap: 13 }, paperTitle: { color: colors.ink, textAlign: 'center', fontSize: 19, lineHeight: 26, fontWeight: '900', marginBottom: 2 }, sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: 7 }, party: { padding: 12, borderRadius: 10, backgroundColor: '#f8faf8', gap: 3 }, body: { color: '#4e5c51', fontSize: 14, lineHeight: 21 }, bold: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '800' }, info: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#edf0eb' }, infoValue: { flex: 1, textAlign: 'right', color: colors.ink, fontSize: 14, fontWeight: '700' }, clause: { color: '#4e5c51', fontSize: 14, lineHeight: 22 }, signature: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#edf0eb', gap: 2 }, hash: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 4 }, actionCard: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, padding: 16, gap: 13 }, consent: { flexDirection: 'row', alignItems: 'center', gap: 10 }, checkbox: { width: 22, height: 22, borderWidth: 1, borderColor: colors.muted, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, checkboxChecked: { borderColor: colors.green, backgroundColor: colors.green }, checkmark: { color: colors.white, fontWeight: '900' }, field: { gap: 7 }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.white, fontSize: 15 }, multiline: { minHeight: 95, paddingTop: 12 }, primaryButton: { minHeight: 50, borderRadius: 11, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 2 }, dangerButton: { minHeight: 50, borderRadius: 11, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: colors.white, fontSize: 15, fontWeight: '800' }, secondaryButton: { minHeight: 46, borderRadius: 11, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }, pdfButton: { backgroundColor: colors.white, borderColor: colors.green }, secondaryText: { color: colors.green, fontSize: 14, fontWeight: '800' }, signedNotice: { color: colors.green, backgroundColor: '#eef4e9', borderRadius: 11, padding: 14, fontSize: 14, lineHeight: 20, fontWeight: '700' }, notice: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, padding: 16, gap: 9 }, error: { borderRadius: 10, backgroundColor: '#fcefed', color: colors.red, padding: 12, fontSize: 14, lineHeight: 20 }, disabled: { opacity: 0.55 },
});
