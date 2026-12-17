import { useEffect, useRef, useState } from 'react';
import { ArrowUp, RotateCcw, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import type { Room, ChatMessage } from '../../shared/types/models';
import { shortPrice } from '../../shared/lib/utils';

export default function LiveChat({
  rooms,
  onOpen,
}: {
  rooms: Room[];
  onOpen: (room: Room) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    api.chat
      .history()
      .then((rows) => {
        if (active) setMessages(rows);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, pending]);
  async function send(message: string) {
    if (!message.trim() || pending) return;
    setPending(true);
    setError('');
    setText('');
    setMessages((rows) => [...rows, { id: Date.now(), role: 'user', content: message }]);
    try {
      const response = await api.chat.send(message);
      setMessages((rows) => [
        ...rows,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: response.reply,
          roomIds: response.roomIds,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể gửi câu hỏi.');
      setText(message);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <div className="page-intro">
        <div>
          <div className="eyebrow">TRỢ LÝ CỦA BẠN</div>
          <h1>
            Trọ Vui AI<span className="green-text">.</span>
          </h1>
          <p>Trò chuyện tự nhiên, tìm phòng và tra cứu hóa đơn từ dữ liệu của bạn.</p>
        </div>
      </div>
      <div className="chat-panel live-chat">
        <div className="chat-panel-heading">
          <div className="assistant-avatar">
            <Sparkles size={19} />
          </div>
          <strong>Trợ lý Trọ Vui</strong>
          <button
            className="icon-button"
            disabled={pending}
            aria-label="Xóa hội thoại"
            onClick={async () => {
              setPending(true);
              try {
                await api.chat.clear();
                setMessages([]);
                setError('');
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Không thể xóa.');
              } finally {
                setPending(false);
              }
            }}
          >
            <RotateCcw size={18} />
          </button>
        </div>
        <div className="chat-messages" aria-live="polite">
          {!messages.length && (
            <p className="message-bubble">
              Xin chào! Bạn muốn tìm phòng ở khu vực nào, ngân sách bao nhiêu? Bạn cũng có thể hỏi
              về hóa đơn của mình.
            </p>
          )}
          {messages.map((m) => (
            <div className={`chat-message message-${m.role}`} key={m.id}>
              <div>
                <div className="message-bubble">{m.content}</div>
                {m.roomIds?.map((id) => {
                  const room = rooms.find((r) => r.id === id);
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
                      </button>
                    )
                  );
                })}
              </div>
            </div>
          ))}
          {pending && <p className="subtle">Đang tra cứu thông tin...</p>}
          <div ref={bottom} />
        </div>
        <div className="chat-bottom">
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <input
              aria-label="Nội dung tin nhắn"
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ví dụ: tìm phòng dưới 3 triệu ở Đà Nẵng..."
            />
            <button
              className="send-button"
              disabled={pending || !text.trim()}
              aria-label="Gửi tin nhắn"
            >
              <ArrowUp size={18} />
            </button>
          </form>
          <p className="chat-disclaimer">
            Không có khóa OpenAI: trợ lý dùng bộ lọc quy tắc. Có khóa: OpenAI phân tích tiêu chí,
            kết quả vẫn được lọc từ dữ liệu hệ thống.
          </p>
        </div>
      </div>
    </>
  );
}
