import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Search, ShieldCheck } from 'lucide-react-native';

import { Brand } from '@/components/brand';
import { useAuth } from '@/contexts/auth-context';
import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';

type RoleFilter = 'all' | 'tenant' | 'landlord' | 'admin';
type StatusFilter = 'all' | 'active' | 'disabled';
interface AdminUser { id: number; name: string; email: string; phone: string; role: Exclude<RoleFilter, 'all'>; accountStatus: Exclude<StatusFilter, 'all'>; createdAt: string; roomCount: number; activeRentals: number }
interface AdminAction { id: number; action: string; reason: string; createdAt: string; adminName: string; adminEmail: string }

const roleLabel: Record<Exclude<RoleFilter, 'all'>, string> = {
  tenant: 'Người thuê', landlord: 'Chủ trọ', admin: 'Quản trị viên',
};

export default function AdminUsersScreen() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [role, setRole] = useState<RoleFilter>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [actionsByUser, setActionsByUser] = useState<Record<number, AdminAction[]>>({});
  const [expandedUser, setExpandedUser] = useState<number | null>(null);
  const [reason, setReason] = useState('Rà soát tài khoản theo yêu cầu quản trị viên.');
  const [loading, setLoading] = useState(true);
  const [busyUser, setBusyUser] = useState<number | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ query: submittedQuery, role, status, page: String(page), size: '20' });
      const response = await authenticatedFetch(`${API_BASE_URL}/admin/users?${params.toString()}`);
      const body = await response.json().catch(() => ({})) as { items?: AdminUser[]; total?: number; message?: string };
      if (!response.ok) throw new Error(body.message || `Không tải được danh sách tài khoản (${response.status}).`);
      setUsers(body.items || []); setTotal(body.total || 0);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Không tải được danh sách tài khoản.'); }
    finally { setLoading(false); }
  }, [page, role, status, submittedQuery, user]);

  useFocusEffect(useCallback(() => {
    if (!user) router.replace('/login');
    else if (user.role !== 'admin') router.replace('/');
    else void load();
  }, [load, user]));

  async function loadActions(userId: number) {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/admin/users/${userId}`);
      const body = await response.json().catch(() => ({})) as { actions?: AdminAction[]; message?: string };
      if (!response.ok) throw new Error(body.message || 'Không tải được nhật ký quản trị.');
      setActionsByUser((current) => ({ ...current, [userId]: body.actions || [] }));
      setExpandedUser(userId);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Không tải được nhật ký quản trị.'); }
  }

  async function setAccountStatus(target: AdminUser, nextStatus: 'active' | 'disabled') {
    if (!reason.trim()) { setError('Nhập lý do trước khi cập nhật tài khoản.'); return; }
    setBusyUser(target.id); setError('');
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/admin/users/${target.id}/status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, reason: reason.trim() }),
      });
      const body = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(body.message || `Không cập nhật được tài khoản (${response.status}).`);
      await load();
      if (expandedUser === target.id) await loadActions(target.id);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Không cập nhật được tài khoản.'); }
    finally { setBusyUser(null); }
  }

  function confirmStatusChange(target: AdminUser) {
    const nextStatus = target.accountStatus === 'active' ? 'disabled' : 'active';
    Alert.alert(
      nextStatus === 'disabled' ? 'Khóa tài khoản?' : 'Mở khóa tài khoản?',
      nextStatus === 'disabled'
        ? `Tài khoản ${target.email} sẽ không thể đăng nhập. Các phiên mobile hiện tại cũng bị thu hồi.`
        : `Cho phép ${target.email} đăng nhập và sử dụng dịch vụ trở lại?`,
      [
        { text: 'Hủy', style: 'cancel' },
        { text: nextStatus === 'disabled' ? 'Khóa tài khoản' : 'Mở khóa', style: nextStatus === 'disabled' ? 'destructive' : 'default', onPress: () => void setAccountStatus(target, nextStatus) },
      ],
    );
  }

  function applyFilters() { setPage(1); setSubmittedQuery(query.trim()); }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={styles.iconButton}><ArrowLeft size={20} color={colors.green} /></Pressable>
        <Brand />
        <View style={styles.iconButton}><ShieldCheck size={20} color={colors.green} /></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={colors.green} />}>
        <Text style={styles.eyebrow}>QUẢN TRỊ HỆ THỐNG</Text>
        <Text style={styles.title}>Tài khoản người dùng</Text>
        <Text style={styles.subtitle}>Tra cứu tài khoản, rà soát trạng thái và xem lịch sử xử lý của quản trị viên.</Text>

        <View style={styles.searchRow}>
          <TextInput value={query} onChangeText={setQuery} onSubmitEditing={applyFilters} placeholder="Tên, email hoặc số điện thoại" placeholderTextColor={colors.muted} returnKeyType="search" style={styles.searchInput} />
          <Pressable accessibilityRole="button" accessibilityLabel="Tìm tài khoản" onPress={applyFilters} style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}><Search size={19} color="#fff" /></Pressable>
        </View>
        <FilterRow label="Trạng thái" options={[
          { id: 'all', label: 'Tất cả' }, { id: 'active', label: 'Đang hoạt động' }, { id: 'disabled', label: 'Đã khóa' },
        ]} value={status} onChange={(value) => { setStatus(value as StatusFilter); setPage(1); }} />
        <FilterRow label="Vai trò" options={[
          { id: 'all', label: 'Tất cả' }, { id: 'tenant', label: 'Người thuê' }, { id: 'landlord', label: 'Chủ trọ' }, { id: 'admin', label: 'Admin' },
        ]} value={role} onChange={(value) => { setRole(value as RoleFilter); setPage(1); }} />
        <Text style={styles.resultCount}>{total} tài khoản phù hợp · trang {page}</Text>
        <TextInput value={reason} onChangeText={setReason} placeholder="Lý do khóa/mở tài khoản (được lưu nhật ký)" placeholderTextColor={colors.muted} maxLength={500} style={styles.reasonInput} />

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator size="large" color={colors.green} style={styles.loader} /> : users.length ? users.map((account) => (
          <View key={account.id} style={styles.card}>
            <View style={styles.cardHeading}>
              <View style={styles.personMark}><Text style={styles.personInitial}>{account.name.trim().charAt(0).toLocaleUpperCase('vi-VN') || '?'}</Text></View>
              <View style={styles.personInfo}><Text style={styles.name}>{account.name}</Text><Text style={styles.meta}>{roleLabel[account.role]}</Text></View>
              <Text style={[styles.status, account.accountStatus === 'active' ? styles.activeStatus : styles.disabledStatus]}>{account.accountStatus === 'active' ? 'Hoạt động' : 'Đã khóa'}</Text>
            </View>
            <Text style={styles.body}>{account.email}</Text>
            {account.phone ? <Text style={styles.body}>{account.phone}</Text> : null}
            <Text style={styles.body}>{account.roomCount} phòng đăng · {account.activeRentals} hợp đồng đang thuê</Text>
            <Text style={styles.meta}>Ngày tham gia: {new Date(account.createdAt).toLocaleDateString('vi-VN')}</Text>

            <View style={styles.actions}>
              {account.role !== 'admin' ? <Pressable accessibilityRole="button" disabled={busyUser !== null} onPress={() => confirmStatusChange(account)} style={({ pressed }) => [styles.actionButton, account.accountStatus === 'active' ? styles.dangerButton : styles.primaryButton, pressed && styles.pressed, busyUser === account.id && styles.dimmed]}>
                {busyUser === account.id ? <ActivityIndicator size="small" color={account.accountStatus === 'active' ? colors.red : '#fff'} /> : <Text style={[styles.actionText, account.accountStatus === 'active' && styles.dangerText]}>{account.accountStatus === 'active' ? 'Khóa tài khoản' : 'Mở khóa'}</Text>}
              </Pressable> : <View style={styles.adminLocked}><Text style={styles.meta}>Tài khoản quản trị được bảo vệ</Text></View>}
              <Pressable accessibilityRole="button" onPress={() => expandedUser === account.id ? setExpandedUser(null) : void loadActions(account.id)} style={({ pressed }) => [styles.actionButton, styles.secondaryButton, pressed && styles.pressed]}>
                <Text style={styles.secondaryText}>{expandedUser === account.id ? 'Ẩn nhật ký' : 'Nhật ký quản trị'}</Text>
              </Pressable>
            </View>

            {expandedUser === account.id ? <View style={styles.auditBox}>
              <Text style={styles.auditTitle}>Lịch sử xử lý</Text>
              {(actionsByUser[account.id] || []).length ? actionsByUser[account.id].map((action) => (
                <View key={action.id} style={styles.auditEntry}>
                  <Text style={styles.auditAction}>{action.action === 'account_disabled' ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản'}</Text>
                  <Text style={styles.meta}>{action.adminName} · {new Date(action.createdAt).toLocaleString('vi-VN')}</Text>
                  <Text style={styles.body}>{action.reason}</Text>
                </View>
              )) : <Text style={styles.meta}>Chưa có thao tác quản trị.</Text>}
            </View> : null}
          </View>
        )) : <View style={styles.empty}><Text style={styles.name}>Không tìm thấy tài khoản</Text><Text style={styles.meta}>Hãy thử đổi từ khóa hoặc bộ lọc.</Text></View>}

        <View style={styles.pagination}>
          <Pressable disabled={page <= 1 || loading} onPress={() => setPage((current) => Math.max(1, current - 1))} style={[styles.pageButton, (page <= 1 || loading) && styles.dimmed]}><Text style={styles.secondaryText}>Trang trước</Text></Pressable>
          <Pressable disabled={page * 20 >= total || loading} onPress={() => setPage((current) => current + 1)} style={[styles.pageButton, (page * 20 >= total || loading) && styles.dimmed]}><Text style={styles.secondaryText}>Trang sau</Text></Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FilterRow({ label, options, value, onChange }: { label: string; options: { id: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return <View style={styles.filterBlock}>
    <Text style={styles.filterLabel}>{label}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {options.map((option) => <Pressable key={option.id} onPress={() => onChange(option.id)} style={[styles.filter, option.id === value && styles.filterActive]}><Text style={[styles.filterText, option.id === value && styles.filterTextActive]}>{option.label}</Text></Pressable>)}
    </ScrollView>
  </View>;
}

const colors = { green: '#285e47', ink: '#203e30', muted: '#77857b', line: '#e3eadc', cream: '#f8faf8', red: '#9e4638' };
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  header: { minHeight: 62, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#e8ece7' },
  iconButton: { width: 40, height: 40, borderWidth: 1, borderColor: colors.line, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  content: { padding: 18, paddingBottom: 35 },
  eyebrow: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 17 },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800', marginTop: 6 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 17 },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  searchInput: { flex: 1, minHeight: 46, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 11, backgroundColor: '#fff', color: colors.ink, fontSize: 13 },
  searchButton: { width: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, elevation: 2 },
  filterBlock: { marginTop: 8 }, filterLabel: { color: colors.ink, fontSize: 12, fontWeight: '700', marginBottom: 6 }, filters: { gap: 7 },
  filter: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff' },
  filterActive: { backgroundColor: colors.green, borderColor: colors.green }, filterText: { color: colors.muted, fontSize: 11, fontWeight: '600' }, filterTextActive: { color: '#fff' },
  resultCount: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 14 },
  reasonInput: { minHeight: 44, paddingHorizontal: 12, marginTop: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: '#fff', color: colors.ink, fontSize: 12 },
  error: { color: colors.red, backgroundColor: '#fcefed', borderRadius: 10, padding: 11, fontSize: 13, marginTop: 12 }, loader: { marginTop: 30 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7', borderRadius: 14, padding: 14, marginTop: 12 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 7 }, personMark: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#edf4e8', alignItems: 'center', justifyContent: 'center' }, personInitial: { color: colors.green, fontSize: 17, fontWeight: '800' },
  personInfo: { flex: 1 }, name: { color: colors.ink, fontSize: 14, fontWeight: '800' }, meta: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 2 }, body: { color: colors.ink, fontSize: 12, lineHeight: 18, marginTop: 5 },
  status: { overflow: 'hidden', borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5, fontSize: 10, fontWeight: '700' }, activeStatus: { color: colors.green, backgroundColor: '#edf4e8' }, disabledStatus: { color: colors.red, backgroundColor: '#fcefed' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 13 }, actionButton: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, elevation: 1 },
  primaryButton: { backgroundColor: colors.green }, dangerButton: { backgroundColor: '#fcefed', borderWidth: 1, borderColor: '#f0d3cd' }, secondaryButton: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  actionText: { color: '#fff', fontSize: 11, fontWeight: '700' }, dangerText: { color: colors.red }, secondaryText: { color: colors.green, fontSize: 11, fontWeight: '700' }, adminLocked: { flex: 1, justifyContent: 'center' },
  auditBox: { backgroundColor: '#f8faf8', borderRadius: 10, padding: 11, marginTop: 12 }, auditTitle: { color: colors.ink, fontSize: 12, fontWeight: '800', marginBottom: 4 }, auditEntry: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 7, marginTop: 7 }, auditAction: { color: colors.green, fontSize: 11, fontWeight: '700' },
  empty: { backgroundColor: '#fff', borderRadius: 12, alignItems: 'center', padding: 20, marginTop: 12 }, pagination: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }, pageButton: { minHeight: 40, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }, dimmed: { opacity: 0.45 }, pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
});
