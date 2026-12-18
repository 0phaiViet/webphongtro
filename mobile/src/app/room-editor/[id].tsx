import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getAccessToken } from '@/services/auth';
import { getRoom, imageUrl, saveManagedRoom, type Room, type RoomPhotoDraft } from '@/services/rooms';

const colors = { ink: '#203e30', green: '#285e47', muted: '#738176', cream: '#f8faf8', line: '#e3eadc', white: '#fff', orange: '#d8894c', red: '#9e4638' };
const types = ['Phòng trọ', 'Studio', 'Căn hộ mini'];
const amenityOptions = ['Ban công', 'Chỗ để xe', 'Máy lạnh', 'Máy giặt', 'Tủ lạnh', 'Wifi', 'Bếp riêng', 'Thang máy', 'Gác lửng', 'Cửa sổ'];

type Draft = {
  title: string;
  address: string;
  district: string;
  mapUrl: string;
  price: string;
  area: string;
  type: string;
  amenities: string[];
  tag: string;
  status: Room['status'];
  description: string;
};

const emptyDraft: Draft = { title: '', address: '', district: '', mapUrl: '', price: '', area: '', type: types[0], amenities: [], tag: '', status: 'available', description: '' };

function Field({ label, value, onChangeText, placeholder, multiline = false, keyboardType }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; multiline?: boolean; keyboardType?: 'default' | 'numeric' | 'decimal-pad' }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#96a197" keyboardType={keyboardType} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multiline]} />
    </View>
  );
}

