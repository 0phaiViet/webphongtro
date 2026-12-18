import { useEffect, useState } from 'react';
import { router } from 'expo-router';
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

import { useAuth } from '@/contexts/auth-context';
import { createRental, getManagedRooms, lookupTenants, type RentalInput } from '@/services/account';
import type { Room } from '@/services/rooms';

const colors = { ink: '#203e30', green: '#285e47', muted: '#738176', cream: '#f8faf8', line: '#e3eadc', white: '#fff', red: '#9e4638', orange: '#d8894c' };

function Field({ label, value, onChangeText, placeholder, keyboardType = 'default', multiline = false }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'numeric' | 'numbers-and-punctuation'; multiline?: boolean }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#96a197" keyboardType={keyboardType} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multiline]} /></View>;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default function RentalEditorScreen() {
  const { user, loading: authLoading } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState(0);
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenant, setTenant] = useState<{ id: number; name: string; email: string } | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('3000000');
  const [electricityRate, setElectricityRate] = useState('3500');
  const [waterRate, setWaterRate] = useState('15000');
  const [service, setService] = useState('150000');
  const [additionalTerms, setAdditionalTerms] = useState('');
  const [loading, setLoading] = useState(true);
  const [lookingUp, setLookingUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'landlord')) router.replace('/account');
  }, [authLoading, user]);

  useEffect(() => {
    let active = true;
    void getManagedRooms().then((values) => {
      if (!active) return;
      const available = values.filter((room) => room.status === 'available');
      setRooms(available);
      if (available[0]) {
        setRoomId(available[0].id);
        setRent(String(available[0].price));
      }
    }).catch((problem: unknown) => {
      if (active) setError(problem instanceof Error ? problem.message : 'Không tải được danh sách phòng.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function lookup() {
    setError('');
    setTenant(null);
    if (!tenantEmail.includes('@')) { setError('Nhập email người thuê đã đăng ký.'); return; }
    setLookingUp(true);
    try {
      const matches = await lookupTenants(tenantEmail);
      setTenant(matches[0] || null);
      if (!matches.length) setError('Không tìm thấy tài khoản người thuê với email này.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không tra cứu được tài khoản.');
    } finally {
      setLookingUp(false);
    }
  }

  async function submit() {
    setError('');
    if (!roomId || !tenant) { setError('Chọn phòng còn trống và tra cứu người thuê trước khi lập hợp đồng.'); return; }
    if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) { setError('Nhập ngày hợp lệ theo YYYY-MM-DD; ngày kết thúc không trước ngày bắt đầu.'); return; }
    const numbers = [rent, deposit, electricityRate, waterRate, service].map(Number);
    if (numbers.some((value) => !Number.isInteger(value) || value < 0 || value > 100000000) || numbers[0] < 100000 || Number(electricityRate) > 1000000 || Number(waterRate) > 1000000) {
      setError('Kiểm tra lại giá thuê, tiền cọc, đơn giá điện nước và phí dịch vụ.'); return;
    }
    if (additionalTerms.trim().length > 4000) { setError('Thỏa thuận bổ sung tối đa 4.000 ký tự.'); return; }
    const input: RentalInput = { roomId, tenantId: tenant.id, startDate, endDate, rent: Number(rent), deposit: Number(deposit), electricityRate: Number(electricityRate), waterRate: Number(waterRate), service: Number(service), additionalTerms: additionalTerms.trim() };
    setSaving(true);
    try {
      await createRental(input);
      router.back();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không tạo được hợp đồng thuê.');
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || !user || user.role !== 'landlord') return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} style={styles.loader} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Quay lại quản lý thuê</Text></Pressable>
        <Text style={styles.eyebrow}>CHO THUÊ PHÒNG</Text>
        <Text style={styles.title}>Tạo hợp đồng thuê</Text>
        <Text style={styles.subtitle}>Sau khi tạo, bạn ký hợp đồng trước rồi gửi người thuê xác nhận.</Text>

        {loading ? <ActivityIndicator color={colors.green} style={styles.loader} /> : rooms.length ? (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Phòng còn trống</Text>
              {rooms.map((room) => <Pressable key={room.id} onPress={() => { setRoomId(room.id); setRent(String(room.price)); }} style={[styles.roomOption, roomId === room.id && styles.roomSelected]}><View style={styles.radio}>{roomId === room.id ? <View style={styles.radioInner} /> : null}</View><View style={styles.roomCopy}><Text style={styles.roomTitle}>{room.code ? room.code + ' · ' : ''}{room.title}</Text><Text style={styles.muted}>{room.address}, {room.district}</Text><Text style={styles.price}>{new Intl.NumberFormat('vi-VN').format(room.price)} đ/tháng</Text></View></Pressable>)}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Người thuê</Text>
              <Field label="Email tài khoản người thuê" value={tenantEmail} onChangeText={(value) => { setTenantEmail(value); setTenant(null); }} placeholder="Email đã đăng ký trong Trọ Vui" />
              <Pressable disabled={lookingUp} onPress={() => void lookup()} style={[styles.lookupButton, lookingUp && styles.disabled]}><Text style={styles.lookupText}>{lookingUp ? 'Đang tra cứu...' : 'Tra cứu người thuê'}</Text></Pressable>
              {tenant ? <View style={styles.tenantBanner}><Text style={styles.tenantName}>{tenant.name}</Text><Text style={styles.muted}>{tenant.email}</Text></View> : null}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Thời hạn và chi phí</Text>
              <Field label="Ngày bắt đầu" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
              <Field label="Ngày kết thúc" value={endDate} onChangeText={setEndDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
              <View style={styles.row}><View style={styles.half}><Field label="Tiền thuê / tháng" value={rent} onChangeText={(value) => setRent(value.replace(/[^\d]/g, ''))} placeholder="3000000" keyboardType="numeric" /></View><View style={styles.half}><Field label="Tiền cọc" value={deposit} onChangeText={(value) => setDeposit(value.replace(/[^\d]/g, ''))} placeholder="3000000" keyboardType="numeric" /></View></View>
              <View style={styles.row}><View style={styles.half}><Field label="Điện / kWh" value={electricityRate} onChangeText={(value) => setElectricityRate(value.replace(/[^\d]/g, ''))} placeholder="3500" keyboardType="numeric" /></View><View style={styles.half}><Field label="Nước / m³" value={waterRate} onChangeText={(value) => setWaterRate(value.replace(/[^\d]/g, ''))} placeholder="15000" keyboardType="numeric" /></View></View>
              <Field label="Phí dịch vụ / tháng" value={service} onChangeText={(value) => setService(value.replace(/[^\d]/g, ''))} placeholder="150000" keyboardType="numeric" />
              <Field label="Thỏa thuận bổ sung" value={additionalTerms} onChangeText={setAdditionalTerms} placeholder="Nội dung đã thống nhất thêm giữa hai bên..." multiline />
            </View>
          </>
        ) : <View style={styles.notice}><Text style={styles.sectionTitle}>Chưa có phòng trống</Text><Text style={styles.muted}>Hãy đăng phòng và chuyển phòng sang trạng thái còn trống trước khi tạo hợp đồng.</Text></View>}

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {rooms.length ? <Pressable disabled={saving || loading || !tenant} onPress={() => void submit()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (saving || !tenant) && styles.disabled]}><Text style={styles.primaryText}>{saving ? 'Đang tạo hợp đồng...' : 'Tạo hợp đồng điện tử'}</Text></Pressable> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream }, content: { padding: 20, paddingBottom: 40, gap: 14 }, loader: { padding: 36 }, back: { alignSelf: 'flex-start', paddingVertical: 8 }, backText: { color: colors.green, fontWeight: '700', fontSize: 15 }, eyebrow: { color: colors.orange, fontWeight: '800', fontSize: 12, letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: -8 }, card: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.white, padding: 16, gap: 14 }, sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' }, field: { gap: 7 }, label: { color: colors.ink, fontSize: 14, fontWeight: '700' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 13, color: colors.ink, backgroundColor: colors.white, fontSize: 15 }, multiline: { minHeight: 110, paddingTop: 12 }, row: { flexDirection: 'row', gap: 10 }, half: { flex: 1 }, roomOption: { flexDirection: 'row', gap: 11, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 11 }, roomSelected: { borderColor: colors.green, backgroundColor: '#f4f8f0' }, radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 2 }, radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green }, roomCopy: { flex: 1, gap: 4 }, roomTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' }, muted: { color: colors.muted, fontSize: 13, lineHeight: 19 }, price: { color: colors.green, fontSize: 14, fontWeight: '800' }, lookupButton: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.green, alignItems: 'center', justifyContent: 'center' }, lookupText: { color: colors.green, fontSize: 14, fontWeight: '800' }, tenantBanner: { padding: 12, borderRadius: 10, backgroundColor: '#eef4e9', gap: 3 }, tenantName: { color: colors.green, fontSize: 15, fontWeight: '800' }, notice: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.white, padding: 16, gap: 9 }, error: { borderRadius: 10, backgroundColor: '#fcefed', color: colors.red, padding: 12, fontSize: 14, lineHeight: 20 }, primaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 3 }, primaryText: { color: colors.white, fontSize: 16, fontWeight: '800' }, pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.55 },
});
