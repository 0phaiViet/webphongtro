import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Circle, Inbox } from 'lucide-react';
import { api, type NotificationItem } from '../../services/api';

export function NotificationBell({ onNavigate }: { onNavigate: (targetPage: string) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const container = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.notifications.list();
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch {
      // Keep the rest of the page usable while the notification request is unavailable.
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  async function markAllRead() {
    try {
      await api.notifications.readAll();
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch {
      void load();
    }
  }

  async function openItem(item: NotificationItem) {
    if (!item.readAt) {
      try {
        await api.notifications.read(item.id);
        setItems((current) => current.map((row) => row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row));
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        void load();
      }
    }
    setOpen(false);
    onNavigate(item.targetPage);
  }

  return (
    <div className="notification-container" ref={container}>
      <button
        className="icon-button notification-button"
        aria-label={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void load();
        }}
      >
        <Bell size={19} />
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && (
        <section className="notification-popover" role="dialog" aria-label="Thông báo">
          <div className="popover-heading">
            <div>
              <h3>Thông báo</h3>
              <small>{unreadCount ? `${unreadCount} thông báo chưa đọc` : 'Bạn đã xem hết thông báo mới'}</small>
            </div>
            {unreadCount > 0 && (
              <button className="notification-read-all" onClick={() => void markAllRead()}>
                <CheckCheck size={15} /> Đọc tất cả
              </button>
            )}
          </div>
          <div className="notification-list">
            {items.length ? items.map((item) => (
              <button className={`notification-item ${item.readAt ? 'is-read' : 'is-unread'}`} key={item.id} onClick={() => void openItem(item)}>
                <span className={`notification-icon notification-${item.category}`}><Bell size={16} /></span>
                <span className="notification-copy">
                  <strong>{item.title}</strong>
                  <span>{item.message}</span>
                  <small>{new Date(item.createdAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })}</small>
                </span>
                {!item.readAt && <Circle className="notification-unread-dot" size={9} fill="currentColor" />}
              </button>
            )) : (
              <div className="notification-empty"><Inbox size={23} /><span>Chưa có thông báo nào.</span></div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
