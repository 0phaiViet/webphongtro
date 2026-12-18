import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, useFocusEffect, type Href } from 'expo-router';
import { ArrowDownUp, Bell, LogOut, UserRound } from 'lucide-react-native';

import { RoomCard } from '@/components/room-card';
import { Brand } from '@/components/brand';
import { useAuth } from '@/contexts/auth-context';
import { getRooms, type Room } from '@/services/rooms';
import { getFavoriteRoomIds, setFavoriteRoom } from '@/services/favorites';
import { getNotifications } from '@/services/account';

const colors = {
  ink: '#203e30',
  green: '#285e47',
  muted: '#839087',
  cream: '#f8faf8',
  line: '#e3eadc',
  white: '#ffffff',
  orange: '#d8894c',
};

const quickFilters = [
  { id: 'all', label: 'T\u1ea5t c\u1ea3', amenity: '' },
  { id: 'under3', label: 'D\u01b0\u1edbi 3 tri\u1ec7u', amenity: '' },
  { id: 'furnished', label: '\u0110\u1ea7y \u0111\u1ee7 n\u1ed9i th\u1ea5t', amenity: 'N\u1ed9i th\u1ea5t' },
  { id: 'mezzanine', label: 'C\u00f3 g\u00e1c l\u1eedng', amenity: 'G\u00e1c l\u1eedng' },
  { id: 'balcony', label: 'C\u00f3 ban c\u00f4ng', amenity: 'Ban c\u00f4ng' },
];

