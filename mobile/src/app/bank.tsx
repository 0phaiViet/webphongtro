import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Check, Landmark } from 'lucide-react-native';

import { Brand } from '@/components/brand';
import { useAuth } from '@/contexts/auth-context';
import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';

interface BankInfo { bankBin: string | null; bankAccount: string | null; bankName: string | null }

async function bankRequest(method: 'GET' | 'PUT', data?: BankInfo) {
  const response = await authenticatedFetch(`${API_BASE_URL}/profile/bank`, { method, ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(result.message || `Không tải/lưu được tài khoản ngân hàng (${response.status}).`);
  }
  if (method === 'GET') return await response.json() as BankInfo;
}

export default function BankScreen() {
  const { user } = useAuth();
  const [bankName, setBankName] = useState('');
  const [bankBin, setBankBin] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const load = useCallback(async () => {
    try {
      const data = await bankRequest('GET');
      setBankName(data?.bankName || ''); setBankBin(data?.bankBin || ''); setBankAccount(data?.bankAccount || '');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được tài khoản ngân hàng.'); }
  }, []);
  useFocusEffect(useCallback(() => { if (!user) router.replace('/login'); else if (user.role !== 'landlord') router.replace('/'); else void load(); }, [load, user]));

  async function save() {
    if (!bankName.trim() || !/^\d{6}$/.test(bankBin) || !/^\d{6,32}$/.test(bankAccount)) { setError('Nhập tên ngân hàng, mã BIN 6 số và số tài khoản hợp lệ.'); return; }
    setBusy(true); setError(''); setSaved(false);
    try { await bankRequest('PUT', { bankName: bankName.trim(), bankBin, bankAccount }); setSaved(true); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được thông tin ngân hàng.'); }
    finally { setBusy(false); }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}><Brand /><Landmark size={23} color="#285e47" /></View>
        <Text style={styles.eyebrow}>THANH TOÁN TIỀN PHÒNG</Text><Text style={styles.title}>Tài khoản ngân hàng</Text>
        <Text style={styles.description}>Thông tin này được dùng để tạo mã QR thanh toán trên hóa đơn của người thuê.</Text>
        <View style={styles.card}>
          <Field label="Tên ngân hàng" value={bankName} onChangeText={setBankName} placeholder="Ví dụ: Vietcombank" autoCapitalize="words" />
          <Field label="Mã BIN ngân hàng" value={bankBin} onChangeText={(v) => setBankBin(v.replace(/\D/g, '').slice(0, 6))} placeholder="6 chữ số" keyboardType="number-pad" />
          <Field label="Số tài khoản nhận tiền" value={bankAccount} onChangeText={(v) => setBankAccount(v.replace(/\D/g, '').slice(0, 32))} placeholder="Nhập số tài khoản" keyboardType="number-pad" />
          <Text style={styles.hint}>Tên ngân hàng hiển thị cho người thuê. Mã BIN dùng để tạo mã QR chuyển khoản.</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {saved ? <Text style={styles.success}>Đã lưu thông tin tài khoản.</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void save()} style={({ pressed }) => [styles.button, pressed && styles.pressed, busy && styles.disabled]}>
            {busy ? <ActivityIndicator color="#fff" /> : <><Check size={18} color="#fff" /><Text style={styles.buttonText}>Lưu tài khoản</Text></>}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, ...props }: React.ComponentProps<typeof TextInput> & { label: string }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} style={styles.input} placeholderTextColor="#98a198" /></View>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#f8faf8' }, content: { paddingHorizontal: 20, paddingBottom: 22 }, header: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#e8ece7', marginBottom: 22 }, eyebrow: { color: '#8c9a8e', fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 }, title: { color: '#203e30', fontSize: 27, fontWeight: '800' }, description: { color: '#738176', fontSize: 14, lineHeight: 22, marginTop: 8, marginBottom: 18 }, card: { backgroundColor: '#fff', borderRadius: 15, borderColor: '#e8ece7', borderWidth: 1, padding: 17 }, field: { marginBottom: 16 }, label: { color: '#203e30', fontSize: 14, fontWeight: '700', marginBottom: 7 }, input: { minHeight: 49, borderRadius: 11, borderWidth: 1, borderColor: '#e3eadc', paddingHorizontal: 13, color: '#203e30', fontSize: 15, backgroundColor: '#fff' }, hint: { color: '#839087', fontSize: 12, lineHeight: 18, marginBottom: 14 }, button: { minHeight: 50, borderRadius: 12, backgroundColor: '#285e47', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, elevation: 3 }, buttonText: { color: '#fff', fontSize: 15, fontWeight: '700' }, pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.55 }, error: { color: '#9e4638', fontSize: 13, marginBottom: 12 }, success: { color: '#285e47', fontSize: 13, fontWeight: '700', marginBottom: 12 } });
