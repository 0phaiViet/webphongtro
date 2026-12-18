import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { Bell, LogOut, UserRound } from 'lucide-react-native';

import { RoomCard } from '@/components/room-card';
import { useAuth } from '@/contexts/auth-context';
import {
  confirmSupportTicket,
  getAppointments,
  getDashboardSummary,
  getInvoices,
  getManagedRooms,
  getNotifications,
  getPaymentInfo,
  getRentals,
  getSupportTickets,
  markNotificationRead,
  resolveSupportTicket,
  submitPaymentConfirmation,
  updateAppointment,
  type AppNotification,
  type Appointment,
  type Invoice,
  type PaymentInfo,
  type Rental,
  type SupportTicket,
} from '@/services/account';
import type { Room } from '@/services/rooms';
import { Brand } from '@/components/brand';

type Section = 'overview' | 'rooms' | 'rentals' | 'requests' | 'invoices' | 'notifications';

const colors = {
  ink: '#203e30',
  green: '#285e47',
  muted: '#738176',
  cream: '#f8faf8',
  line: '#e3eadc',
  white: '#ffffff',
  orange: '#d8894c',
  red: '#9e4638',
};

const roleNames: Record<string, string> = {
  tenant: 'Người thuê',
  landlord: 'Chủ trọ',
  admin: 'Quản trị viên',
};

function money(value?: number) {
  return new Intl.NumberFormat('vi-VN').format(value || 0) + ' đ';
}

function statusName(status: string) {
  const names: Record<string, string> = {
    active: 'Đang hiệu lực',
    ended: 'Đã kết thúc',
    unpaid: 'Chưa thanh toán',
    pending_review: 'Chờ chủ trọ duyệt',
    payment_rejected: 'Cần kiểm tra lại',
    paid: 'Đã thanh toán',
    pending: 'Chờ xác nhận',
    confirmed: 'Đã xác nhận',
    cancelled: 'Đã hủy',
    pending_landlord: '\u0043h\u1edd ch\u1ee7 tr\u1ecd k\u00fd',
    pending_tenant: '\u0043h\u1edd ng\u01b0\u1eddi thu\u00ea k\u00fd',
    signed: 'Hai b\u00ean \u0111\u00e3 k\u00fd',
    rejected: '\u0110\u00e3 t\u1eeb ch\u1ed1i',
  completed: 'Hoàn thành',
    open: 'Mới gửi',
    resolved: 'Đã xử lý',
  };
  return names[status] || status;
}

function notificationSection(targetPage: string, role: string): Section {
  if (targetPage === 'invoices') return 'invoices';
  if (targetPage === 'requests') return 'requests';
  if (targetPage === 'rooms') return 'rooms';
  if (targetPage === 'tenants' && role === 'landlord') return 'rentals';
  if (targetPage === 'rental' || targetPage === 'tenants') return 'overview';
  return 'notifications';
}

function ActionButton({
  label,
  onPress,
  secondary = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        secondary && styles.secondaryAction,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Text style={[styles.actionText, secondary && styles.secondaryActionText]}>{label}</Text>
    </Pressable>
  );
}

