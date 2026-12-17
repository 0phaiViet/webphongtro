import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Check, House, RotateCcw, Sparkles } from 'lucide-react';
import type { ChatMessage, Invoice, Role, Room } from '../../shared/types/models';
import { invoiceTotal, money, normalize, shortPrice, useStoredState } from '../../shared/lib/utils';

interface Props {
  role: Role;
  rooms: Room[];
  invoices: Invoice[];
  onOpen: (room: Room) => void;
}

export default function Chat({ role, rooms, invoices, onOpen }: Props) {
  const greeting =
    role === 'tenant'
      ? 'Chào Minh Anh! Mình là trợ lý Trọ Vui. Bạn đang tìm một căn phòng như thế nào? Hãy cho mình biết khu vực, ngân sách và những tiện ích bạn cần nhé.'
      : 'Chào anh Hoàng! Mình có thể giúp anh tra cứu phòng trống, tổng hợp hóa đơn và xem tình hình thu tiền từ dữ liệu mẫu hiện tại.';
  const [messages, setMessages] = useStoredState<ChatMessage[]>(`trovui-chat-${role}-v1`, [
    { id: 1, role: 'assistant', content: greeting },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [criteria, setCriteria] = useState({
    district: '',
    type: '',
    maxPrice: 0,
    amenities: [] as string[],
  });
  const bottom = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function send(text: string) {
    if (!text.trim() || thinking) return;
    const question = text.trim();
    setInput('');
    setMessages((previous) => [...previous, { id: Date.now(), role: 'user', content: question }]);
    setThinking(true);
    const normalized = normalize(question);
    const requestedLocation = normalized.match(
      /\b(?:o|tai|khu vuc)\s+(.+?)(?=,|\s+(?:duoi|toi da|gia|ngan sach|co|can|studio|phong|voi)\b|$)/,
    )?.[1];
    const district = requestedLocation || criteria.district;
    const type = normalized.includes('studio')
      ? 'Studio'
      : normalized.includes('can ho mini')
        ? 'C?n h? mini'
        : normalized.includes('phong tro')
          ? 'Ph?ng tr?'
          : criteria.type;
    const budget = normalized.match(
      /(?:duoi|toi da|khoang|ngan sach)\s*(\d+(?:[.,]\d+)?)\s*(?:trieu|tr)/,
    );
    const amenities = [
      ...new Set([
        ...criteria.amenities,
        ...(['may lanh', 'noi that', 'ban cong', 'gac lung'] as const)
          .filter((item) => normalized.includes(item))
          .map(
            (item) =>
              ({
                'may lanh': 'Máy lạnh',
                'noi that': 'Nội thất',
                'ban cong': 'Ban công',
                'gac lung': 'Gác lửng',
              })[item],
          ),
      ]),
    ];
    const nextCriteria = normalized.includes('tim lai')
      ? { district: '', type: '', maxPrice: 0, amenities: [] }
      : {
          district,
          type,
          maxPrice: budget ? Number(budget[1].replace(',', '.')) * 1000000 : criteria.maxPrice,
          amenities,
        };
    setCriteria(nextCriteria);
    timer.current = setTimeout(() => {
      let reply: ChatMessage;
      if (role === 'landlord') {
        const managed = rooms.filter((room) => room.ownerManaged);
        const unpaid = invoices.filter((item) => item.status === 'unpaid');
        reply = {
          id: Date.now(),
          role: 'assistant',
          content:
            normalized.includes('hoa don') ||
            normalized.includes('thu tien') ||
            normalized.includes('doanh thu')
              ? `Hiện có ${unpaid.length} hóa đơn chờ thanh toán, tổng cộng ${money(unpaid.reduce((sum, item) => sum + invoiceTotal(item), 0))}. ${unpaid.map((item) => `${item.room} — ${item.tenant}: ${money(invoiceTotal(item))}`).join('; ')}. Anh có thể mở mục Hóa đơn & thu tiền để xem chi tiết.`
              : `Anh đang quản lý ${managed.length} phòng: ${managed.filter((room) => room.status === 'occupied').length} đang thuê, ${managed.filter((room) => room.status === 'available').length} còn trống và ${managed.filter((room) => room.status === 'maintenance').length} đang bảo trì. Đây là các phòng đang có thể cho thuê:`,
          roomIds:
            normalized.includes('hoa don') ||
            normalized.includes('thu tien') ||
            normalized.includes('doanh thu')
              ? undefined
              : managed.filter((room) => room.status === 'available').map((room) => room.id),
        };
      } else if (/hoa don|tien dien|tien nuoc|dang thue/.test(normalized)) {
        const bill = invoices.find(
          (item) => item.tenant === 'Nguyễn Minh Anh' && item.month === '2026-10',
        );
        reply = {
          id: Date.now(),
          role: 'assistant',
          content: bill
            ? `Hóa đơn tháng 10/2026 của phòng 201 có tổng ${money(invoiceTotal(bill))}: tiền phòng ${money(bill.rent)}, điện ${bill.electricityCurrent - bill.electricityPrevious} kWh (${money((bill.electricityCurrent - bill.electricityPrevious) * bill.electricityRate)}), nước ${bill.waterCurrent - bill.waterPrevious} m³ và dịch vụ ${money(bill.service)}. Trạng thái: ${bill.status === 'paid' ? 'đã thanh toán' : 'chờ thanh toán'}. Bạn có thể xem tại mục Phòng đang thuê.`
            : 'Bạn chưa có hóa đơn mẫu. Hãy kiểm tra mục Phòng đang thuê nhé.',
        };
      } else {
        const matches = rooms
          .filter(
            (room) =>
              room.status === 'available' &&
              (!nextCriteria.type || room.type === nextCriteria.type) &&
              (!nextCriteria.district || normalize(room.district).includes(normalize(nextCriteria.district))) &&
              (!nextCriteria.maxPrice || room.price <= nextCriteria.maxPrice) &&
              nextCriteria.amenities.every((item) => room.amenities.includes(item)),
          )
          .sort((a, b) => a.price - b.price);
        reply = {
          id: Date.now(),
          role: 'assistant',
          content: matches.length
            ? `Mình tìm được ${matches.length} phòng trong dữ liệu mẫu${nextCriteria.district ? ` tại ${nextCriteria.district}` : ''}${nextCriteria.maxPrice ? ` với ngân sách tối đa ${money(nextCriteria.maxPrice)}/tháng` : ''}${nextCriteria.amenities.length ? `, có ${nextCriteria.amenities.join(', ').toLowerCase()}` : ''}. Bạn có thể xem các gợi ý dưới đây. Hãy thêm tiêu chí nếu muốn mình lọc kỹ hơn, hoặc gõ “tìm lại” để bắt đầu mới.`
            : 'Chưa có phòng mẫu đáp ứng tất cả tiêu chí. Bạn thử gõ “tìm lại”, rồi chọn ngân sách hoặc khu vực khác nhé.',
          roomIds: matches.slice(0, 3).map((room) => room.id),
        };
      }
      setMessages((previous) => [...previous, reply]);
      setThinking(false);
    }, 650);
  }
  const suggestions =
    role === 'tenant'
      ? [
          'Phòng dưới 3 triệu ở Thủ Đức',
          'Studio có nội thất ở Bình Thạnh',
          'Xem hóa đơn phòng đang thuê',
        ]
      : [
          'Có bao nhiêu phòng còn trống?',
          'Tổng hợp hóa đơn chưa thu',
          'Tình hình các phòng đang thuê',
        ];

  return (
    <>
      <div className="page-intro">
        <div>
          <div className="eyebrow">
            <span className="tiny-line" /> TRỢ LÝ CỦA RIÊNG BẠN
          </div>
          <h1>
            Chuyện tìm nhà, cứ hỏi mình<span className="green-text">.</span>
          </h1>
          <p>Một người bạn nhỏ, giúp bạn tìm thông tin nhanh hơn.</p>
        </div>
      </div>
      <section className="chat-layout">
        <aside className="chat-info">
          <div className="big-bot">
            <Sparkles size={33} />
          </div>
          <h2>
            Xin chào,
            <br />
            mình là Trọ Vui AI.
          </h2>
          <p>
            {role === 'tenant'
              ? 'Cùng tìm một căn phòng hợp túi tiền, đúng sở thích và thật gần với cuộc sống bạn muốn.'
              : 'Một trợ lý giúp bạn theo dõi phòng trọ và hóa đơn trong cùng một nơi.'}
          </p>
          <div className="chat-capabilities">
            <span>
              <Check size={15} />
              Tra cứu dữ liệu phòng
            </span>
            <span>
              <Check size={15} />
              Gợi ý theo tiêu chí
            </span>
            <span>
              <Check size={15} />
              Tìm thông tin hóa đơn
            </span>
          </div>
        </aside>
        <div className="chat-panel">
          <div className="chat-panel-heading">
            <div className="assistant-avatar">
              <Sparkles size={18} />
            </div>
            <div>
              <strong>Trợ lý Trọ Vui</strong>
              <small>
                <span />
                Sẵn sàng lắng nghe
              </small>
            </div>
            <button
              className="icon-button"
              aria-label="Bắt đầu hội thoại mới"
              title="Hội thoại mới"
              onClick={() => {
                if (timer.current) clearTimeout(timer.current);
                setThinking(false);
                setCriteria({ district: '', type: '', maxPrice: 0, amenities: [] });
                setMessages([{ id: Date.now(), role: 'assistant', content: greeting }]);
              }}
            >
              <RotateCcw size={17} />
            </button>
          </div>
          <div className="chat-messages" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={`chat-message message-${message.role}`}>
                {message.role === 'assistant' && (
                  <span className="message-avatar">
                    <Sparkles size={15} />
                  </span>
                )}
                <div>
                  <div className="message-bubble">{message.content}</div>
                  {message.roomIds?.map((id) => {
                    const room = rooms.find((item) => item.id === id);
                    return (
                      room && (
                        <button className="chat-room" key={id} onClick={() => onOpen(room)}>
                          <img src={room.image} alt="" />
                          <span>
                            <strong>{room.title}</strong>
                            <small>
                              {room.district} · {room.area} m²
                            </small>
                            <b>{shortPrice(room.price)} triệu / tháng</b>
                          </span>
                          <ArrowRight size={17} />
                        </button>
                      )
                    );
                  })}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="typing-indicator">
                <Sparkles size={15} />
                <span />
                <span />
                <span />
                <small>Đang tìm thông tin...</small>
              </div>
            )}
            <div ref={bottom} />
          </div>
          <div className="chat-bottom">
            <div className="suggestion-chips">
              {suggestions.map((text) => (
                <button disabled={thinking} key={text} onClick={() => send(text)}>
                  {text}
                  <ArrowRight size={12} />
                </button>
              ))}
            </div>
            <form
              className="chat-input"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <House size={19} />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  role === 'tenant'
                    ? 'Mình muốn tìm phòng ở Bình Thạnh, dưới 5 triệu...'
                    : 'Hỏi về phòng trống, hóa đơn, doanh thu...'
                }
                aria-label="Nội dung tin nhắn"
                maxLength={2000}
              />
              <button
                className="send-button"
                type="submit"
                disabled={!input.trim() || thinking}
                aria-label="Gửi tin nhắn"
              >
                <ArrowUp size={19} />
              </button>
            </form>
            <p className="chat-disclaimer">
              Gợi ý dựa trên dữ liệu mẫu. Hãy xác nhận thông tin thực tế với chủ trọ.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
