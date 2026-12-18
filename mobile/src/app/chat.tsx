import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { ArrowUp, RotateCcw, Sparkles } from 'lucide-react-native';

import { Brand } from '@/components/brand';
import { RoomCard } from '@/components/room-card';
import { useAuth } from '@/contexts/auth-context';
import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';
import { getRoom, type Room } from '@/services/rooms';

type Message = { id: string; role: 'user' | 'assistant'; content: string; roomIds?: number[] };

export default function ChatScreen() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [rooms, setRooms] = useState<Record<number, Room>>({});
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);

  const loadHistory = useCallback(async () => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/chat`);
      if (!response.ok) throw new Error(`Không tải được hội thoại (${response.status}).`);
      const history = await response.json() as { id: number; role: 'user' | 'assistant'; content: string }[];
      setMessages(history.map((message) => ({ ...message, id: String(message.id) })));
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được hội thoại.'); }
  }, []);
  useFocusEffect(useCallback(() => { if (!user) router.replace('/login'); else void loadHistory(); }, [loadHistory, user]));
  useEffect(() => { scroll.current?.scrollToEnd({ animated: true }); }, [messages, busy]);

  async function send(value: string) {
    const question = value.trim();
    if (!question || busy) return;
    setBusy(true); setError(''); setText('');
    setMessages((current) => [...current, { id: `local-${Date.now()}`, role: 'user', content: question }]);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: question }) });
      const result = await response.json().catch(() => ({})) as { reply?: string; roomIds?: number[]; message?: string };
      if (!response.ok) throw new Error(result.message || `Trợ lý chưa trả lời được (${response.status}).`);
      const roomIds = result.roomIds || [];
      const fetched = await Promise.all(roomIds.map((id) => getRoom(String(id)).catch(() => null)));
      setRooms((current) => Object.assign({}, current, ...fetched.filter((room): room is Room => Boolean(room)).map((room) => ({ [room.id]: room }))));
      setMessages((current) => [...current, { id: `reply-${Date.now()}`, role: 'assistant', content: result.reply || '', roomIds }]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được câu hỏi.'); setText(question); }
    finally { setBusy(false); }
  }

  async function clear() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/chat`, { method: 'DELETE' });
      if (!response.ok) throw new Error(`Không xóa được hội thoại (${response.status}).`);
      setMessages([]); setRooms({});
    } catch (e) { setError(e instanceof Error ? e.message : 'Không xóa được hội thoại.'); }
    finally { setBusy(false); }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}><Brand /><Pressable accessibilityRole="button" accessibilityLabel="Xóa hội thoại" disabled={busy} onPress={() => void clear()} style={styles.iconButton}><RotateCcw size={19} color="#285e47" /></Pressable></View>
      <View style={styles.intro}><Text style={styles.eyebrow}>TRỢ LÝ CỦA BẠN</Text><Text style={styles.title}>Trọ Vui AI<Text style={styles.period}>.</Text></Text><Text style={styles.description}>Trò chuyện, tìm phòng và tra cứu thông tin thuê trọ.</Text></View>
      <View style={styles.chatHead}><View style={styles.sparkle}><Sparkles size={18} color="#fff" /></View><Text style={styles.chatHeading}>Trợ lý Trọ Vui</Text></View>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={6}>
        <ScrollView ref={scroll} style={styles.messages} contentContainerStyle={styles.messageContent} keyboardShouldPersistTaps="handled">
          {!messages.length ? <View style={[styles.bubble, styles.assistantBubble]}><Text style={styles.messageText}>Xin chào! Bạn muốn tìm phòng ở khu vực nào, ngân sách bao nhiêu? Bạn cũng có thể hỏi về hóa đơn và thông tin thuê trọ.</Text></View> : null}
          {messages.map((message) => (
            <View key={message.id} style={[styles.messageRow, message.role === 'user' && styles.userRow]}>
              <View style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}><Text style={[styles.messageText, message.role === 'user' && styles.userText]}>{message.content}</Text></View>
              {message.roomIds?.map((id) => rooms[id] ? <RoomCard key={`${message.id}-${id}`} room={rooms[id]} /> : null)}
            </View>
          ))}
          {busy ? <View style={styles.pending}><ActivityIndicator color="#285e47" /><Text style={styles.pendingText}>Đang tra cứu...</Text></View> : null}
          <View style={{ height: 8 }} />
        </ScrollView>
        <View style={styles.composerWrap}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.composer}><TextInput value={text} onChangeText={setText} editable={!busy} maxLength={2000} multiline placeholder="Nhập câu hỏi hoặc tiêu chí tìm phòng..." placeholderTextColor="#8b958c" style={styles.input} onSubmitEditing={() => void send(text)} /><Pressable accessibilityRole="button" accessibilityLabel="Gửi tin nhắn" disabled={busy || !text.trim()} onPress={() => void send(text)} style={({ pressed }) => [styles.send, pressed && styles.pressed, (!text.trim() || busy) && styles.disabled]}>{busy ? <ActivityIndicator color="#fff" size="small" /> : <ArrowUp size={19} color="#fff" />}</Pressable></View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#f8faf8' }, fill: { flex: 1 }, header: { marginHorizontal: 20, minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#e8ece7' }, iconButton: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7', alignItems: 'center', justifyContent: 'center', elevation: 1 }, intro: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 13 }, eyebrow: { color: '#8c9a8e', fontSize: 11, fontWeight: '700', letterSpacing: 1.1 }, title: { color: '#203e30', fontSize: 26, fontWeight: '800', marginTop: 4 }, period: { color: '#b77b38' }, description: { color: '#738176', fontSize: 13, lineHeight: 19, marginTop: 5 }, chatHead: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 20, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#e8ece7', backgroundColor: '#fff' }, sparkle: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#285e47', alignItems: 'center', justifyContent: 'center' }, chatHeading: { color: '#203e30', fontSize: 14, fontWeight: '700' }, messages: { flex: 1 }, messageContent: { padding: 16, gap: 12 }, messageRow: { alignItems: 'flex-start', gap: 8 }, userRow: { alignItems: 'flex-end' }, bubble: { maxWidth: '88%', padding: 12, borderRadius: 15 }, assistantBubble: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8ece7', borderBottomLeftRadius: 5 }, userBubble: { backgroundColor: '#285e47', borderBottomRightRadius: 5 }, messageText: { color: '#26382e', fontSize: 14, lineHeight: 21 }, userText: { color: '#fff' }, pending: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 8 }, pendingText: { color: '#738176', fontSize: 13 }, composerWrap: { paddingHorizontal: 14, paddingTop: 9, paddingBottom: 8, borderTopWidth: 1, borderTopColor: '#e8ece7', backgroundColor: '#fff' }, composer: { minHeight: 48, maxHeight: 120, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#e3eadc', backgroundColor: '#fff', borderRadius: 14, paddingLeft: 12, paddingRight: 6 }, input: { flex: 1, minHeight: 42, maxHeight: 104, color: '#203e30', fontSize: 14, paddingTop: 9, paddingBottom: 8 }, send: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#285e47', alignItems: 'center', justifyContent: 'center', elevation: 2 }, pressed: { opacity: 0.8, transform: [{ scale: 0.95 }] }, disabled: { opacity: 0.45 }, error: { color: '#9e4638', fontSize: 12, marginBottom: 7 } });
