import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  Check,
  ChevronDown,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { Room } from '../../../shared/types/models';
import { EmptyState, Modal, RoomCard } from '../../../shared/components/ui';
import { normalize } from '../../../shared/lib/utils';

interface Props {
  rooms: Room[];
  saved: number[];
  onSave: (id: number) => void;
  onOpen: (room: Room) => void;
  onChat: () => void;
  savedOnly?: boolean;
}

const quickFilters = ['Tất cả', 'Dưới 3 triệu', 'Đầy đủ nội thất', 'Có gác lửng', 'Có ban công'];

export default function Discover({
  rooms,
  saved,
  onSave,
  onOpen,
  onChat,
  savedOnly = false,
}: Props) {
  const [query, setQuery] = useState('');
  const [district, setDistrict] = useState('');
  const [price, setPrice] = useState('');
  const [applied, setApplied] = useState({ query: '', district: '', price: '' });
  const [quick, setQuick] = useState('Tất cả');
  const [sort, setSort] = useState('recommended');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ type: '', area: 0, amenities: [] as string[] });
  const [draft, setDraft] = useState(filters);
  const [visible, setVisible] = useState(6);
  const available = rooms.filter(
    (room) => room.status === 'available' && (!savedOnly || saved.includes(room.id)),
  );
  const results = useMemo(() => {
    const list = available.filter((room) => {
      const matchesQuery = normalize(`${room.title} ${room.address} ${room.district}`).includes(
        normalize(applied.query),
      );
      const priceMatches =
        !applied.price ||
        (applied.price === 'under3'
          ? room.price < 3000000
          : applied.price === '3to5'
            ? room.price >= 3000000 && room.price <= 5000000
            : room.price > 5000000);
      const quickMatches =
        quick === 'Tất cả' ||
        (quick === 'Dưới 3 triệu' && room.price < 3000000) ||
        (quick === 'Đầy đủ nội thất' && room.amenities.includes('Nội thất')) ||
        (quick === 'Có gác lửng' && room.amenities.includes('Gác lửng')) ||
        (quick === 'Có ban công' && room.amenities.includes('Ban công'));
      return (
        matchesQuery &&
        (!applied.district || room.district === applied.district) &&
        priceMatches &&
        quickMatches &&
        (!filters.type || room.type === filters.type) &&
        room.area >= filters.area &&
        filters.amenities.every((item) => room.amenities.includes(item))
      );
    });
    if (sort === 'priceAsc') list.sort((a, b) => a.price - b.price);
    if (sort === 'priceDesc') list.sort((a, b) => b.price - a.price);
    if (sort === 'area') list.sort((a, b) => b.area - a.area);
    if (sort === 'newest') list.sort((a, b) => b.id - a.id);
    return list;
  }, [available, applied, quick, filters, sort]);
  const filterCount = Number(!!filters.type) + Number(!!filters.area) + filters.amenities.length;
  function reset() {
    setQuery('');
    setDistrict('');
    setPrice('');
    setApplied({ query: '', district: '', price: '' });
    setQuick('Tất cả');
    setFilters({ type: '', area: 0, amenities: [] });
    setVisible(6);
  }

  return (
    <>
      <div className="page-intro">
        <div>
          <div className="eyebrow">
            <span className="tiny-line" /> {savedOnly ? 'BỘ SƯU TẬP CỦA BẠN' : 'MỘT KHỞI ĐẦU MỚI'}
          </div>
          <h1>
            {savedOnly ? (
              'Những căn phòng bạn thích'
            ) : (
              <>
                Tìm phòng ưng ý.
                <br className="mobile-break" /> Sống theo cách bạn thích
                <span className="green-text">.</span>
              </>
            )}
          </h1>
          <p>
            {savedOnly
              ? 'Lưu lại một chút yêu thích, chọn một chốn để về.'
              : 'Một không gian phù hợp, một cuộc sống dễ dàng hơn. Bắt đầu cùng Trọ Vui nhé!'}
          </p>
        </div>
        {!savedOnly && (
          <span className="city-pill">
            <MapPin size={14} />
            TP. Hồ Chí Minh
            <ChevronDown size={13} />
          </span>
        )}
      </div>
      {!savedOnly && (
        <section className="discover-hero">
          <div className="hero-content">
            <span className="hero-label">
              <span /> NHÀ LÀ NƠI BẠN THẤY THUỘC VỀ
            </span>
            <h2>
              Một chốn ở nhỏ.
              <br />
              Một khởi đầu <em>thật vui.</em>
            </h2>
            <p>
              Từ căn phòng đầu tiên đến góc sống lý tưởng,
              <br className="desktop-break" /> luôn có một nơi dành riêng cho bạn.
            </p>
            <button
              className="button button-dark"
              onClick={() =>
                document
                  .getElementById('room-results')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            >
              Khám phá phòng ngay
              <ArrowUpRight size={17} />
            </button>
            <div className="hero-proof">
              <div className="mini-avatars">
                <span>H</span>
                <span>M</span>
                <span>A</span>
                <span>+</span>
              </div>
              <div>
                <span className="stars">★★★★★</span>
                <small>Không gian thật. Kết nối thật.</small>
              </div>
            </div>
          </div>
          <div className="hero-visual">
            <img
              className="hero-photo"
              src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1100&q=85"
              alt="Phòng khách sáng sủa với sofa và cây xanh"
              fetchPriority="high"
            />
            <div className="hero-photo-shade" />
            <div className="hero-room-note">
              <span className="note-icon">
                <HomeIcon />
              </span>
              <span>
                <strong>Chốn an yên của bạn</strong>
                <small>Chỉ cách một lần tìm kiếm</small>
              </span>
              <span className="note-sparkle">✳</span>
            </div>
            <span className="hero-photo-label">
              <span /> LIVE A LITTLE, FEEL AT HOME
            </span>
          </div>
          <span className="hero-flower" aria-hidden="true">
            ✳
          </span>
        </section>
      )}
      <section className="search-section" aria-label="Tìm kiếm phòng trọ">
        <form
          className="search-bar"
          onSubmit={(event) => {
            event.preventDefault();
            setApplied({ query: query.trim(), district, price });
            setVisible(6);
          }}
        >
          <label className="search-keyword">
            <Search size={19} />
            <span>
              <small>Bạn muốn ở đâu?</small>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tên đường, khu vực, tên phòng..."
                aria-label="Tìm theo tên đường, khu vực, tên phòng"
              />
            </span>
          </label>
          <label className="search-select">
            <MapPin size={18} />
            <span>
              <small>Khu vực</small>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                aria-label="Chọn khu vực"
              >
                <option value="">Tất cả quận, huyện</option>
                {['Bình Thạnh', 'Thủ Đức', 'Phú Nhuận', 'Gò Vấp'].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </span>
          </label>
          <label className="search-select price-select">
            <Building2 size={18} />
            <span>
              <small>Khoảng giá</small>
              <select
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                aria-label="Chọn khoảng giá"
              >
                <option value="">Tất cả mức giá</option>
                <option value="under3">Dưới 3 triệu</option>
                <option value="3to5">3 – 5 triệu</option>
                <option value="over5">Trên 5 triệu</option>
              </select>
            </span>
          </label>
          <button className="button button-primary search-submit" type="submit">
            <Search size={17} />
            Tìm phòng
          </button>
        </form>
        <div className="quick-filter-row">
          <div className="quick-filters">
            {quickFilters.map((item, index) => (
              <button
                key={item}
                className={`filter-chip ${quick === item ? 'active' : ''}`}
                onClick={() => {
                  setQuick(item);
                  setVisible(6);
                }}
              >
                {index === 0 && <span className="chip-grid">▦</span>}
                {item}
                {quick === item && index > 0 && <Check size={13} />}
              </button>
            ))}
          </div>
          <button
            className={`filter-toggle ${filterCount ? 'has-filters' : ''}`}
            onClick={() => {
              setDraft(filters);
              setShowFilters(true);
            }}
          >
            <SlidersHorizontal size={15} />
            Bộ lọc{filterCount > 0 && <span>{filterCount}</span>}
          </button>
        </div>
      </section>
      <section className="results-section" id="room-results">
        <div className="section-heading">
          <div>
            <h2>
              {savedOnly ? 'Phòng đã lưu' : 'Một nơi dành cho bạn'}
              <span className="count-pill">{results.length}</span>
            </h2>
            <p>
              {savedOnly
                ? 'Các phòng còn trống trong danh sách yêu thích của bạn'
                : 'Được chọn lọc để hành trình tìm nhà của bạn nhẹ nhàng hơn'}
            </p>
          </div>
          <label className="sort-label">
            <ArrowDownUp size={14} />
            <span>Sắp xếp:</span>
            <select
              aria-label="Sắp xếp kết quả"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recommended">Phù hợp nhất</option>
              <option value="priceAsc">Giá tăng dần</option>
              <option value="priceDesc">Giá giảm dần</option>
              <option value="area">Diện tích lớn nhất</option>
              <option value="newest">Mới nhất</option>
            </select>
          </label>
        </div>
        {(applied.query || applied.district || applied.price || filterCount > 0) && (
          <div className="applied-summary">
            <span>
              Đang hiển thị {results.length} kết quả{applied.query && ` cho “${applied.query}”`}
              {applied.district && ` tại ${applied.district}`}
            </span>
            <button onClick={reset}>
              Xóa bộ lọc
              <X size={13} />
            </button>
          </div>
        )}
        {results.length ? (
          <>
            <div className="room-grid">
              {results.slice(0, visible).map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  saved={saved.includes(room.id)}
                  onSave={() => onSave(room.id)}
                  onOpen={() => onOpen(room)}
                />
              ))}
            </div>
            {results.length > visible && (
              <div className="load-more">
                <button
                  className="button button-outline"
                  onClick={() => setVisible((value) => value + 6)}
                >
                  Xem thêm phòng
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            icon={savedOnly ? <Heart size={28} /> : <Search size={28} />}
            title={
              savedOnly && !saved.length
                ? 'Một căn phòng làm bạn mỉm cười?'
                : 'Chưa tìm thấy phòng phù hợp'
            }
            text={
              savedOnly && !saved.length
                ? 'Nhấn biểu tượng trái tim ở mỗi phòng để lưu vào đây.'
                : 'Thử thay đổi khu vực hoặc nới rộng tiêu chí tìm kiếm nhé.'
            }
            action={
              <button className="button button-outline" onClick={reset}>
                Đặt lại bộ lọc
              </button>
            }
          />
        )}
      </section>
      <section className="ai-banner">
        <div className="ai-banner-icon">
          <Sparkles size={24} />
        </div>
        <div>
          <span className="ai-label">MỘT CHÚT THÔNG MINH, THÊM NHIỀU THẢNH THƠI</span>
          <h3>Chưa biết bắt đầu từ đâu? Hỏi Trọ Vui AI.</h3>
          <p>Kể về căn phòng bạn muốn, để trợ lý giúp bạn tìm kiếm.</p>
        </div>
        <button className="button button-white" onClick={onChat}>
          Tìm phòng cùng AI
          <ArrowUpRight size={17} />
        </button>
      </section>
      <div className="trust-row">
        <span>
          <ShieldCheck size={17} />
          Thông tin rõ ràng
        </span>
        <span>
          <BadgeCheck size={17} />
          Kết nối trực tiếp chủ trọ
        </span>
        <span>
          <Heart size={17} />
          Đồng hành cùng bạn
        </span>
        <span className="demo-caption">
          <Star size={13} />
          Gợi ý chỗ ở phù hợp với bạn
        </span>
      </div>
      {showFilters && (
        <Modal title="Tìm một phòng thật vừa ý" onClose={() => setShowFilters(false)}>
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              setFilters(draft);
              setVisible(6);
              setShowFilters(false);
            }}
          >
            <label className="field">
              Loại phòng
              <select
                value={draft.type}
                onChange={(e) => setDraft({ ...draft, type: e.target.value })}
              >
                <option value="">Tất cả loại phòng</option>
                <option>Phòng trọ</option>
                <option>Studio</option>
                <option>Căn hộ mini</option>
              </select>
            </label>
            <label className="field">
              Diện tích tối thiểu
              <select
                value={draft.area}
                onChange={(e) => setDraft({ ...draft, area: Number(e.target.value) })}
              >
                <option value={0}>Không giới hạn</option>
                <option value={20}>20 m²</option>
                <option value={25}>25 m²</option>
                <option value={30}>30 m²</option>
              </select>
            </label>
            <fieldset className="amenities-field">
              <legend>Tiện ích bạn cần</legend>
              {['Nội thất', 'Máy lạnh', 'Ban công', 'Gác lửng', 'Chỗ để xe'].map((item) => (
                <label key={item}>
                  <input
                    type="checkbox"
                    checked={draft.amenities.includes(item)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        amenities: e.target.checked
                          ? [...draft.amenities, item]
                          : draft.amenities.filter((value) => value !== item),
                      })
                    }
                  />
                  {item}
                </label>
              ))}
            </fieldset>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => setDraft({ type: '', area: 0, amenities: [] })}
              >
                Đặt lại
              </button>
              <button className="button button-primary" type="submit">
                Áp dụng bộ lọc
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function HomeIcon() {
  return <Building2 size={21} strokeWidth={1.5} />;
}
