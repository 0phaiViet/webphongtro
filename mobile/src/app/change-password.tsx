import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { changePassword } from '@/services/account';

const colors = { ink: '#203e30', green: '#285e47', muted: '#738176', cream: '#f8faf8', line: '#e3eadc', white: '#fff', red: '#9e4638' };

function PasswordField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={72} style={styles.input} />
    </View>
  );
}

export default function ChangePasswordScreen() {
  const { user, loading, signOut } = useAuth();
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!passwordChanged && !loading && !user) router.replace('/login');
  }, [loading, passwordChanged, user]);

  async function submit() {
    setError('');
    if (newPassword.length < 10 || newPassword.length > 72) { setError('Mật khẩu mới cần dài từ 10 đến 72 ký tự.'); return; }
    if (newPassword !== confirmPassword) { setError('Mật khẩu xác nhận chưa trùng khớp.'); return; }
    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordChanged(true);
      await signOut();
      Alert.alert('Đổi mật khẩu thành công', 'Hãy đăng nhập lại bằng mật khẩu mới.', [
        { text: 'Đăng nhập lại', onPress: () => router.replace('/login') },
      ], { cancelable: false });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không đổi được mật khẩu. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  if (loading || !user) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.green} style={styles.loader} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Quay lại trang cá nhân</Text></Pressable>
        <Text style={styles.eyebrow}>BẢO MẬT TÀI KHOẢN</Text>
        <Text style={styles.title}>Đổi mật khẩu</Text>
        <Text style={styles.subtitle}>Chọn mật khẩu mới có ít nhất 10 ký tự.</Text>
        <View style={styles.card}>
          <PasswordField label="Mật khẩu hiện tại" value={currentPassword} onChangeText={setCurrentPassword} />
          <PasswordField label="Mật khẩu mới" value={newPassword} onChangeText={setNewPassword} />
          <PasswordField label="Nhập lại mật khẩu mới" value={confirmPassword} onChangeText={setConfirmPassword} />
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable disabled={saving} onPress={() => void submit()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, saving && styles.disabled]}>
          <Text style={styles.primaryText}>{saving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream }, content: { padding: 20, paddingBottom: 40, gap: 14 }, loader: { flex: 1 }, back: { alignSelf: 'flex-start', paddingVertical: 8 }, backText: { color: colors.green, fontWeight: '700', fontSize: 15 }, eyebrow: { color: '#d8894c', fontWeight: '800', fontSize: 12, letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: -8 }, card: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.white, padding: 16, gap: 16 }, field: { gap: 7 }, label: { color: colors.ink, fontSize: 14, fontWeight: '700' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 13, color: colors.ink, backgroundColor: colors.white, fontSize: 15 }, error: { borderRadius: 10, backgroundColor: '#fcefed', color: colors.red, padding: 12, fontSize: 14, lineHeight: 20 }, primaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', elevation: 3 }, primaryText: { color: colors.white, fontSize: 16, fontWeight: '800' }, pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.62 },
});