export default function HomeScreen() {
  const { user, loading: authLoading, signOut } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [savedRoomIds, setSavedRoomIds] = useState<Set<number>>(new Set());
  const [quickFilter, setQuickFilter] = useState('all');
  const [sortByPrice, setSortByPrice] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const requestNumber = useRef(0);

  const visibleRooms = useMemo(() => {
    const selected = quickFilters.find((filter) => filter.id === quickFilter);
    const matches = rooms.filter((room) => quickFilter === 'under3'
      ? room.price < 3_000_000
      : !selected?.amenity || room.amenities.includes(selected.amenity));
    return sortByPrice ? [...matches].sort((a, b) => a.price - b.price) : matches;
  }, [quickFilter, rooms, sortByPrice]);

  const load = useCallback(async (search: string, pullToRefresh = false) => {
    const currentRequest = ++requestNumber.current;
    if (pullToRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await getRooms(search);
      if (currentRequest === requestNumber.current) setRooms(result);
    } catch (problem) {
      if (currentRequest === requestNumber.current) {
        setError(problem instanceof Error ? problem.message : 'Không tải được danh sách phòng.');
      }
    } finally {
      if (currentRequest === requestNumber.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(query), query ? 350 : 0);
    return () => clearTimeout(timer);
  }, [load, query]);

  useEffect(() => {
    if (!authLoading && user && user.role !== 'tenant') router.replace('/account?section=overview');
  }, [authLoading, user]);

  useEffect(() => {
    let active = true;
    if (user?.role !== 'tenant') {
      setSavedRoomIds(new Set());
      return () => { active = false; };
    }
    void getFavoriteRoomIds()
      .then((ids) => { if (active) setSavedRoomIds(new Set(ids.map(Number))); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [user]);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (user?.role !== 'tenant') {
      setUnreadCount(0);
      return () => { active = false; };
    }
    void getNotifications()
      .then((result) => { if (active) setUnreadCount(result.unreadCount); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [user]));

  async function toggleFavorite(room: Room) {
    if (!user) { router.push('/login'); return; }
    if (user.role !== 'tenant') return;
    const wasSaved = savedRoomIds.has(room.id);
    setSavedRoomIds((current) => {
      const next = new Set(current);
      if (wasSaved) next.delete(room.id); else next.add(room.id);
      return next;
    });
    try {
      await setFavoriteRoom(room.id, !wasSaved);
    } catch (problem) {
      setSavedRoomIds((current) => {
        const next = new Set(current);
        if (wasSaved) next.add(room.id); else next.delete(room.id);
        return next;
      });
      setError(problem instanceof Error ? problem.message : 'Không cập nhật được danh sách phòng đã lưu.');
    }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <StatusBar style="dark" />
      <FlatList
        data={visibleRooms}
        keyExtractor={(room) => String(room.id)}
        renderItem={({ item }) => <RoomCard room={item} saved={savedRoomIds.has(item.id)} onToggleFavorite={toggleFavorite} />}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(query, true)}
            tintColor={colors.green}
          />
        }
        ListHeaderComponent={
          <View>
            <View style={styles.brandRow}><Brand /></View>
            <View style={styles.authRow}>
              {user ? (
                <>
                  <Text numberOfLines={1} style={styles.accountName}>{user.name}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={'\u0054h\u00f4ng b\u00e1o, ' + unreadCount + ' ch\u01b0a \u0111\u1ecdc'} onPress={() => router.push('/account?section=notifications' as Href)} style={({ pressed }) => [styles.iconButton, pressed && styles.authPressed]}>
                    <Bell size={20} strokeWidth={1.9} color={colors.green} />
                    {unreadCount > 0 ? <View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text></View> : null}
                  </Pressable>
                  {user.role !== 'admin' ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={'\u0054rang c\u00e1 nh\u00e2n'} onPress={() => router.push('/profile')} style={({ pressed }) => [styles.iconButton, pressed && styles.authPressed]}>
                      <UserRound size={19} strokeWidth={1.9} color={colors.green} />
                    </Pressable>
                  ) : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={'\u0110\u0103ng xu\u1ea5t'} onPress={() => void signOut().then(() => router.replace('/'))} style={({ pressed }) => [styles.iconButton, pressed && styles.authPressed]}>
                    <LogOut size={18} strokeWidth={1.9} color={colors.muted} />
                  </Pressable>
                </>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => router.push('/login')} style={({ pressed }) => [styles.authButton, pressed && styles.authPressed]}>
                  <Text style={styles.authButtonText}>{authLoading ? '...' : 'Đăng nhập'}</Text>
                </Pressable>
              )}
            </View>
            <View style={styles.intro}>
              <Text style={styles.eyebrow}>KHÁM PHÁ PHÒNG TRỌ</Text>
              <Text style={styles.heading}>Một chốn ở{'\n'}vừa ý đang chờ.</Text>
              <Text style={styles.description}>
                Tìm theo tên phòng, địa chỉ hoặc khu vực bạn muốn sống.
              </Text>
            </View>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Thử tìm Hà Nội, ban công, P001..."
              placeholderTextColor="#8b958c"
              returnKeyType="search"
              style={styles.searchInput}
              accessibilityLabel="Tìm phòng theo tên, địa chỉ hoặc khu vực"
            />
            <View style={styles.filterHeader}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickFilters}>
                {quickFilters.map((filter) => (
                  <Pressable key={filter.id} accessibilityRole="button" accessibilityState={{ selected: quickFilter === filter.id }} onPress={() => setQuickFilter(filter.id)} style={({ pressed }) => [styles.filterChip, quickFilter === filter.id && styles.filterChipActive, pressed && styles.authPressed]}>
                    <Text style={[styles.filterChipText, quickFilter === filter.id && styles.filterChipTextActive]}>{filter.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable accessibilityRole="button" accessibilityLabel={sortByPrice ? 'Sắp xếp: giá tăng dần' : 'Sắp xếp: phù hợp'} onPress={() => setSortByPrice((current) => !current)} style={({ pressed }) => [styles.sortButton, pressed && styles.authPressed]}>
                <ArrowDownUp size={16} color={colors.green} />
                <Text style={styles.sortText}>{sortByPrice ? 'Giá thấp' : 'Sắp xếp'}</Text>
              </Pressable>
            </View>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Phòng đang trống</Text>
                <Text style={styles.sectionHint}>
                  {visibleRooms.length ? `${visibleRooms.length} phòng phù hợp` : 'Phòng được chủ trọ đăng'}
                </Text>
              </View>
              <Text style={styles.sectionIcon}>⌂</Text>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            {loading ? (
              <ActivityIndicator color={colors.green} size="large" />
            ) : (
              <>
                <Text style={styles.emptyIcon}>⌂</Text>
                <Text style={styles.emptyTitle}>
                  {error ? 'Chưa kết nối được' : 'Chưa tìm thấy phòng phù hợp'}
                </Text>
                <Text style={styles.emptyText}>
                  {error
                    ? 'Kéo xuống để thử tải lại danh sách.'
                    : 'Thử tìm với từ khóa hoặc khu vực khác nhé.'}
                </Text>
              </>
            )}
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.cream },
  listContent: { paddingHorizontal: 20, paddingBottom: 28 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingTop: 8 },
  brandMark: {
    position: 'relative',
    width: 42,
    height: 42,
    borderRadius: 15,
    borderBottomLeftRadius: 6,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-3deg' }],
  },
  brandMarkText: { color: '#fff8e9', fontSize: 28, lineHeight: 32, fontWeight: '700' },
  brandSpark: { position: 'absolute', color: '#d4a957', fontSize: 10, top: 2, right: 5 },
  brandName: { color: colors.green, fontSize: 25, fontWeight: '800', letterSpacing: -1.1 },
  brandAccent: { color: '#b77b38', fontWeight: '600' },
  brandRegistered: { color: '#b77b38', fontSize: 8, fontWeight: '600' },
  authRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  accountName: { color: colors.ink, fontSize: 12, fontWeight: '700', maxWidth: 140, marginRight: 'auto' },
  iconButton: { position: 'relative', width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', elevation: 2, shadowColor: '#204b36', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  notificationBadge: { position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  notificationBadgeText: { color: colors.white, fontSize: 9, lineHeight: 12, fontWeight: '800', textAlign: 'center' },
  authButton: { minHeight: 34, paddingHorizontal: 13, borderRadius: 8, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 2, shadowColor: '#204b36', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  authButtonText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  authPressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  intro: { paddingTop: 30, paddingBottom: 18 },
  eyebrow: { color: colors.orange, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  heading: { color: colors.ink, fontSize: 34, lineHeight: 40, fontWeight: '800', marginTop: 8 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 10, maxWidth: 330 },
  searchInput: {
    height: 54,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    backgroundColor: colors.white,
    color: colors.ink,
    paddingHorizontal: 16,
    fontSize: 14,
  },
  filterHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  quickFilters: { alignItems: 'center', gap: 7, paddingRight: 3 },
  filterChip: { minHeight: 35, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  filterChipActive: { backgroundColor: '#edf4e8', borderColor: '#d7e3d1' },
  filterChipText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  filterChipTextActive: { color: '#315c36', fontWeight: '700' },
  sortButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white, paddingHorizontal: 8 },
  sortText: { color: colors.green, fontSize: 11, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 27,
    marginBottom: 14,
  },
  sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  sectionHint: { color: colors.muted, fontSize: 12, marginTop: 3 },
  sectionIcon: { color: colors.green, fontSize: 27, fontWeight: '700' },
  error: {
    color: '#9e4638',
    backgroundColor: '#fbeeea',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    fontSize: 13,
  },
  emptyState: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 48 },
  emptyIcon: { color: colors.green, fontSize: 40 },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: 14 },
  emptyText: {
    color: colors.muted,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 7,
  },
});
