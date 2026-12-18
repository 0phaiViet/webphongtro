import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useAuth } from '@/contexts/auth-context';
import { Brand } from '@/components/brand';
import { API_BASE_URL } from '@/services/config';

const colors = { ink: '#203e30', green: '#285e47', muted: '#839087', cream: '#f8faf8', line: '#e3eadc', white: '#fff', red: '#9e4638' };

async function passwordRequest(path: string, body: Record<string, string>) {
  const csrfResponse = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'include' });
  if (!csrfResponse.ok) throw new Error('Kh\u00f4ng l\u1ea5y \u0111\u01b0\u1ee3c m\u00e3 b\u1ea3o v\u1ec7. H\u00e3y th\u1eed l\u1ea1i.');
  const csrf = await csrfResponse.json() as { token: string; headerName: string };
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(result.message || `Y\u00eau c\u1ea7u th\u1ea5t b\u1ea1i (${response.status}).`);
  }
}

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [register, setRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'tenant' | 'landlord'>('tenant');
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState('');
  const [forgot, setForgot] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [codeVerified, setCodeVerified] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (register) {
        const cleanName = fullName.trim();
        const cleanEmail = email.trim();
        if (!cleanName) throw new Error('Vui lòng nhập họ tên.');
        if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) throw new Error('Vui lòng nhập email hợp lệ.');
        if (password.length < 10) throw new Error('Mật khẩu cần có ít nhất 10 ký tự.');
        if (new TextEncoder().encode(password).length > 72) throw new Error('Mật khẩu không được vượt quá 72 byte.');
        if (password !== registerConfirmPassword) throw new Error('Mật khẩu xác nhận chưa trùng khớp.');
        await passwordRequest('/auth/register', { name: cleanName, email: cleanEmail, password, role, phone: phone.trim() });
        setRegister(false);
        setPassword('');
        setRegisterConfirmPassword('');
        setNotice('Đăng ký thành công. Hãy đăng nhập để tiếp tục.');
      } else if (!forgot) {
        await signIn(email, password);
        router.replace('/');
      } else if (!codeSent) {
        const requestedEmail = email.trim();
        if (!/^\S+@\S+\.\S+$/.test(requestedEmail)) throw new Error('Nh\u1eadp email h\u1ee3p l\u1ec7 tr\u01b0\u1edbc khi ti\u1ebfp t\u1ee5c.');
        await passwordRequest('/auth/password/forgot', { email: requestedEmail });
        setResetEmail(requestedEmail);
        setCodeSent(true);
        setNotice('N\u1ebfu email c\u00f3 t\u00e0i kho\u1ea3n, m\u00e3 x\u00e1c nh\u1eadn 6 s\u1ed1 \u0111\u00e3 \u0111\u01b0\u1ee3c g\u1eedi. M\u00e3 c\u00f3 hi\u1ec7u l\u1ef1c trong 10 ph\u00fat.');
      } else if (!codeVerified) {
        if (!/^\d{6}$/.test(resetCode)) throw new Error('M\u00e3 x\u00e1c nh\u1eadn ph\u1ea3i g\u1ed3m 6 ch\u1eef s\u1ed1.');
        await passwordRequest('/auth/password/verify', { email: resetEmail, code: resetCode });
        setCodeVerified(true);
        setNotice('M\u00e3 x\u00e1c nh\u1eadn ch\u00ednh x\u00e1c. T\u1ea1o m\u1eadt kh\u1ea9u m\u1edbi cho t\u00e0i kho\u1ea3n.');
      } else {
        if (newPassword.length < 10) throw new Error('M\u1eadt kh\u1ea9u m\u1edbi c\u1ea7n c\u00f3 \u00edt nh\u1ea5t 10 k\u00fd t\u1ef1.');
        if (newPassword !== confirmPassword) throw new Error('M\u1eadt kh\u1ea9u x\u00e1c nh\u1eadn ch\u01b0a tr\u00f9ng kh\u1edbp.');
        await passwordRequest('/auth/password/reset', { email: resetEmail, code: resetCode, password: newPassword });
        setForgot(false); setCodeSent(false); setCodeVerified(false); setResetCode(''); setPassword(''); setNewPassword(''); setConfirmPassword('');
        setNotice('\u0110\u00e3 \u0111\u1ed5i m\u1eadt kh\u1ea9u. H\u00e3y \u0111\u0103ng nh\u1eadp b\u1eb1ng m\u1eadt kh\u1ea9u m\u1edbi.');
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không đăng nhập được. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (busy || !resetEmail) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await passwordRequest('/auth/password/forgot', { email: resetEmail });
      setResetCode('');
      setNotice('N\u1ebfu email c\u00f3 t\u00e0i kho\u1ea3n, m\u00e3 m\u1edbi \u0111\u00e3 \u0111\u01b0\u1ee3c g\u1eedi. M\u00e3 c\u00f3 hi\u1ec7u l\u1ef1c trong 10 ph\u00fat.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Kh\u00f4ng g\u1eedi l\u1ea1i \u0111\u01b0\u1ee3c m\u00e3.');
    } finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
            <Text style={styles.backText}>{'\u2039  Kh\u00e1m ph\u00e1 ph\u00f2ng'}</Text>
          </Pressable>
        </View>
        <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}><Brand /></View>
          <Text style={styles.eyebrow}>{register ? 'THAM GIA TR\u1ecc VUI' : 'CH\u00c0O M\u1eeaNG B\u1ea0N TR\u1ede L\u1ea0I'}</Text>
          <Text style={styles.title}>
            {register ? 'T\u1ea1o t\u00e0i kho\u1ea3n' : forgot ? !codeSent ? 'Qu\u00ean m\u1eadt kh\u1ea9u' : !codeVerified ? 'Nh\u1eadp m\u00e3 x\u00e1c nh\u1eadn' : '\u0110\u1eb7t m\u1eadt kh\u1ea9u m\u1edbi' : '\u0110\u0103ng nh\u1eadp'}
          </Text>
          <Text style={styles.subtitle}>
            {register ? 'T\u1ea1o t\u00e0i kho\u1ea3n ng\u01b0\u1eddi thu\u00ea ho\u1eb7c ch\u1ee7 tr\u1ecd \u0111\u1ec3 b\u1eaft \u0111\u1ea7u.' : forgot ? !codeSent ? 'Nh\u1eadp email t\u00e0i kho\u1ea3n \u0111\u1ec3 nh\u1eadn m\u00e3 x\u00e1c nh\u1eadn.' : !codeVerified ? `Nh\u1eadp m\u00e3 6 s\u1ed1 \u0111\u00e3 g\u1eedi \u0111\u1ebfn ${resetEmail}.` : 'M\u00e3 \u0111\u00e3 x\u00e1c nh\u1eadn. T\u1ea1o m\u1eadt kh\u1ea9u m\u1edbi cho t\u00e0i kho\u1ea3n.' : 'D\u00f9ng t\u00e0i kho\u1ea3n Tr\u1ecd Vui \u0111\u1ec3 ti\u1ebfp t\u1ee5c.'}
          </Text>

          {register ? (
            <>
              <Text style={styles.label}>{'H\u1ecd v\u00e0 t\u00ean'}</Text>
              <TextInput value={fullName} onChangeText={setFullName} placeholder={'Nguy\u1ec5n V\u0103n An'} placeholderTextColor="#9aa39b" autoCapitalize="words" autoComplete="name" textContentType="name" editable={!busy} style={styles.input} />
              <Text style={styles.label}>{'S\u1ed1 \u0111i\u1ec7n tho\u1ea1i (kh\u00f4ng b\u1eaft bu\u1ed9c)'}</Text>
              <TextInput value={phone} onChangeText={setPhone} placeholder="09xxxxxxxx" placeholderTextColor="#9aa39b" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" editable={!busy} style={styles.input} />
              <Text style={styles.label}>{'T\u00f4i l\u00e0'}</Text>
              <View style={styles.roleRow}>
                {(['tenant', 'landlord'] as const).map((item) => (
                  <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: role === item }} disabled={busy} onPress={() => setRole(item)} style={({ pressed }) => [styles.roleChoice, role === item && styles.roleChoiceActive, pressed && styles.pressed]}>
                    <Text style={[styles.roleChoiceText, role === item && styles.roleChoiceTextActive]}>{item === 'tenant' ? 'Ng\u01b0\u1eddi thu\u00ea' : 'Ch\u1ee7 tr\u1ecd'}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {(!forgot || (!codeSent && !register)) ? (
            <>
              <Text style={styles.label}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="ban@email.com"
                placeholderTextColor="#9aa39b"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                editable={!busy}
                style={styles.input}
              />
            </>
          ) : (
            <View style={styles.emailNotice}><Text style={styles.emailNoticeText}>{resetEmail}</Text></View>
          )}

          {!forgot ? (
            <>
              <Text style={styles.label}>{'M\u1eadt kh\u1ea9u'}</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={'Nh\u1eadp m\u1eadt kh\u1ea9u'}
                placeholderTextColor="#9aa39b"
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => void submit()}
                editable={!busy}
                style={styles.input}
              />
              {register ? (
                <>
                  <Text style={styles.label}>{'X\u00e1c nh\u1eadn m\u1eadt kh\u1ea9u'}</Text>
                  <TextInput value={registerConfirmPassword} onChangeText={setRegisterConfirmPassword} placeholder={'Nh\u1eadp l\u1ea1i m\u1eadt kh\u1ea9u'} placeholderTextColor="#9aa39b" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={() => void submit()} editable={!busy} style={styles.input} />
                </>
              ) : null}
            </>
          ) : null}

          {forgot && codeSent && !codeVerified ? (
            <>
              <Text style={styles.label}>{'M\u00e3 x\u00e1c nh\u1eadn'}</Text>
              <TextInput
                value={resetCode}
                onChangeText={(value) => setResetCode(value.replace(/\D/g, '').slice(0, 6))}
                placeholder={'6 ch\u1eef s\u1ed1 trong email'}
                placeholderTextColor="#9aa39b"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={6}
                editable={!busy}
                style={styles.input}
              />
            </>
          ) : null}

          {forgot && codeVerified ? (
            <>
              <Text style={styles.label}>{'M\u1eadt kh\u1ea9u m\u1edbi'}</Text>
              <TextInput value={newPassword} onChangeText={setNewPassword} placeholder={'\u00cdt nh\u1ea5t 10 k\u00fd t\u1ef1'} placeholderTextColor="#9aa39b" secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={72} editable={!busy} style={styles.input} />
              <Text style={styles.label}>{'Nh\u1eadp l\u1ea1i m\u1eadt kh\u1ea9u m\u1edbi'}</Text>
              <TextInput value={confirmPassword} onChangeText={setConfirmPassword} placeholder={'X\u00e1c nh\u1eadn m\u1eadt kh\u1ea9u'} placeholderTextColor="#9aa39b" secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={72} editable={!busy} onSubmitEditing={() => void submit()} style={styles.input} />
            </>
          ) : null}

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {notice ? <Text accessibilityRole="status" style={styles.notice}>{notice}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={({ pressed }) => [styles.submit, pressed && styles.pressed, busy && styles.disabled]}>
            {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>{register ? 'T\u1ea1o t\u00e0i kho\u1ea3n' : !forgot ? '\u0110\u0103ng nh\u1eadp' : !codeSent ? 'G\u1eedi m\u00e3 x\u00e1c nh\u1eadn' : !codeVerified ? 'X\u00e1c nh\u1eadn m\u00e3' : '\u0110\u1eb7t l\u1ea1i m\u1eadt kh\u1ea9u'}</Text>}
          </Pressable>

          {!forgot && !register ? (
            <View style={styles.actionRow}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setForgot(true); setError(''); setNotice(''); }} style={styles.textAction}>
                <Text style={styles.textActionText}>{'Qu\u00ean m\u1eadt kh\u1ea9u?'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setRegister(true); setError(''); setNotice(''); }} style={styles.textAction}>
                <Text style={styles.textActionText}>{'\u0110\u0103ng k\u00fd t\u00e0i kho\u1ea3n'}</Text>
              </Pressable>
            </View>
          ) : register ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setRegister(false); setError(''); setNotice(''); }} style={styles.textAction}>
              <Text style={styles.textActionText}>{'\u0110\u00e3 c\u00f3 t\u00e0i kho\u1ea3n? \u0110\u0103ng nh\u1eadp'}</Text>
            </Pressable>
          ) : (
            <View style={styles.actionRow}>
              {codeSent && !codeVerified ? (
                <>
                  <Pressable accessibilityRole="button" disabled={busy} onPress={() => void resendCode()} style={styles.textAction}>
                    <Text style={styles.textActionText}>{'G\u1eedi l\u1ea1i m\u00e3'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setEmail(resetEmail); setCodeSent(false); setCodeVerified(false); setResetCode(''); setError(''); setNotice(''); }} style={styles.textAction}>
                    <Text style={styles.textActionText}>{'\u0110\u1ed5i email'}</Text>
                  </Pressable>
                </>
              ) : null}
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setForgot(false); setCodeSent(false); setCodeVerified(false); setResetCode(''); setError(''); setNotice(''); }} style={styles.textAction}>
                <Text style={styles.textActionText}>{'Quay l\u1ea1i \u0111\u0103ng nh\u1eadp'}</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  fill: { flex: 1 },
  topRow: { paddingHorizontal: 22, paddingTop: 12 },
  back: { alignSelf: 'flex-start', paddingVertical: 10, paddingRight: 14 },
  backText: { color: colors.green, fontSize: 15, fontWeight: '700' },
  formScroll: { flex: 1, marginHorizontal: 18, marginVertical: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  form: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 28 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 28 },
  brandMark: { width: 42, height: 42, borderRadius: 15, borderBottomLeftRadius: 6, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-3deg' }] },
  brandLetter: { color: '#fff8e9', fontSize: 28, lineHeight: 32, fontWeight: '700' },
  brandSpark: { position: 'absolute', color: '#d4a957', fontSize: 10, top: 2, right: 5 },
  brandName: { color: colors.green, fontSize: 25, fontWeight: '800', letterSpacing: -1.1 },
  brandAccent: { color: '#b77b38', fontWeight: '600' },
  brandRegistered: { color: '#b77b38', fontSize: 8, fontWeight: '600' },
  eyebrow: { color: '#80956e', fontSize: 9, fontWeight: '700', letterSpacing: 1.25 },
  title: { color: '#39553e', fontSize: 28, fontWeight: '600', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 8, marginBottom: 22 },
  label: { color: '#536d43', fontSize: 12, fontWeight: '600', marginBottom: 7, marginTop: 14 },
  input: { height: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.white, color: colors.ink, paddingHorizontal: 13, fontSize: 14 },
  error: { color: colors.red, backgroundColor: '#fbeeea', borderRadius: 12, padding: 12, marginTop: 16, fontSize: 13, lineHeight: 19 },
  notice: { color: colors.green, backgroundColor: '#edf4e8', borderRadius: 12, padding: 12, marginTop: 16, fontSize: 13, lineHeight: 19 },
  emailNotice: { minHeight: 45, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: '#f8faf8', paddingHorizontal: 13, marginTop: 14 },
  emailNoticeText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  submit: { minHeight: 47, borderRadius: 8, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 22, elevation: 2, shadowColor: '#204b36', shadowOpacity: 0.13, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  submitText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  textAction: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  textActionText: { color: colors.green, fontSize: 13, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  roleRow: { flexDirection: 'row', gap: 10 },
  roleChoice: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  roleChoiceActive: { borderColor: colors.green, backgroundColor: '#edf4e8' },
  roleChoiceText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  roleChoiceTextActive: { color: colors.green },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.65 },
});
