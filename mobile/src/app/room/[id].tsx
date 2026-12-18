import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { useAuth } from '@/contexts/auth-context';
import { createAppointment } from '@/services/account';
import { formatPrice, getRoom, imageUrl, type Room } from '@/services/rooms';

const colors = {
  ink: '#203e30',
  green: '#285e47',
  muted: '#839087',
  cream: '#f8faf8',
  line: '#e3eadc',
  white: '#ffffff',
  orange: '#d8894c',
};

const visitTimes = ['09:00', '10:00', '14:00', '15:00', '16:00', '17:00'];

function tomorrowDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function RoomDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAppointmentForm, setShowAppointmentForm] = useState(false);
  const [appointmentName, setAppointmentName] = useState('');
  const [appointmentPhone, setAppointmentPhone] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(tomorrowDate);
  const [appointmentTime, setAppointmentTime] = useState(visitTimes[0]);
  const [appointmentError, setAppointmentError] = useState('');
  const [appointmentSent, setAppointmentSent] = useState(false);
  const [appointmentSaving, setAppointmentSaving] = useState(false);

  useEffect(() => {
    if (user?.name) setAppointmentName(user.name);
  }, [user?.name]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    getRoom(String(id))
      .then((result) => {
        if (current) setRoom(result);
      })
      .catch((problem: unknown) => {
        if (current)
          setError(problem instanceof Error ? problem.message : 'Không tải được thông tin phòng.');
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [id]);

  const photos = room?.images?.length
    ? room.images.map((photo) => photo.url)
    : room?.image
      ? [room.image]
      : [];

  async function submitAppointment() {
    setAppointmentError('');
    if (!user || user.role !== 'tenant') {
      router.push('/login');
      return;
    }
    if (!room) return;
    if (!appointmentName.trim() || !/^0[0-9]{9}$/.test(appointmentPhone)) {
      setAppointmentError('Nhập họ tên và số điện thoại gồm 10 chữ số.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) || Number.isNaN(Date.parse(`${appointmentDate}T${appointmentTime}:00`))) {
      setAppointmentError('Ngày xem cần có định dạng YYYY-MM-DD.');
      return;
    }
    if (new Date(`${appointmentDate}T${appointmentTime}:00`) <= new Date()) {
      setAppointmentError('Hãy chọn thời gian trong tương lai.');
      return;
    }
    setAppointmentSaving(true);
    try {
      await createAppointment({ roomId: room.id, name: appointmentName.trim(), phone: appointmentPhone, date: appointmentDate, time: appointmentTime });
      setAppointmentSent(true);
      setShowAppointmentForm(false);
    } catch (problem) {
      setAppointmentError(problem instanceof Error ? problem.message : 'Chưa gửi được lịch hẹn. Vui lòng thử lại.');
    } finally {
      setAppointmentSaving(false);
    }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <Text style={styles.topTitle}>Chi tiết phòng</Text>
        <View style={styles.backSpacer} />
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.green} size="large" />
          <Text style={styles.loadingText}>Đang tải thông tin phòng...</Text>
        </View>
      ) : error || !room ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Không mở được phòng</Text>
          <Text style={styles.bodyText}>{error || 'Tin này có thể đã ngừng cho thuê.'}</Text>
          <Pressable onPress={() => router.back()} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Quay lại danh sách</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {photos.length ? (
              photos.map((photo, index) => {
                const uri = imageUrl(photo);
                return uri ? (
                  <Image
                    key={`${photo}-${index}`}
                    source={{ uri }}
                    style={[styles.photo, { width: width - 32 }]}
                    resizeMode="cover"
                  />
                ) : null;
              })
            ) : (
              <View style={[styles.photoFallback, { width: width - 32 }]} />
            )}
          </ScrollView>

          <View style={styles.titleBlock}>
            <View style={styles.codeRow}>
              <Text style={styles.eyebrow}>{room.code || 'PHÒNG TRỌ'}</Text>
              {room.tag ? <Text style={styles.tag}>{room.tag}</Text> : null}
            </View>
            <Text style={styles.title}>{room.title}</Text>
            <Text style={styles.address}>
              {room.address}, {room.district}
            </Text>
          </View>

          <View style={styles.pricePanel}>
            <Text style={styles.price}>
              {formatPrice(room.price)}
              <Text style={styles.perMonth}> / tháng</Text>
            </Text>
            <View style={styles.statsRow}>
              <Text style={styles.stat}>{room.area} m²</Text>
              <View style={styles.dot} />
              <Text style={styles.stat}>{room.type}</Text>
            </View>
          </View>

          {room.amenities.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Tiện nghi</Text>
              <View style={styles.chips}>
                {room.amenities.map((amenity) => (
                  <Text key={amenity} style={styles.chip}>
                    {amenity}
                  </Text>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Thông tin phòng</Text>
            <Text style={styles.description}>
              {room.description || 'Chủ trọ chưa bổ sung mô tả cho phòng này.'}
            </Text>
          </View>

          {room.ownerName || room.ownerPhone ? (
            <View style={styles.ownerCard}>
              <Text style={styles.sectionTitle}>Chủ trọ</Text>
              <Text style={styles.ownerName}>{room.ownerName || 'Chủ trọ Trọ Vui'}</Text>
              {room.ownerPhone ? (
                <Pressable
                  onPress={() => void Linking.openURL(`tel:${room.ownerPhone}`)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Gọi {room.ownerPhone}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {room.mapUrl ? (
            <Pressable
              onPress={() => void Linking.openURL(room.mapUrl!)}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Mở vị trí trên Google Maps</Text>
            </Pressable>
          ) : null}
          {room.status === 'available' && room.reviewStatus === 'approved' && user?.role !== 'landlord' && user?.role !== 'admin' ? (
            <View style={styles.appointmentCard}>
              <Text style={styles.sectionTitle}>{'Hẹn xem phòng'}</Text>
              {appointmentSent ? (
                <Text style={styles.appointmentSuccess}>{'Yêu cầu đã gửi. Chủ trọ sẽ phản hồi trong phần Quản lý.'}</Text>
              ) : user?.role !== 'tenant' ? (
                <>
                  <Text style={styles.description}>{'Đăng nhập tài khoản người thuê để gửi yêu cầu xem phòng này.'}</Text>
                  <Pressable onPress={() => router.push('/login')} style={styles.primaryButton}>
                    <Text style={styles.primaryButtonText}>{'Đăng nhập để hẹn xem'}</Text>
                  </Pressable>
                </>
              ) : !showAppointmentForm ? (
                <Pressable onPress={() => setShowAppointmentForm(true)} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>{'Ch\u1ecdn l\u1ecbch h\u1eb9n xem ph\u00f2ng'}</Text>
                </Pressable>
              ) : (
                <>
                  <Text style={styles.formHint}>{'Chủ trọ sẽ nhận thông báo và xác nhận lịch hẹn.'}</Text>
                  <Text style={styles.inputLabel}>{'Họ và tên'}</Text>
                  <TextInput value={appointmentName} onChangeText={setAppointmentName} placeholder={'Họ và tên'} style={styles.formInput} />
                  <Text style={styles.inputLabel}>{'Số điện thoại'}</Text>
                  <TextInput value={appointmentPhone} onChangeText={(value) => setAppointmentPhone(value.replace(/[^\d]/g, '').slice(0, 10))} keyboardType="phone-pad" maxLength={10} placeholder="09xxxxxxxx" style={styles.formInput} />
                  <Text style={styles.inputLabel}>{'Ngày xem (YYYY-MM-DD)'}</Text>
                  <TextInput value={appointmentDate} onChangeText={setAppointmentDate} keyboardType="numbers-and-punctuation" placeholder="2026-12-20" style={styles.formInput} />
                  <Text style={styles.inputLabel}>{'Giờ xem'}</Text>
                  <View style={styles.timeOptions}>{visitTimes.map((time) => <Pressable key={time} onPress={() => setAppointmentTime(time)} style={[styles.timeOption, appointmentTime === time && styles.timeOptionSelected]}><Text style={[styles.timeText, appointmentTime === time && styles.timeTextSelected]}>{time}</Text></Pressable>)}</View>
                  {appointmentError ? <Text style={styles.appointmentError}>{appointmentError}</Text> : null}
                  <Pressable disabled={appointmentSaving} onPress={() => void submitAppointment()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, appointmentSaving && styles.disabled]}>
                    <Text style={styles.primaryButtonText}>{appointmentSaving ? 'Đang gửi...' : 'Gửi yêu cầu hẹn xem'}</Text>
                  </Pressable>
                </>
              )}
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.cream },
  topBar: {
    minHeight: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: colors.white,
  },
  backText: { color: colors.ink, fontSize: 34, lineHeight: 37, marginTop: -3 },
  topTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  backSpacer: { width: 42 },
  content: { padding: 16, paddingBottom: 32, gap: 18 },
  photo: { height: 245, borderRadius: 10, backgroundColor: '#e3eadf', marginRight: 9 },
  photoFallback: { height: 245, borderRadius: 10, backgroundColor: '#e3eadf' },
  titleBlock: { gap: 6 },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.orange, fontSize: 11, letterSpacing: 1.1, fontWeight: '800' },
  tag: {
    color: colors.green,
    backgroundColor: '#eef4e9',
    borderRadius: 99,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 11,
    fontWeight: '700',
  },
  title: { color: colors.ink, fontSize: 25, lineHeight: 31, fontWeight: '800' },
  address: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  pricePanel: {
    padding: 17,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 8,
  },
  price: { color: colors.green, fontSize: 21, fontWeight: '800' },
  perMonth: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stat: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.orange },
  section: { gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    color: colors.green,
    backgroundColor: '#eef4e9',
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 12,
    fontWeight: '600',
  },
  description: { color: '#4e5c51', fontSize: 14, lineHeight: 22 },
  ownerCard: {
    padding: 16,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  ownerName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#eef4e9',
  },
  secondaryButtonText: { color: colors.green, fontSize: 13, fontWeight: '700' },
  primaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: colors.green,
  },
  primaryButtonText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  appointmentCard: { padding: 16, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 11 },
  appointmentSuccess: { color: colors.green, fontSize: 14, lineHeight: 21, fontWeight: '700' },
  formHint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  inputLabel: { color: colors.ink, fontSize: 13, fontWeight: '700', marginTop: 2 },
  formInput: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 9, color: colors.ink, fontSize: 15, backgroundColor: '#fff' },
  timeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeOption: { minWidth: 62, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 99 },
  timeOptionSelected: { backgroundColor: '#eef4e9', borderColor: colors.green },
  timeText: { color: colors.muted, fontWeight: '600', fontSize: 13 },
  timeTextSelected: { color: colors.green, fontWeight: '800' },
  appointmentError: { color: '#9e4638', backgroundColor: '#fcefed', padding: 10, borderRadius: 8, fontSize: 13 },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.62 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 12 },
  loadingText: { color: colors.muted, fontSize: 14 },
  errorTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  bodyText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
