import { useEffect, useState } from 'react';
import { router, type Href } from 'expo-router';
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
import { getProfile, updateProfile, type UserProfile } from '@/services/account';

const colors = { ink: '#203e30', green: '#285e47', muted: '#738176', cream: '#f8faf8', line: '#e3eadc', white: '#fff', red: '#9e4638' };
const genders = ['Nam', 'Nữ', 'Khác'];

function Field({ label, value, onChangeText, placeholder, editable = true, keyboardType = 'default', maxLength }: { label: string; value: string; onChangeText?: (value: string) => void; placeholder?: string; editable?: boolean; keyboardType?: 'default' | 'phone-pad' | 'numbers-and-punctuation'; maxLength?: number }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#96a197" editable={editable} keyboardType={keyboardType} maxLength={maxLength} style={[styles.input, !editable && styles.readOnly]} />
    </View>
  );
}

export default function ProfileScreen() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role === 'admin') {
      router.replace('/moderation');
      return;
    }
    if (!user) {
      router.replace('/login');
      return;
    }
    let active = true;
    void getProfile().then((value) => {
      if (active) setProfile(value);
    }).catch((problem: unknown) => {
      if (active) setError(problem instanceof Error ? problem.message : 'Không tải được thông tin cá nhân.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [user]);

  function update<K extends keyof UserProfile>(key: K, value: UserProfile[K]) {
    setProfile((current) => current ? { ...current, [key]: value } : current);
    setSaved(false);
  }

  async function save() {
    if (!profile) return;
    setError('');
    setSaved(false);
    if (!profile.name.trim()) { setError('Họ tên không được để trống.'); return; }
    if (profile.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(profile.birthDate)) { setError('Ngày sinh cần có định dạng YYYY-MM-DD.'); return; }
    setSaving(true);
    try {
      const next = await updateProfile({
        name: profile.name.trim(),
        phone: profile.phone?.trim() || null,
        birthDate: profile.birthDate || null,
        gender: profile.gender || null,
        hometown: profile.hometown?.trim() || null,
      });
      setProfile(next);
      updateUser({ id: next.id, name: next.name, email: next.email, role: next.role });
      setSaved(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không lưu được thông tin cá nhân.');
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Quay lại</Text></Pressable>
        <Text style={styles.eyebrow}>TÀI KHOẢN CỦA BẠN</Text>
        <Text style={styles.title}>Trang cá nhân</Text>
        <Text style={styles.subtitle}>Cập nhật thông tin liên hệ và thông tin cơ bản.</Text>

        {loading ? <ActivityIndicator color={colors.green} style={styles.loader} /> : profile ? (
          <>
            <View style={styles.card}>
              <View style={styles.identity}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{profile.name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi')}</Text></View>
                <View style={styles.identityCopy}><Text style={styles.name}>{profile.name}</Text><Text style={styles.role}>{profile.role === 'landlord' ? 'Chủ trọ' : profile.role === 'admin' ? 'Quản trị viên' : 'Người thuê'}</Text></View>
              </View>
              <Field label="Họ và tên" value={profile.name} onChangeText={(value) => update('name', value)} placeholder="Nhập họ tên" maxLength={100} />
              <Field label="Email" value={profile.email} editable={false} />
              <Field label="Ngày sinh" value={profile.birthDate || ''} onChangeText={(value) => update('birthDate', value || null)} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
              <View style={styles.field}><Text style={styles.label}>Giới tính</Text><View style={styles.chips}>{genders.map((gender) => <Pressable key={gender} onPress={() => update('gender', profile.gender === gender ? null : gender)} style={[styles.chip, profile.gender === gender && styles.chipSelected]}><Text style={[styles.chipText, profile.gender === gender && styles.chipTextSelected]}>{gender}</Text></Pressable>)}</View></View>
              <Field label="Số điện thoại" value={profile.phone || ''} onChangeText={(value) => update('phone', value)} placeholder="Nhập số điện thoại" keyboardType="phone-pad" maxLength={20} />
              <Field label="Quê quán" value={profile.hometown || ''} onChangeText={(value) => update('hometown', value)} placeholder="Tỉnh / thành phố" maxLength={120} />
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {saved ? <Text accessibilityRole="text" style={styles.saved}>Đã lưu thông tin cá nhân.</Text> : null}
            <Pressable disabled={saving} onPress={() => void save()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, saving && styles.disabled]}><Text style={styles.primaryText}>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</Text></Pressable>
            <Pressable onPress={() => router.push('/change-password' as Href)} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}><Text style={styles.secondaryText}>Đổi mật khẩu</Text></Pressable>
          </>
        ) : !error ? <Text style={styles.muted}>Chưa có thông tin cá nhân.</Text> : <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream }, content: { padding: 20, paddingBottom: 40, gap: 14 }, loader: { padding: 40 },
  back: { alignSelf: 'flex-start', paddingVertical: 8 }, backText: { color: colors.green, fontWeight: '700', fontSize: 15 }, eyebrow: { color: '#d8894c', fontWeight: '800', fontSize: 12, letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: -8 },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.white, padding: 16, gap: 15 }, identity: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingBottom: 4 }, avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#eef4e9', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: colors.green, fontSize: 17, fontWeight: '800' }, identityCopy: { flex: 1, gap: 4 }, name: { color: colors.ink, fontSize: 18, fontWeight: '800' }, role: { color: colors.muted, fontSize: 14 },
  field: { gap: 7 }, label: { color: colors.ink, fontSize: 14, fontWeight: '700' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 13, color: colors.ink, backgroundColor: colors.white, fontSize: 15 }, readOnly: { color: colors.muted, backgroundColor: '#f4f6f3' }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9 }, chipSelected: { borderColor: colors.green, backgroundColor: '#eef4e9' }, chipText: { color: colors.muted, fontSize: 14, fontWeight: '600' }, chipTextSelected: { color: colors.green, fontWeight: '800' },
  error: { borderRadius: 10, backgroundColor: '#fcefed', color: colors.red, padding: 12, fontSize: 14, lineHeight: 20 }, saved: { color: colors.green, fontSize: 14, fontWeight: '700' }, muted: { color: colors.muted }, primaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 3 }, primaryText: { color: colors.white, fontSize: 16, fontWeight: '800' }, secondaryButton: { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.green, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: colors.green, fontSize: 16, fontWeight: '800' }, pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.62 },
});