export default function RoomEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const roomId = id && id !== 'new' ? Number(id) : undefined;
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [photos, setPhotos] = useState<RoomPhotoDraft[]>([]);
  const [thumbnail, setThumbnail] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(roomId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void getAccessToken().then((value) => { if (active) setToken(value); });
    if (roomId) {
      void getRoom(String(roomId)).then((room) => {
        if (!active) return;
        setDraft({ title: room.title, address: room.address, district: room.district, mapUrl: room.mapUrl || '', price: String(room.price), area: String(room.area), type: room.type, amenities: room.amenities || [], tag: room.tag || '', status: room.status, description: room.description || '' });
        setPhotos((room.images || []).map((photo) => ({ uri: imageUrl(photo.url) || '', existingId: photo.id })));
        setThumbnail(Math.max(0, (room.images || []).findIndex((photo) => photo.thumbnail)));
      }).catch((problem: unknown) => setError(problem instanceof Error ? problem.message : 'Không tải được thông tin phòng.')).finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  }, [roomId]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function addPhotos() {
    setError('');
    const remaining = 10 - photos.length;
    if (remaining <= 0) { setError('Mỗi phòng chỉ được tải tối đa 10 ảnh.'); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError('Hãy cấp quyền thư viện ảnh để chọn ảnh phòng.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining, quality: 1 });
    if (result.canceled) return;
    try {
      const prepared: RoomPhotoDraft[] = [];
      for (const asset of result.assets.slice(0, remaining)) {
        const sourceWidth = Math.max(1, asset.width || 1600);
        const sourceHeight = Math.max(1, asset.height || 1600);
        const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight));
        const targetSize = {
          width: Math.max(1, Math.round(sourceWidth * scale)),
          height: Math.max(1, Math.round(sourceHeight * scale)),
        };
        const source = await ImageManipulator.manipulate(asset.uri).resize(targetSize).renderAsync();
        let image = await source.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
        let blob = await (await fetch(image.uri)).blob();
        for (const quality of [0.65, 0.5, 0.35]) {
          if (blob.size <= 350_000) break;
          image = await source.saveAsync({ format: SaveFormat.JPEG, compress: quality });
          blob = await (await fetch(image.uri)).blob();
        }
        if (blob.size > 350_000) throw new Error('Có ảnh lớn hơn giới hạn 350 KB. Hãy chọn ảnh khác.');
        prepared.push({ uri: image.uri, fileName: `room-${Date.now()}-${prepared.length + 1}.jpg` });
      }
      setPhotos((current) => [...current, ...prepared].slice(0, 10));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không xử lý được ảnh đã chọn.');
    }
  }

  async function save() {
    setError('');
    if (!draft.title.trim() || !draft.address.trim() || !draft.district.trim() || !draft.price || !draft.area) { setError('Hãy nhập tên phòng, địa chỉ, khu vực, giá thuê và diện tích.'); return; }
    if (!Number.isFinite(Number(draft.price)) || Number(draft.price) <= 0 || !Number.isFinite(Number(draft.area)) || Number(draft.area) <= 0) { setError('Giá thuê và diện tích phải là số lớn hơn 0.'); return; }
    if (photos.length < 4 || photos.length > 10) { setError('Mỗi phòng cần từ 4 đến 10 ảnh minh họa.'); return; }
    setSaving(true);
    try {
      await saveManagedRoom({ ...draft, price: Number(draft.price), area: Number(draft.area), amenities: draft.amenities.slice(0, 10), mapUrl: draft.mapUrl.trim() || null, tag: draft.tag.trim() || null }, photos, thumbnail, roomId);
      router.back();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không lưu được thông tin phòng.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} style={styles.loader} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Quay lại quản lý</Text></Pressable>
        <Text style={styles.eyebrow}>QUẢN LÝ PHÒNG</Text>
        <Text style={styles.title}>{roomId ? 'Chỉnh sửa tin phòng' : 'Đăng phòng mới'}</Text>
        <Text style={styles.subtitle}>Thông tin và hình ảnh sẽ hiển thị cho người đang tìm phòng.</Text>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Thông tin phòng</Text>
          <Field label="Tên phòng" value={draft.title} onChangeText={(value) => update('title', value)} placeholder="Ví dụ: Phòng có ban công gần trung tâm" />
          <Field label="Địa chỉ" value={draft.address} onChangeText={(value) => update('address', value)} placeholder="Số nhà, đường, phường/xã" />
          <Field label="Tỉnh / thành phố, khu vực" value={draft.district} onChangeText={(value) => update('district', value)} placeholder="Ví dụ: Cầu Giấy, Hà Nội" />
          <Field label="Liên kết Google Maps (không bắt buộc)" value={draft.mapUrl} onChangeText={(value) => update('mapUrl', value)} placeholder="Dán liên kết vị trí ghim" />
          <View style={styles.row}>
            <View style={styles.half}><Field label="Giá thuê (đ/tháng)" value={draft.price} onChangeText={(value) => update('price', value.replace(/[^\d]/g, ''))} placeholder="3000000" keyboardType="numeric" /></View>
            <View style={styles.half}><Field label="Diện tích (m²)" value={draft.area} onChangeText={(value) => update('area', value.replace(/[^\d]/g, ''))} placeholder="25" keyboardType="numeric" /></View>
          </View>
          <Text style={styles.label}>Loại phòng</Text>
          <View style={styles.chips}>{types.map((type) => <Chip key={type} label={type} selected={draft.type === type} onPress={() => update('type', type)} />)}</View>
          <Text style={[styles.label, styles.groupLabel]}>Tiện ích</Text>
          <View style={styles.chips}>{amenityOptions.map((amenity) => <Chip key={amenity} label={amenity} selected={draft.amenities.includes(amenity)} onPress={() => update('amenities', draft.amenities.includes(amenity) ? draft.amenities.filter((item) => item !== amenity) : [...draft.amenities, amenity].slice(0, 10))} />)}</View>
          <Field label="Nhãn nổi bật (không bắt buộc)" value={draft.tag} onChangeText={(value) => update('tag', value)} placeholder="Ví dụ: Gần trường đại học" />
          <Text style={[styles.label, styles.groupLabel]}>Tình trạng phòng</Text>
          <View style={styles.chips}>
            {(['available', 'maintenance', ...(roomId && draft.status === 'occupied' ? ['occupied' as const] : [])] as const).map((status) => <Chip key={status} label={status === 'available' ? 'Còn trống' : status === 'occupied' ? 'Đang có người thuê' : 'Đang bảo trì'} selected={draft.status === status} onPress={() => update('status', status)} />)}
          </View>
          <Field label="Mô tả" value={draft.description} onChangeText={(value) => update('description', value)} placeholder="Mô tả phòng, nội quy và các chi phí liên quan..." multiline />
        </View>

        <View style={styles.card}>
          <View style={styles.photoHeading}><Text style={styles.sectionTitle}>Ảnh phòng</Text><Text style={styles.count}>{photos.length}/10</Text></View>
          <Text style={styles.hint}>Tải ít nhất 4 ảnh, tối đa 10 ảnh. Chạm vào ảnh để chọn ảnh đại diện.</Text>
          <View style={styles.photoGrid}>
            {photos.map((photo, index) => <Pressable key={photo.existingId || photo.uri} onPress={() => setThumbnail(index)} style={[styles.photoBox, thumbnail === index && styles.photoSelected]}><Image source={{ uri: photo.uri, ...(photo.existingId && token ? { headers: { Authorization: `Bearer ${token}` } } : {}) }} style={styles.photo} /><View style={[styles.thumbBadge, thumbnail !== index && styles.hiddenBadge]}><Text style={styles.thumbText}>Ảnh đại diện</Text></View><Pressable hitSlop={8} onPress={() => { setPhotos((current) => current.filter((_, i) => i !== index)); setThumbnail((current) => Math.max(0, current > index ? current - 1 : current === index ? 0 : current)); }} style={styles.remove}><Text style={styles.removeText}>×</Text></Pressable></Pressable>)}
            {photos.length < 10 ? <Pressable onPress={() => void addPhotos()} style={styles.addPhoto}><Text style={styles.addGlyph}>＋</Text><Text style={styles.addText}>Thêm ảnh</Text></Pressable> : null}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable disabled={saving} onPress={() => void save()} style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, saving && styles.disabled]}>{saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.saveText}>{roomId ? 'Lưu thay đổi' : 'Đăng phòng'}</Text>}</Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream }, content: { padding: 20, paddingBottom: 40, gap: 14 }, loader: { flex: 1 },
  back: { alignSelf: 'flex-start', paddingVertical: 8 }, backText: { color: colors.green, fontWeight: '700', fontSize: 15 }, eyebrow: { color: colors.orange, fontWeight: '800', fontSize: 12, letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: -8 },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.white, padding: 16, gap: 14 }, sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '800' }, field: { gap: 7 }, label: { color: colors.ink, fontSize: 14, fontWeight: '700' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 13, color: colors.ink, backgroundColor: '#fff', fontSize: 15 }, multiline: { minHeight: 120, paddingTop: 12 }, row: { flexDirection: 'row', gap: 12 }, half: { flex: 1 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, groupLabel: { marginBottom: -7 }, chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: colors.white }, chipSelected: { borderColor: colors.green, backgroundColor: '#eef4e9' }, chipText: { color: colors.muted, fontSize: 13, fontWeight: '600' }, chipTextSelected: { color: colors.green, fontWeight: '800' },
  photoHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, count: { color: colors.green, fontSize: 14, fontWeight: '800' }, hint: { color: colors.muted, fontSize: 14, lineHeight: 20 }, photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, photoBox: { width: '31%', aspectRatio: 1, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: colors.line, position: 'relative' }, photoSelected: { borderColor: colors.green }, photo: { width: '100%', height: '100%', backgroundColor: '#edf1eb' }, thumbBadge: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingVertical: 5, alignItems: 'center', backgroundColor: colors.green }, hiddenBadge: { display: 'none' }, thumbText: { color: colors.white, fontSize: 10, fontWeight: '800' }, remove: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 99, backgroundColor: colors.red }, removeText: { color: colors.white, fontSize: 18, lineHeight: 20, fontWeight: '800' }, addPhoto: { width: '31%', aspectRatio: 1, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#aebcaf', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fbfcfa' }, addGlyph: { color: colors.green, fontSize: 26, lineHeight: 30 }, addText: { color: colors.green, fontSize: 12, fontWeight: '700' }, error: { borderRadius: 10, backgroundColor: '#fcefed', color: colors.red, padding: 12, fontSize: 14, lineHeight: 20 }, saveButton: { minHeight: 54, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: colors.green, shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }, saveText: { color: colors.white, fontSize: 17, fontWeight: '800' }, pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.65 },
});
