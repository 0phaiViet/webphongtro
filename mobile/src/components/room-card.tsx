import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { Heart } from 'lucide-react-native';

import { formatPrice, imageUrl, type Room } from '@/services/rooms';

const colors = {
  ink: '#203e30',
  green: '#285e47',
  muted: '#839087',
  cream: '#f8faf8',
  line: '#e3eadc',
  white: '#ffffff',
};

export function RoomCard({ room, saved = false, onToggleFavorite }: { room: Room; saved?: boolean; onToggleFavorite?: (room: Room) => void }) {
  const uri = imageUrl(room.image);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Xem phòng ${room.title}`}
      onPress={() => router.push({ pathname: '/room/[id]', params: { id: String(room.id) } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.image} />
      ) : (
        <View style={styles.imageFallback} />
      )}
      {onToggleFavorite ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Bỏ lưu phòng' : 'Lưu phòng'}
          accessibilityState={{ checked: saved }}
          onPress={(event) => { event.stopPropagation(); onToggleFavorite(room); }}
          style={({ pressed }) => [styles.favoriteButton, pressed && styles.favoritePressed]}>
          <Heart size={20} strokeWidth={2} color={saved ? '#b04b48' : colors.ink} fill={saved ? '#b04b48' : 'transparent'} />
        </Pressable>
      ) : null}
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text numberOfLines={2} style={styles.title}>
            {room.title}
          </Text>
          {room.tag ? <Text style={styles.tag}>{room.tag}</Text> : null}
        </View>
        <Text numberOfLines={2} style={styles.address}>
          {room.address}, {room.district}
        </Text>
        <View style={styles.footer}>
          <Text style={styles.price}>{formatPrice(room.price)}/tháng</Text>
          <Text style={styles.area}>{room.area} m²</Text>
        </View>
        <Text numberOfLines={1} style={styles.meta}>
          {room.type} {room.code ? ` · ${room.code}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 16,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  favoriteButton: { position: 'absolute', top: 12, right: 12, zIndex: 2, width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffffed', borderWidth: 1, borderColor: '#e8ece7', elevation: 3, shadowColor: '#203e30', shadowOpacity: 0.14, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  favoritePressed: { opacity: 0.8, transform: [{ scale: 0.92 }] },
  pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
  image: { width: '100%', height: 190, backgroundColor: colors.cream },
  imageFallback: { height: 190, backgroundColor: '#e3eadf' },
  body: { padding: 16, gap: 7 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: { flex: 1, color: colors.ink, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  tag: {
    overflow: 'hidden',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
    color: colors.green,
    backgroundColor: '#eef4e9',
    fontSize: 11,
    fontWeight: '700',
  },
  address: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  footer: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 3 },
  price: { color: colors.green, fontSize: 17, fontWeight: '800' },
  area: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