export default function AccountScreen() {
  const { user, loading: authLoading, signOut } = useAuth();
  const params = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<Section>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [summary, setSummary] = useState<{ roomCount: number; month: string; paid: number; unpaid: number } | null>(null);
  const [paymentInfo, setPaymentInfo] = useState<Record<string, PaymentInfo>>({});
  const [busyAction, setBusyAction] = useState('');

  const sections = useMemo(() => {
    if (user?.role === 'tenant') {
      return [
        { id: 'overview' as const, label: 'Đang thuê', glyph: '⌂' },
        { id: 'invoices' as const, label: 'Hóa đơn', glyph: '▤' },
        { id: 'requests' as const, label: 'Lịch xem & hỗ trợ', glyph: '⌕' },
        { id: 'notifications' as const, label: 'Tin', glyph: '♢' },
      ];
    }
    if (user?.role === 'landlord') {
      return [
        { id: 'overview' as const, label: 'Tổng quan', glyph: '▦' },
        { id: 'rooms' as const, label: 'Phòng', glyph: '⌂' },
        { id: 'rentals' as const, label: '\u0054hu\u00ea', glyph: '\u25a4' },
        { id: 'requests' as const, label: 'Yêu cầu', glyph: '◷' },
        { id: 'invoices' as const, label: 'Hóa đơn', glyph: '▤' },
        { id: 'notifications' as const, label: 'Tin', glyph: '♢' },
      ];
    }
    return [{ id: 'notifications' as const, label: 'Thông báo', glyph: '♢' }];
  }, [user?.role]);

  const load = useCallback(async (pullToRefresh = false) => {
    if (!user) return;
    if (pullToRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const notificationPromise = getNotifications();
      if (user.role === 'tenant') {
        const [nextRentals, nextInvoices, nextAppointments, nextTickets, nextNotifications] = await Promise.all([
          getRentals(),
          getInvoices(),
          getAppointments(),
          getSupportTickets(),
          notificationPromise,
        ]);
        setRentals(nextRentals);
        setAppointments(nextAppointments);
        setTickets(nextTickets);
        setInvoices(nextInvoices);
        setNotifications(nextNotifications.items);
        setUnreadCount(nextNotifications.unreadCount);
      } else if (user.role === 'landlord') {
        const [nextRooms, nextRentals, nextSummary, nextAppointments, nextTickets, nextInvoices, nextNotifications] =
          await Promise.all([
            getManagedRooms(),
            getRentals(),
            getDashboardSummary(),
            getAppointments(),
            getSupportTickets(),
            getInvoices(),
            notificationPromise,
          ]);
        setRooms(nextRooms);
        setRentals(nextRentals);
        setSummary(nextSummary);
        setAppointments(nextAppointments);
        setTickets(nextTickets);
        setInvoices(nextInvoices);
        setNotifications(nextNotifications.items);
        setUnreadCount(nextNotifications.unreadCount);
      } else {
        const nextNotifications = await notificationPromise;
        setNotifications(nextNotifications.items);
        setUnreadCount(nextNotifications.unreadCount);
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không tải được dữ liệu tài khoản.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user]);

  useEffect(() => {
    const requested = params.section as Section | undefined;
    if (requested && ['overview', 'rooms', 'rentals', 'requests', 'invoices', 'notifications'].includes(requested)) setSection(requested);
  }, [params.section]);

  useFocusEffect(useCallback(() => {
    if (user) void load();
    return undefined;
  }, [load, user]));

  async function runAction(key: string, action: () => Promise<unknown>) {
    if (busyAction) return;
    setBusyAction(key);
    setError('');
    try {
      await action();
      await load(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không thực hiện được thao tác.');
    } finally {
      setBusyAction('');
    }
  }

  async function showPayment(invoiceId: string) {
    setBusyAction('payment:' + invoiceId);
    setError('');
    try {
      const payment = await getPaymentInfo(invoiceId);
      setPaymentInfo((current) => ({ ...current, [invoiceId]: payment }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không tải được thông tin thanh toán.');
    } finally {
      setBusyAction('');
    }
  }

  if (authLoading || (!user && loading)) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator size="large" color={colors.green} /></View>
      </SafeAreaView>
    );
  }
  if (!user) return <SafeAreaView style={styles.safe} />;

  const activeRentals = rentals.filter((rental) => rental.status === 'active');

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.layout}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.green} />}>
          <View style={styles.appBar}>
            <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.brandLockup}><Brand /></Pressable>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'Th\u00f4ng b\u00e1o, ' + unreadCount + ' ch\u01b0a \u0111\u1ecdc'}
                onPress={() => setSection('notifications')}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
                <Bell size={20} strokeWidth={1.9} color={colors.green} />
                {unreadCount > 0 ? <Text style={styles.bellCount}>{unreadCount > 9 ? '9+' : unreadCount}</Text> : null}
              </Pressable>
              {user.role !== 'admin' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Trang c\u00e1 nh\u00e2n'}
                  onPress={() => router.push('/profile' as Href)}
                  style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
                  <UserRound size={19} strokeWidth={1.9} color={colors.green} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'\u0110\u0103ng xu\u1ea5t'}
                onPress={() => void signOut().then(() => router.replace('/'))}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
                <LogOut size={18} strokeWidth={1.9} color={colors.muted} />
              </Pressable>
            </View>
          </View>

          <View style={styles.hero}>
            <Text style={styles.eyebrow}>KHÔNG GIAN CỦA BẠN · {roleNames[user.role] || 'Tài khoản'}</Text>
            <Text style={styles.title}>Chào {user.name.split(' ').at(-1)}, một ngày thật vui.</Text>
          </View>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color={colors.green} /></View>
        ) : (
          <>
            {section === 'overview' && user.role === 'tenant' ? (
              <View style={styles.section}>
                {activeRentals.length ? activeRentals.map((rental) => (
                  <View key={rental.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{rental.room}</Text>
                      <Text style={styles.status}>{statusName(rental.status)}</Text>
                    </View>
                    <Text style={styles.body}>{rental.roomCode ? rental.roomCode + ' · ' : ''}{rental.address}, {rental.district}</Text>
                    <View style={styles.divider} />
                    <InfoRow label="Tiền thuê" value={money(rental.rent) + '/tháng'} />
                    <InfoRow label="Ngày bắt đầu" value={rental.startDate} />
                    <InfoRow label="Ngày kết thúc" value={rental.endDate} />
                    <InfoRow label="Chủ trọ" value={rental.owner || 'Chưa có thông tin'} />
                    <InfoRow label="Số điện thoại" value={rental.ownerPhone || 'Chưa có thông tin'} />
                    <ActionButton label={rental.contractStatus === 'pending_tenant' ? '\u0058em v\u00e0 k\u00fd h\u1ee3p đ\u1ed3ng' : '\u0058em h\u1ee3p đ\u1ed3ng'} secondary onPress={() => router.push((`/contract/${rental.id}`) as Href)} />
                    <ActionButton label={'G\u1eedi y\u00eau c\u1ea7u h\u1ed7 tr\u1ee3'} secondary onPress={() => router.push((`/support-ticket/${rental.id}`) as Href)} />
                  </View>
                )) : <Empty text="Bạn chưa có phòng đang thuê." />}
                {rentals.some((rental) => rental.status !== 'active') ? (
                  <Text style={styles.mutedNote}>Lịch sử thuê: {rentals.filter((rental) => rental.status !== 'active').length} hợp đồng đã kết thúc</Text>
                ) : null}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{'Lịch hẹn xem phòng'}</Text>
                  {appointments.length ? appointments.map((appointment) => (
                    <View key={'tenant-appointment-' + appointment.id} style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>{appointment.room}</Text>
                        <Text style={styles.status}>{statusName(appointment.status)}</Text>
                      </View>
                      <InfoRow label={'Ngày xem'} value={appointment.date} />
                      <InfoRow label={'Giờ xem'} value={appointment.time} />
                      {['pending', 'confirmed'].includes(appointment.status) ? (
                        <ActionButton label={'Hủy lịch hẹn'} secondary disabled={busyAction === 'appointment:' + appointment.id} onPress={() => void runAction('appointment:' + appointment.id, () => updateAppointment(appointment.id, 'cancelled'))} />
                      ) : null}
                    </View>
                  )) : <Empty text={'Bạn chưa có lịch hẹn xem phòng.'} />}
                </View>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{'Yêu cầu hỗ trợ của bạn'}</Text>
                  {tickets.length ? tickets.map((ticket) => (
                    <View key={'tenant-ticket-' + ticket.id} style={styles.card}>
                      <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle}>{ticket.title}</Text>
                        <Text style={styles.status}>{statusName(ticket.status)}</Text>
                      </View>
                      <Text style={styles.body}>{ticket.room}</Text>
                      <Text style={styles.body}>{ticket.content}</Text>
                    </View>
                  )) : <Empty text={'Bạn chưa gửi yêu cầu hỗ trợ nào.'} />}
                </View>
              </View>
            ) : null}

            {section === 'overview' && user.role === 'landlord' ? (
              <View style={styles.section}>
                <View style={styles.metrics}>
                  <Metric label="Phòng đang quản lý" value={String(summary?.roomCount ?? rooms.length)} />
                  <Metric label="Đã thu tháng này" value={money(summary?.paid)} />
                  <Metric label="Cần thu tháng này" value={money(summary?.unpaid)} />
                </View>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Việc cần theo dõi</Text>
                  <InfoRow label="Lịch xem chờ xác nhận" value={String(appointments.filter((item) => item.status === 'pending').length)} />
                  <InfoRow label="Yêu cầu hỗ trợ mới" value={String(tickets.filter((item) => item.status === 'open').length)} />
                  <InfoRow label="Báo thanh toán chờ duyệt" value={String(invoices.filter((item) => item.status === 'pending_review').length)} />
                </View>
                <ActionButton label="Quản lý yêu cầu" onPress={() => setSection('requests')} />
              </View>
            ) : null}

            {section === 'overview' && user.role === 'admin' ? (
              <View style={styles.section}>
                <Empty text="Theo dõi số tin chờ xử lý và mở danh sách kiểm duyệt phòng trọ." />
                <ActionButton label="Mở tổng quan kiểm duyệt" onPress={() => router.push('/moderation' as Href)} />
              </View>
            ) : null}

            {section === 'rentals' && user.role === 'landlord' ? (
              <View style={styles.section}>
                <ActionButton label={'T\u1ea1o h\u1ee3p \u0111\u1ed3ng thu\u00ea'} onPress={() => router.push('/rental-editor' as Href)} />
                {rentals.length ? rentals.map((rental) => (
                  <View key={'landlord-rental-' + rental.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{rental.roomCode ? rental.roomCode + ' \u00b7 ' : ''}{rental.room}</Text>
                      <Text style={styles.status}>{statusName(rental.contractStatus || rental.status)}</Text>
                    </View>
                    <Text style={styles.body}>{rental.tenant || 'Ng\u01b0\u1eddi thu\u00ea'}{rental.tenantEmail ? ' \u00b7 ' + rental.tenantEmail : ''}</Text>
                    <Text style={styles.body}>{rental.address}, {rental.district}</Text>
                    <View style={styles.divider} />
                    <InfoRow label={'Th\u1eddi h\u1ea1n'} value={`${rental.startDate} \u2014 ${rental.endDate}`} />
                    <InfoRow label={'Ti\u1ec1n thu\u00ea'} value={money(rental.rent) + '/th\u00e1ng'} />
                    <InfoRow label={'Ti\u1ec1n c\u1ecdc'} value={money(rental.deposit)} />
                    <ActionButton label={rental.contractStatus === 'pending_landlord' ? 'Xem v\u00e0 k\u00fd h\u1ee3p \u0111\u1ed3ng' : 'Xem h\u1ee3p \u0111\u1ed3ng'} secondary onPress={() => router.push((`/contract/${rental.id}`) as Href)} />
                  </View>
                )) : <Empty text={'Ch\u01b0a c\u00f3 h\u1ee3p \u0111\u1ed3ng thu\u00ea n\u00e0o.'} />}
              </View>
            ) : null}

            {section === 'rooms' && user.role === 'landlord' ? (
              <View style={styles.section}>
                <ActionButton label={'\u0110\u0103ng ph\u00f2ng m\u1edbi'} onPress={() => router.push('/room-editor/new' as Href)} />
                {rooms.length ? rooms.map((room) => (
                  <View key={room.id}>
                    <RoomCard room={room} />
                    <ActionButton label={'S\u1eeda tin ph\u00f2ng'} secondary onPress={() => router.push(`/room-editor/${room.id}` as Href)} />
                  </View>
                )) : <Empty text={'\u0042\u1ea1n ch\u01b0a \u0111\u0103ng ph\u00f2ng n\u00e0o.'} />}
              </View>
            ) : null}

            {section === 'requests' ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Lịch hẹn xem phòng</Text>
                {appointments.length ? appointments.map((appointment) => (
                  <View key={'appointment-' + appointment.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{appointment.room}</Text>
                      <Text style={styles.status}>{statusName(appointment.status)}</Text>
                    </View>
                    <Text style={styles.body}>{appointment.name} · {appointment.phone}</Text>
                    <Text style={styles.body}>{appointment.date} lúc {appointment.time}</Text>
                    {user.role === 'landlord' && appointment.status === 'pending' ? (
                      <ActionButton
                        label="Xác nhận lịch hẹn"
                        disabled={busyAction === 'appointment:' + appointment.id}
                        onPress={() => void runAction('appointment:' + appointment.id, () => updateAppointment(appointment.id, 'confirmed'))}
                      />
                    ) : user.role === 'landlord' && appointment.status === 'confirmed' ? (
                      <ActionButton
                        label="Đánh dấu hoàn thành"
                        disabled={busyAction === 'appointment:' + appointment.id}
                        onPress={() => void runAction('appointment:' + appointment.id, () => updateAppointment(appointment.id, 'completed'))}
                      />
                    ) : null}
                  </View>
                )) : <Empty text="Chưa có lịch hẹn xem phòng." />}

                <Text style={[styles.sectionTitle, styles.sectionGap]}>Yêu cầu hỗ trợ</Text>
                {tickets.length ? tickets.map((ticket) => (
                  <View key={'ticket-' + ticket.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{ticket.title}</Text>
                      <Text style={styles.status}>{statusName(ticket.status)}</Text>
                    </View>
                    <Text style={styles.body}>{ticket.room}</Text>
                    <Text style={styles.body}>{ticket.content}</Text>
                    {user.role === 'landlord' && ticket.status === 'open' ? (
                      <ActionButton
                        label="Xác nhận đã tiếp nhận"
                        disabled={busyAction === 'ticket:' + ticket.id}
                        onPress={() => void runAction('ticket:' + ticket.id, () => confirmSupportTicket(ticket.id))}
                      />
                    ) : user.role === 'landlord' && ticket.status === 'confirmed' ? (
                      <ActionButton
                        label="Đánh dấu đã xử lý"
                        disabled={busyAction === 'ticket:' + ticket.id}
                        onPress={() => void runAction('ticket:' + ticket.id, () => resolveSupportTicket(ticket.id))}
                      />
                    ) : null}
                  </View>
                )) : <Empty text="Chưa có yêu cầu hỗ trợ." />}
              </View>
            ) : null}

            {section === 'invoices' ? (
              <View style={styles.section}>
                {invoices.length ? invoices.map((invoice) => (
                  <View key={invoice.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{invoice.room}</Text>
                      <Text style={styles.status}>{statusName(invoice.status)}</Text>
                    </View>
                    <Text style={styles.body}>{invoice.roomCode || ''} · {invoice.month}</Text>
                    <View style={styles.divider} />
                    <InfoRow label="Tiền phòng" value={money(invoice.rent)} />
                    <InfoRow label="Dịch vụ" value={money(invoice.service)} />
                    <InfoRow label="Điện" value={money((invoice.electricityCurrent - invoice.electricityPrevious) * invoice.electricityRate)} />
                    <InfoRow label="Nước" value={money((invoice.waterCurrent - invoice.waterPrevious) * invoice.waterRate)} />
                    <InfoRow label="Tổng cộng" value={money(invoice.total)} strong />
                    {user.role === 'tenant' && invoice.status !== 'paid' ? (
                      <ActionButton
                        label={paymentInfo[invoice.id] ? 'Ẩn thông tin QR' : 'Xem QR thanh toán'}
                        secondary={Boolean(paymentInfo[invoice.id])}
                        disabled={busyAction === 'payment:' + invoice.id}
                        onPress={() => {
                          if (paymentInfo[invoice.id]) {
                            setPaymentInfo((current) => {
                              const next = { ...current };
                              delete next[invoice.id];
                              return next;
                            });
                          } else void showPayment(invoice.id);
                        }}
                      />
                    ) : null}
                    {paymentInfo[invoice.id] ? (
                      <PaymentPanel
                        invoice={invoice}
                        payment={paymentInfo[invoice.id]}
                        busy={busyAction === 'payment-confirm:' + invoice.id}
                        onConfirm={() => void runAction('payment-confirm:' + invoice.id, () => submitPaymentConfirmation(invoice.id))}
                      />
                    ) : null}
                  </View>
                )) : <Empty text="Chưa có hóa đơn." />}
              </View>
            ) : null}

            {section === 'notifications' ? (
              <View style={styles.section}>
                {notifications.length ? notifications.map((notification) => (
                  <Pressable
                    key={notification.id}
                    disabled={busyAction === 'notification:' + notification.id}
                    onPress={() => {
                      const requestedDestination = notificationSection(notification.targetPage, user.role);
                      const destination = sections.some((item) => item.id === requestedDestination)
                        ? requestedDestination
                        : 'notifications';
                      if (notification.readAt) setSection(destination);
                      else void runAction('notification:' + notification.id, () => markNotificationRead(notification.id)).then(() => setSection(destination));
                    }}
                    style={({ pressed }) => [styles.card, !notification.readAt && styles.unreadCard, pressed && styles.pressed]}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{notification.title}</Text>
                      {!notification.readAt ? <Text style={styles.unreadDot}>MỚI</Text> : null}
                    </View>
                    <Text style={styles.body}>{notification.message}</Text>
                    <Text style={styles.mutedNote}>{notification.createdAt ? new Date(notification.createdAt).toLocaleString('vi-VN') : ''}</Text>
                  </Pressable>
                )) : <Empty text="Bạn chưa có thông báo." />}
              </View>
            ) : null}
          </>
        )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, strong && styles.strongValue]}>{value}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <View style={styles.empty}><Text style={styles.emptyText}>{text}</Text></View>;
}

