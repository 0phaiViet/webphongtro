import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Check, LogOut, ShieldCheck, X } from 'lucide-react-native';

import { Brand } from '@/components/brand';
import { useAuth } from '@/contexts/auth-context';
import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';
import { imageUrl } from '@/services/rooms';

type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'hidden' | 'all';
interface ModerationRoom { id: number; title: string; address: string; district: string; image: string; price: number; area: number; owner: string; ownerEmail: string; reviewStatus: Exclude<ReviewStatus, 'all'>; submissionVersion: number; checks?: { level: string; message: string }[] }
interface ReviewStats { total: number; pending: number; approved: number; rejected: number; hidden: number; totalUsers: number; disabledUsers: number; activeRentals: number; pendingPayments: number; openSupportTickets: number; pendingAppointments: number }

const statusTabs: { id: ReviewStatus; label: string }[] = [
  { id: 'pending', label: 'Chờ duyệt' }, { id: 'approved', label: 'Đã duyệt' }, { id: 'rejected', label: 'Từ chối' }, { id: 'hidden', label: 'Đã ẩn' }, { id: 'all', label: 'Tất cả' },
];

export default function ModerationScreen() {
  const { user, signOut } = useAuth();
  const [status, setStatus] = useState<ReviewStatus>('pending');
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [rooms, setRooms] = useState<ModerationRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true); setError('');
    try {
      const [statsResponse, dataResponse] = await Promise.all([
        authenticatedFetch(`${API_BASE_URL}/admin/stats`),
        authenticatedFetch(`${API_BASE_URL}/admin/rooms?status=${status}&query=&page=1&size=15`),
      ]);
      if (!statsResponse.ok || !dataResponse.ok) throw new Error('Không tải được hàng đợi kiểm duyệt.');
      const nextStats = await statsResponse.json() as ReviewStats;
      setStats(nextStats);
      const page = await dataResponse.json() as { items: ModerationRoom[] };
      setRooms(page.items || []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được dữ liệu kiểm duyệt.'); }
    finally { setLoading(false); }
  }, [status, user]);
  useFocusEffect(useCallback(() => { if (!user) router.replace('/login'); else if (user.role !== 'admin') router.replace('/'); else void load(); }, [load, user]));

  async function review(room: ModerationRoom, action: 'approved' | 'rejected') {
    setBusy(room.id); setError('');
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/admin/rooms/${room.id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: action === 'approved' ? 'Tin đăng đã được kiểm duyệt.' : 'Tin đăng chưa đạt yêu cầu, vui lòng cập nhật lại thông tin.', version: room.submissionVersion }),
      });
      if (!response.ok) { const body = await response.json().catch(() => ({})) as { message?: string }; throw new Error(body.message || `Không cập nhật được tin (${response.status}).`); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không kiểm duyệt được tin.'); }
    finally { setBusy(0); }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}><Brand /><Pressable accessibilityRole="button" accessibilityLabel="Đăng xuất" onPress={() => void signOut().then(() => router.replace('/'))} style={styles.logout}><LogOut size={18} color="#285e47" /></Pressable></View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor="#285e47" />}>
        <View style={styles.eyebrowRow}><ShieldCheck size={15} color="#285e47" /><Text style={styles.eyebrow}>QUẢN TRỊ HỆ THỐNG</Text></View>
        <Text style={styles.title}>Kiểm duyệt tin</Text><Text style={styles.subtitle}>Xem lại thông tin phòng trước khi xuất hiện trên Trọ Vui.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/admin-users' as never)} style={[styles.action, styles.approve, styles.userManagementLink]}>
          <Text style={styles.approveText}>{'Qu\u1ea3n l\u00fd t\u00e0i kho\u1ea3n ng\u01b0\u1eddi d\u00f9ng'}</Text>
        </Pressable>
        <View style={styles.metrics}>
          <Metric label="Chờ duyệt" value={stats?.pending} highlight /><Metric label="Đã duyệt" value={stats?.approved} /><Metric label="Từ chối" value={stats?.rejected} />
        </View>
        <View style={styles.metrics}>
          <Metric label="Tài khoản" value={stats?.totalUsers} /><Metric label="Đang thuê" value={stats?.activeRentals} /><Metric label="Đã khóa" value={stats?.disabledUsers} />
        </View>
        <View style={styles.metrics}>
          <Metric label="Thanh toán chờ" value={stats?.pendingPayments} /><Metric label="Hỗ trợ mở" value={stats?.openSupportTickets} /><Metric label="Lịch xem chờ" value={stats?.pendingAppointments} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{statusTabs.map((tab) => <Pressable key={tab.id} onPress={() => setStatus(tab.id)} style={[styles.tab, status === tab.id && styles.activeTab]}><Text style={[styles.tabText, status === tab.id && styles.activeTabText]}>{tab.label}</Text></Pressable>)}</ScrollView>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator size="large" color="#285e47" style={{ marginTop: 36 }} /> : rooms.length ? rooms.map((room) => (
          <View key={room.id} style={styles.card}>
            {imageUrl(room.image) ? <Image source={{ uri: imageUrl(room.image)! }} style={styles.image} /> : null}
            <Text style={styles.roomTitle}>{room.title}</Text><Text style={styles.body}>{room.address}, {room.district}</Text>
            <Text style={styles.body}>{new Intl.NumberFormat('vi-VN').format(room.price)} đ/tháng · {room.area} m²</Text>
            <View style={styles.owner}><Text style={styles.ownerName}>{room.owner}</Text><Text style={styles.body}>{room.ownerEmail}</Text></View>
            {room.checks?.map((check, index) => <Text key={index} style={styles.check}>{check.level === 'warning' ? '• ' : '✓ '}{check.message}</Text>)}
            {status === 'pending' ? <View style={styles.actions}><Pressable disabled={Boolean(busy)} onPress={() => void review(room, 'rejected')} style={[styles.action, styles.reject]}><X size={17} color="#9e4638" /><Text style={styles.rejectText}>Từ chối</Text></Pressable><Pressable disabled={Boolean(busy)} onPress={() => void review(room, 'approved')} style={[styles.action, styles.approve]}>{busy === room.id ? <ActivityIndicator color="#fff" size="small" /> : <><Check size={17} color="#fff" /><Text style={styles.approveText}>Duyệt tin</Text></>}</Pressable></View> : null}
          </View>
        )) : <View style={styles.empty}><Text style={styles.emptyTitle}>Không có tin trong danh sách này</Text><Text style={styles.subtitle}>Chọn trạng thái khác hoặc tải lại sau.</Text></View>}
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({ label, value, highlight = false }: { label: string; value?: number; highlight?: boolean }) { return <View style={[styles.metric, highlight && styles.highlightMetric]}><Text style={styles.metricValue}>{value ?? '—'}</Text><Text style={styles.metricLabel}>{label}</Text></View>; }

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#f8faf8' }, header: { minHeight: 63, marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#e8ece7' }, logout: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e8ece7', borderRadius: 12, backgroundColor: '#fff' }, content: { padding: 20, paddingBottom: 24 }, eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 18 }, eyebrow: { color: '#718273', fontSize: 11, fontWeight: '800', letterSpacing: 1 }, title: { color: '#203e30', fontSize: 27, fontWeight: '800', marginTop: 7 }, subtitle: { color: '#738176', fontSize: 13, lineHeight: 20, marginTop: 6, marginBottom: 15 }, metrics: { flexDirection: 'row', gap: 8, marginBottom: 15 }, metric: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7', borderRadius: 12, padding: 12 }, highlightMetric: { backgroundColor: '#edf4e8', borderColor: '#d3e2ce' }, metricValue: { color: '#285e47', fontSize: 21, fontWeight: '800' }, metricLabel: { color: '#738176', fontSize: 10, marginTop: 3 }, tabs: { gap: 7, paddingBottom: 13 }, tab: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7' }, activeTab: { backgroundColor: '#285e47', borderColor: '#285e47' }, tabText: { color: '#738176', fontSize: 12, fontWeight: '600' }, activeTabText: { color: '#fff', fontWeight: '700' }, card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7', borderRadius: 15, overflow: 'hidden', marginBottom: 13, padding: 14 }, image: { width: '100%', height: 175, borderRadius: 11, marginBottom: 12, backgroundColor: '#eef2ed' }, roomTitle: { color: '#203e30', fontSize: 16, lineHeight: 22, fontWeight: '800' }, body: { color: '#738176', fontSize: 12, lineHeight: 18, marginTop: 4 }, owner: { borderTopWidth: 1, borderColor: '#eef1ed', marginTop: 10, paddingTop: 9 }, ownerName: { color: '#203e30', fontSize: 13, fontWeight: '700' }, check: { color: '#8a713b', fontSize: 12, lineHeight: 18, marginTop: 7 }, actions: { flexDirection: 'row', gap: 9, marginTop: 13 }, action: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 11, elevation: 2 }, reject: { backgroundColor: '#fcefed', borderWidth: 1, borderColor: '#f0d3cd' }, rejectText: { color: '#9e4638', fontSize: 13, fontWeight: '700' }, approve: { backgroundColor: '#285e47' }, approveText: { color: '#fff', fontSize: 13, fontWeight: '700' }, userManagementLink: { flex: 0, marginBottom: 12 }, empty: { backgroundColor: '#fff', borderRadius: 14, padding: 19, alignItems: 'center' }, emptyTitle: { color: '#203e30', fontSize: 15, fontWeight: '700' }, error: { color: '#9e4638', fontSize: 13, padding: 11, marginBottom: 10, backgroundColor: '#fcefed', borderRadius: 10 } });
