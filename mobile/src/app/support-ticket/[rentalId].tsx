import { useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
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
import { createSupportTicket } from '@/services/account';

const colors = { ink: '#203e30', green: '#285e47', muted: '#738176', cream: '#f8faf8', line: '#e3eadc', white: '#fff', red: '#9e4638' };

export default function SupportTicketScreen() {
  const { rentalId } = useLocalSearchParams<{ rentalId: string }>();
  const { user, loading } = useAuth();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (user.role !== 'tenant') router.replace('/account' as Href);
  }, [loading, user]);

  async function submit() {
    setError('');
    if (!title.trim() || !content.trim()) { setError('Hãy nhập tiêu đề và mô tả nội dung cần hỗ trợ.'); return; }
    if (title.trim().length > 100 || content.trim().length > 2000) { setError('Tiêu đề tối đa 100 ký tự, nội dung tối đa 2.000 ký tự.'); return; }
    const parsedRentalId = Number(rentalId);
    if (!Number.isInteger(parsedRentalId) || parsedRentalId < 1) { setError('Không xác định được hợp đồng thuê.'); return; }
    setSaving(true);
    try {
      await createSupportTicket({ rentalId: parsedRentalId, title: title.trim(), content: content.trim() });
      router.back();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không gửi được yêu cầu. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  if (loading || !user || user.role !== 'tenant') return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} style={styles.loader} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Quay lại phòng đang thuê</Text></Pressable>
        <Text style={styles.eyebrow}>LIÊN HỆ CHỦ TRỌ</Text>
        <Text style={styles.title}>Gửi yêu cầu hỗ trợ</Text>
        <Text style={styles.subtitle}>Mô tả vấn đề để chủ trọ tiếp nhận và phản hồi.</Text>
        <View style={styles.card}>
          <View style={styles.field}>
            <Text style={styles.label}>Tiêu đề</Text>
            <TextInput value={title} onChangeText={setTitle} maxLength={100} placeholder="Ví dụ: Báo hỏng thiết bị" style={styles.input} />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Nội dung yêu cầu</Text>
            <TextInput value={content} onChangeText={setContent} maxLength={2000} multiline textAlignVertical="top" placeholder="Mô tả tình trạng và thời gian phù hợp để xử lý..." style={[styles.input, styles.multiline]} />
            <Text style={styles.counter}>{content.length}/2000</Text>
          </View>
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable disabled={saving} onPress={() => void submit()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, saving && styles.disabled]}>
          <Text style={styles.primaryText}>{saving ? 'Đang gửi...' : 'Gửi yêu cầu'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream }, content: { padding: 20, paddingBottom: 40, gap: 14 }, loader: { flex: 1 }, back: { alignSelf: 'flex-start', paddingVertical: 8 }, backText: { color: colors.green, fontWeight: '700', fontSize: 15 }, eyebrow: { color: '#d8894c', fontWeight: '800', fontSize: 12, letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: -8 }, card: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.white, padding: 16, gap: 16 }, field: { gap: 7 }, label: { color: colors.ink, fontSize: 14, fontWeight: '700' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 13, color: colors.ink, backgroundColor: colors.white, fontSize: 15 }, multiline: { minHeight: 150, paddingTop: 12 }, counter: { alignSelf: 'flex-end', color: colors.muted, fontSize: 12 }, error: { borderRadius: 10, backgroundColor: '#fcefed', color: colors.red, padding: 12, fontSize: 14, lineHeight: 20 }, primaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 3 }, primaryText: { color: colors.white, fontSize: 16, fontWeight: '800' }, pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.62 },
});