function PaymentPanel({
  invoice,
  payment,
  busy,
  onConfirm,
}: {
  invoice: Invoice;
  payment: PaymentInfo;
  busy: boolean;
  onConfirm: () => void;
}) {
  if (!payment.configured) {
    return <Text style={styles.paymentMessage}>{payment.message || 'Chủ trọ chưa cấu hình tài khoản nhận tiền.'}</Text>;
  }
  return (
    <View style={styles.paymentPanel}>
      {payment.qrImageUrl ? <Image source={{ uri: payment.qrImageUrl }} style={styles.qr} resizeMode="contain" /> : null}
      <Text style={styles.paymentTitle}>{payment.accountName}</Text>
      <Text style={styles.body}>Số tài khoản: {payment.bankAccount}</Text>
      <Text style={styles.body}>Nội dung: {payment.content}</Text>
      <Text style={styles.body}>Số tiền: {money(payment.amount)}</Text>
      {invoice.status === 'pending_review' ? (
        <Text style={styles.paymentMessage}>Bạn đã báo thanh toán. Đang chờ chủ trọ xác nhận.</Text>
      ) : (
        <ActionButton label="Tôi đã thanh toán" onPress={onConfirm} disabled={busy} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  layout: { flex: 1, backgroundColor: colors.cream },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 22, paddingBottom: 26 },
  center: { minHeight: 180, alignItems: 'center', justifyContent: 'center' },
  appBar: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.line },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 39, height: 39, borderRadius: 14, borderBottomLeftRadius: 6, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-3deg' }] },
  brandGlyph: { color: '#fff8e9', fontSize: 27, lineHeight: 31, fontWeight: '700' },
  brandSpark: { position: 'absolute', color: '#d4a957', fontSize: 10, top: 1, right: 5 },
  brandName: { color: colors.green, fontSize: 24, fontWeight: '800', letterSpacing: -1 },
  brandAccent: { color: '#b77b38', fontWeight: '600' },
  brandRegistered: { color: '#b77b38', fontSize: 8, fontWeight: '600', position: 'relative', top: -8 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: { width: 40, height: 40, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  bellGlyph: { color: colors.green, fontSize: 24, lineHeight: 27 },
  bellCount: { position: 'absolute', minWidth: 16, height: 16, paddingHorizontal: 3, top: -4, right: -4, borderRadius: 8, backgroundColor: colors.orange, color: colors.white, textAlign: 'center', fontSize: 9, fontWeight: '800' },
  logoutGlyph: { color: colors.muted, fontSize: 21, transform: [{ rotate: '45deg' }] },
  hero: { paddingTop: 25, paddingBottom: 19 },
  eyebrow: { color: '#80956e', fontSize: 9, fontWeight: '700', letterSpacing: 1.3, marginBottom: 8 },
  title: { color: '#273d2d', fontSize: 25, lineHeight: 33, fontWeight: '600', letterSpacing: -0.65 },
  subtitle: { color: '#8c9686', fontSize: 12, marginTop: 6 },
  section: { gap: 13, paddingBottom: 16 },
  sectionTitle: { color: '#597545', fontSize: 17, fontWeight: '600', marginBottom: 1 },
  sectionGap: { marginTop: 12 },
  card: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 16, gap: 9 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  cardTitle: { flex: 1, color: colors.ink, fontSize: 16, lineHeight: 22, fontWeight: '800' },
  status: { color: colors.green, backgroundColor: '#edf4e8', borderRadius: 7, paddingHorizontal: 9, paddingVertical: 5, fontSize: 11, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 3 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  infoLabel: { color: colors.muted, fontSize: 13, flex: 1 },
  infoValue: { color: colors.ink, fontSize: 13, fontWeight: '600', textAlign: 'right', flex: 1 },
  strongValue: { color: colors.green, fontSize: 15, fontWeight: '800' },
  actionButton: { minHeight: 44, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 5, elevation: 2, shadowColor: '#204b36', shadowOpacity: 0.13, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  secondaryAction: { backgroundColor: '#eef4e9' },
  actionText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  secondaryActionText: { color: colors.green },
  pressed: { opacity: 0.84, transform: [{ scale: 0.995 }] },
  disabled: { opacity: 0.55 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  metric: { width: '48%', minHeight: 94, padding: 14, borderRadius: 9, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  metricValue: { color: '#587545', fontSize: 18, fontWeight: '600' },
  metricLabel: { color: '#97a28a', fontSize: 11, lineHeight: 16, marginTop: 6 },
  empty: { minHeight: 105, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 21 },
  mutedNote: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  error: { color: colors.red, backgroundColor: '#fbeeea', borderRadius: 13, padding: 12, fontSize: 13, lineHeight: 19, marginBottom: 13 },
  unreadCard: { borderColor: '#c3d8c5', backgroundColor: '#fbfdf9' },
  unreadDot: { color: colors.orange, fontSize: 10, fontWeight: '900' },
  paymentPanel: { alignItems: 'center', borderRadius: 9, backgroundColor: '#f8faf6', padding: 13, gap: 8 },
  qr: { width: 220, height: 220, backgroundColor: colors.white, borderRadius: 12 },
  paymentTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  paymentMessage: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', padding: 12 },
  bottomNav: { minHeight: 68, paddingHorizontal: 8, paddingTop: 7, paddingBottom: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
  bottomTab: { flex: 1, minWidth: 0, height: 54, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 9 },
  bottomIcon: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 8, position: 'relative' },
  bottomIconActive: { backgroundColor: '#edf4e8' },
  bottomGlyph: { color: '#899482', fontSize: 20, lineHeight: 23, fontWeight: '600' },
  bottomGlyphActive: { color: colors.green },
  bottomLabel: { maxWidth: '100%', color: '#879181', fontSize: 9, fontWeight: '600' },
  bottomLabelActive: { color: colors.green, fontWeight: '800' },
  bottomBadge: { position: 'absolute', width: 7, height: 7, top: 1, right: 2, borderRadius: 4, backgroundColor: colors.orange },
});
