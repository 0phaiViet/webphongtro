import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useLocalSearchParams, usePathname, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Building2, ClipboardCheck, FileText, Heart, House, LayoutDashboard, Search, Settings2, Sparkles, Users } from 'lucide-react-native';

import { useAuth } from '@/contexts/auth-context';

const paths = {
  discover: '/', saved: '/saved', rental: '/account?section=overview', invoices: '/account?section=invoices',
  requests: '/account?section=requests', chat: '/chat', overview: '/account?section=overview',
  rooms: '/account?section=rooms', tenants: '/account?section=rentals', bank: '/bank', adminOverview: '/account?section=overview', moderation: '/moderation',
};

export function BottomNavigation() {
  const { user } = useAuth();
  const pathname = usePathname();
  const params = useLocalSearchParams<{ section?: string }>();
  const insets = useSafeAreaInsets();
  const items = useMemo(() => {
    if (!user || !['/', '/account', '/saved', '/bank', '/chat', '/moderation'].includes(pathname)) return [];
    if (user.role === 'admin' && !['/account', '/moderation'].includes(pathname)) return [];
    if (user.role === 'tenant') return [
      { id: 'discover', label: 'Khám phá phòng', Icon: Search },
      { id: 'saved', label: 'Phòng đã lưu', Icon: Heart },
      { id: 'rental', label: 'Phòng đang thuê', Icon: House },
      { id: 'invoices', label: 'Hóa đơn', Icon: FileText },
      { id: 'requests', label: 'Lịch xem & hỗ trợ', Icon: FileText },
      { id: 'chat', label: 'Trợ lý Trọ Vui', Icon: Sparkles },
    ];
    if (user.role === 'landlord') return [
      { id: 'overview', label: 'Tổng quan', Icon: LayoutDashboard },
      { id: 'rooms', label: 'Quản lý phòng', Icon: Building2 },
      { id: 'tenants', label: 'Người thuê & hợp đồng', Icon: Users },
      { id: 'invoices', label: 'Hóa đơn & thu tiền', Icon: FileText },
      { id: 'bank', label: 'Tài khoản ngân hàng', Icon: Settings2 },
      { id: 'requests', label: 'Lịch xem & hỗ trợ', Icon: House },
      { id: 'chat', label: 'Trợ lý Trọ Vui', Icon: Sparkles },
    ];
    return [
      { id: 'adminOverview', label: 'Tổng quan kiểm duyệt', Icon: LayoutDashboard },
      { id: 'moderation', label: 'Kiểm duyệt tin', Icon: ClipboardCheck },
    ];
  }, [pathname, user]);

  if (!items.length) return null;

  const current = pathname === '/' ? 'discover' : pathname === '/saved' ? 'saved' : pathname === '/bank' ? 'bank' : pathname === '/chat' ? 'chat' : pathname === '/moderation' ? 'moderation' : (params.section || 'overview');

  return (
    <View style={[styles.shell, { paddingBottom: Math.max(insets.bottom, 7) }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.items}>
        {items.map(({ id, label, Icon }) => {
          const active = current === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
              onPress={() => router.replace(paths[id as keyof typeof paths] as never)}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View style={[styles.iconWrap, active && styles.activeIconWrap]}>
                <Icon size={20} strokeWidth={1.9} color={active ? '#315c36' : '#68756c'} />
              </View>
              <Text numberOfLines={1} style={[styles.label, active && styles.activeLabel]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e8ece7' },
  items: { minWidth: '100%', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 5, paddingTop: 5 },
  item: { minWidth: 64, maxWidth: 118, flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingTop: 2, paddingBottom: 4, borderRadius: 11 },
  iconWrap: { width: 36, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activeIconWrap: { backgroundColor: '#edf4e8' },
  label: { color: '#68756c', fontSize: 10, fontWeight: '500', marginTop: 1 },
  activeLabel: { color: '#315c36', fontWeight: '700' },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});
