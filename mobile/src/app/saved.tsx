import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, router } from 'expo-router';
import { Heart } from 'lucide-react-native';

import { Brand } from '@/components/brand';
import { RoomCard } from '@/components/room-card';
import { useAuth } from '@/contexts/auth-context';
import { getFavoriteRoomIds, setFavoriteRoom } from '@/services/favorites';
import { getRooms, type Room } from '@/services/rooms';

export default function SavedRoomsScreen() {
  const { user } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedRoomIds, setSavedRoomIds] = useState<Set<number>>(new Set());
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ids, all] = await Promise.all([getFavoriteRoomIds(), getRooms()]);
      const saved = new Set(ids.map(Number));
      setSavedRoomIds(saved);
      setRooms(all.filter((room) => saved.has(room.id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được phòng đã lưu.');
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { if (!user) router.replace('/login'); else if (user.role !== 'tenant') router.replace('/'); else void load(); }, [load, user]));

  async function removeFavorite(id: number) {
    try {
      await setFavoriteRoom(id, false);
      setSavedRoomIds((current) => { const next = new Set(current); next.delete(id); return next; });
      setRooms((current) => current.filter((room) => room.id !== id));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không thể bỏ lưu phòng.');
    }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor="#285e47" />}>
        <View style={styles.header}><Brand /><Heart size={22} color="#b77b38" /></View>
        <Text style={styles.eyebrow}>DANH SÁCH CỦA BẠN</Text>
        <Text style={styles.title}>Phòng đã lưu</Text>
        <Text style={styles.subtitle}>Những căn phòng bạn muốn xem lại.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator size="large" color="#285e47" style={styles.loader} /> : rooms.length ? rooms.map((room) => <RoomCard key={room.id} room={room} saved={savedRoomIds.has(room.id)} onToggleFavorite={(item) => void removeFavorite(item.id)} />) : <View style={styles.empty}><Text style={styles.emptyTitle}>Chưa có phòng nào được lưu</Text><Text style={styles.subtitle}>Khám phá phòng và chạm biểu tượng trái tim để lưu tin bạn thích.</Text></View>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#f8faf8' }, content: { paddingHorizontal: 20, paddingBottom: 20 }, header: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#e8ece7', marginBottom: 22 }, eyebrow: { color: '#8c9a8e', fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 }, title: { color: '#203e30', fontSize: 27, fontWeight: '800' }, subtitle: { color: '#738176', fontSize: 14, lineHeight: 21, marginTop: 7, marginBottom: 18 }, loader: { marginTop: 50 }, empty: { padding: 22, alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7', borderRadius: 14 }, emptyTitle: { color: '#203e30', fontSize: 16, fontWeight: '700' }, error: { color: '#9e4638', fontSize: 14, padding: 12 } });
