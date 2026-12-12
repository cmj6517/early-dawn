/* =========================================================
   얼리 던 · EARLY DAWN
   서울 아파트 밤사이 생활 대행 — 양면 플랫폼 (입주민 / 파트너)
   체험용 시안: 실제 결제·송금·OAuth 없이 localStorage로 동작합니다.
   ========================================================= */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     Data
     --------------------------------------------------------- */
  /* 서울 25개 자치구 — 도로명 주소 검색 결과의 시군구를 이 목록에 맞춰 자동 선택합니다. */
  const DISTRICTS = [
    '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구',
    '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구', '영등포구', '동작구',
    '관악구', '서초구', '강남구', '송파구', '강동구'
  ];

  const WASH_BASE = { '경차': 33000, '세단': 39000, 'SUV': 45000, '수입·대형차': 49000 };

  const WASH_ADDONS = [
    { key: 'interior', label: '내부 청소', price: 20000 },
    { key: 'sanitize', label: '실내 살균·탈취', price: 25000 },
    { key: 'coating', label: '유리 발수 코팅', price: 29000 },
    { key: 'wheel', label: '휠·타이어 클리닝', price: 12000 }
  ];

  const TRASH_TYPES = ['일반 쓰레기', '음식물', '재활용 · 플라스틱·비닐', '재활용 · 종이', '재활용 · 캔·유리'];

  /* 문 앞 쓰레기 수거 요금: 방문 기본요금 + 무게 요금
     오늘의수거·커버링(방문 2,500원 + kg당 1,400원)보다 약 10% 저렴한 요금입니다. */
  const TRASH_BASE = 2200;      // 방문 기본요금 (원)
  const TRASH_PER_KG = 1260;    // 1kg당 수거 요금 (원)
  const TRASH_KG_MIN = 1;
  const TRASH_KG_MAX = 30;
  const TRASH_KG_DEFAULT = 5;

  function trashKg(value) {
    const n = Math.round(Number(value) || 0);
    return Math.max(TRASH_KG_MIN, Math.min(TRASH_KG_MAX, n || TRASH_KG_DEFAULT));
  }

  const ERRANDS = [
    { key: 'laundry', label: '세탁물 수거·새벽 배송', price: 12000 },
    { key: 'grocery', label: '아침 장보기 (물품비 별도)', price: 9000 },
    { key: 'breakfast', label: '우유·빵 문 앞 배치', price: 6000 },
    { key: 'reading', label: '독서 서비스 (새벽 도서 대여·반납)', price: 8900 },
    { key: 'flowers', label: '꽃 구독 (새벽 생화 배송)', price: 14900 },
    { key: 'juice', label: '녹즙 배달 (아침 건강 녹즙)', price: 5500 },
    { key: 'salad', label: '야채 샐러드 배달 (신선 모닝 샐러드)', price: 9900 },
    { key: 'tire', label: '타이어 공기압 점검', price: 19000 },
    { key: 'wiper', label: '와이퍼 교체 (부품비 별도)', price: 25000 }
  ];

  const PARTNER_FIELDS = [
    { key: 'wash', label: '세차', desc: '야간 지하주차장 출장 세차' },
    { key: 'trash', label: '분리수거', desc: '문 앞 분리배출' },
    { key: 'clean', label: '청소', desc: '현관·발코니·주방 부분 청소' },
    { key: 'delivery', label: '딜리버리', desc: '세탁·장보기·문 앞 배송' },
    { key: 'life', label: '생활대행', desc: '차량 점검 등 맞춤 업무' }
  ];

  const SERVICE_NAME = { wash: '야간 방문 세차', trash: '문 앞 쓰레기 수거', errand: '밤사이 생활 대행' };
  const SERVICE_FIELDS = { wash: ['wash'], trash: ['trash'], errand: ['delivery', 'life'] };
  const NIGHT_WINDOW = '밤사이 처리 (06:00 전 완료)';

  const STATUS_LABEL = { scheduled: '완료 전', progress: '진행중', done: '새벽 완료', canceled: '취소' };
  const CALL_LABEL = { scheduled: '배정 대기', progress: '작업 진행 중', done: '완료', canceled: '취소' };

  const LEVELS = [
    { lv: 1, name: '새벽 입주민', min: 0, bonus: 0, benefit: '밤사이 기본 배정' },
    { lv: 2, name: '단골 이웃', min: 100, bonus: 0.02, benefit: '우선 새벽 배정 · 충전 보너스 +2%' },
    { lv: 3, name: '얼리버드 VIP', min: 250, bonus: 0.03, benefit: '새벽 5시 전 완료 우선 · 충전 보너스 +3% · 전용 수거백 무료' },
    { lv: 4, name: '새벽 앰버서더', min: 500, bonus: 0.05, benefit: '전용 매니저 · 충전 보너스 +5% · 심야 요청 우선' }
  ];

  /* 파트너 등급 — 새벽 작업 완료·좋은 리뷰로 쌓인 XP에 따라 수수료가 내려갑니다. */
  const PARTNER_LEVELS = [
    { lv: 1, name: '새벽 루키', min: 0, fee: 0.15, benefit: '기본 수수료 15%' },
    { lv: 2, name: '신뢰 파트너', min: 120, fee: 0.13, benefit: '수수료 13% · 우선 콜 노출' },
    { lv: 3, name: '마스터 크루', min: 300, fee: 0.11, benefit: '수수료 11% · 우수 파트너 배지' },
    { lv: 4, name: '새벽 레전드', min: 600, fee: 0.09, benefit: '수수료 9% · 최우선 배정·전용 보너스' }
  ];
  const PARTNER_XP_COMPLETE = 40;

  /* 입주민이 보는 활동 파트너 평판 — 실제 파트너 데이터가 쌓이기 전까지 보여 주는 예시입니다. */
  const FEATURED_PARTNERS = [
    {
      name: '김도현', fields: '세차 · 분리수거', district: '송파 · 강남', xp: 640, rating: 4.9, count: 214, temp: 72.6,
      reviews: [
        { rating: 5, text: '새벽 4시에 다 끝나 있었어요. 차가 새 차 같습니다.', at: '12월 9일' },
        { rating: 5, text: '분리수거까지 단지 규정에 맞춰 깔끔하게 해 주셨습니다.', at: '12월 6일' }
      ]
    },
    {
      name: '이수민', fields: '딜리버리 · 생활대행', district: '서초 · 용산', xp: 335, rating: 4.8, count: 156, temp: 66.2,
      reviews: [
        { rating: 5, text: '꽃다발이 문 앞에 예쁘게 놓여 있었어요. 출근길이 좋았습니다.', at: '12월 10일' },
        { rating: 4, text: '샐러드 배달이 조금 일렀지만 신선했습니다.', at: '12월 8일' }
      ]
    },
    {
      name: '박정우', fields: '분리수거', district: '마포 · 서대문', xp: 180, rating: 4.7, count: 98, temp: 61.4,
      reviews: [
        { rating: 5, text: '무게도 정확히 재 주시고 사진으로 확인해 주셨어요.', at: '12월 7일' },
        { rating: 4, text: '음식물 봉투까지 챙겨 주셔서 편했습니다.', at: '12월 4일' }
      ]
    },
    {
      name: '최하늘', fields: '세차 · 청소', district: '영등포 · 구로', xp: 95, rating: 4.6, count: 41, temp: 56.8,
      reviews: [
        { rating: 5, text: '처음 맡겼는데 친절했고 흠집도 미리 알려 주셨어요.', at: '12월 5일' }
      ]
    }
  ];

  function partnerLevelOf(xp) {
    const x = Math.max(0, Number(xp) || 0);
    let cur = PARTNER_LEVELS[0];
    PARTNER_LEVELS.forEach((l) => { if (x >= l.min) cur = l; });
    const next = PARTNER_LEVELS.filter((l) => l.min > cur.min)[0] || null;
    return { lv: cur.lv, name: cur.name, fee: cur.fee, benefit: cur.benefit, xp: x, min: cur.min, next: next };
  }

  function partnerFee(p) { return partnerLevelOf(p && p.xp).fee; }
  function feePct(rate) { return Math.round(rate * 100) + '%'; }

  const KEY = {
    session: 'earlydawn.session.v1',
    profile: 'earlydawn.profile.v1',
    orders: 'earlydawn.orders.v1',
    seeded: 'earlydawn.seeded.v1',
    notice: 'earlydawn.notice.v1',
    wallet: 'earlydawn.wallet.v1',
    loyalty: 'earlydawn.loyalty.v1',
    partner: 'earlydawn.partner.v1',
    partnerSession: 'earlydawn.partnerSession.v1'
  };

  /* ---------------------------------------------------------
     State
     --------------------------------------------------------- */
  const state = {
    step: 1,
    service: 'wash',
    district: '',
    complex: '',
    roadAddress: '',
    jibunAddress: '',
    roadSeoul: true,
    dong: '',
    ho: '',
    parkSpot: '',
    doorSpot: '',
    accessNote: '',
    phone: '',
    date: todayISO(),
    saveProfile: true,
    memo: '',
    filter: 'all',
    callFilter: 'all',
    opts: {
      wash: { vehicle: '세단', plate: '', interior: false, sanitize: false, coating: false, wheel: false },
      trash: { types: ['일반 쓰레기'], weight: TRASH_KG_DEFAULT, sack: false, foodBag: false },
      errand: { items: [], custom: '' }
    }
  };

  let pendingAction = null;
  let pendingChargeAction = null;
  let chargeMethod = '카드·계좌이체';
  let deferredInstall = null;
  let currentReviewOrder = null;
  let reviewStars = 5;
  let reviewTags = [];

  const store = {
    get(key, fallback) {
      try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
      catch (e) { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* noop */ } },
    del(key) { try { localStorage.removeItem(key); } catch (e) { /* noop */ } }
  };

  const session = { get: () => store.get(KEY.session, null), set: (v) => store.set(KEY.session, v), clear: () => store.del(KEY.session) };
  const profile = { get: () => store.get(KEY.profile, null), set: (v) => store.set(KEY.profile, v) };
  const orders = {
    all: () => store.get(KEY.orders, []),
    save(list) { store.set(KEY.orders, list); },
    add(order) { const list = orders.all(); list.unshift(order); orders.save(list); },
    find(id) { return orders.all().filter((o) => o.id === id)[0]; },
    update(id, patch) {
      const list = orders.all();
      const idx = list.findIndex((o) => o.id === id);
      if (idx === -1) return null;
      list[idx] = Object.assign({}, list[idx], patch);
      orders.save(list);
      return list[idx];
    }
  };
  const wallet = {
    get: () => store.get(KEY.wallet, { balance: 0, history: [] }),
    set: (v) => store.set(KEY.wallet, v),
    charge(amount, bonus, method) {
      const w = wallet.get();
      w.balance += amount + bonus;
      w.history.unshift({ type: 'charge', amount: amount, bonus: bonus || 0, method: method || '카드·계좌이체', at: new Date().toISOString() });
      wallet.set(w);
      return w.balance;
    },
    pay(amount, label) {
      const w = wallet.get();
      w.balance = Math.max(0, w.balance - amount);
      w.history.unshift({ type: 'pay', amount: amount, at: new Date().toISOString(), label: label });
      wallet.set(w);
      return w.balance;
    }
  };
  const loyalty = {
    get: () => store.get(KEY.loyalty, { xp: 0, rep: 36.5, reviewed: [] }),
    set: (v) => store.set(KEY.loyalty, v)
  };
  const partnerStore = { get: () => store.get(KEY.partner, null), set: (v) => store.set(KEY.partner, v) };
  const partnerSession = { get: () => store.get(KEY.partnerSession, null), set: (v) => store.set(KEY.partnerSession, v), clear: () => store.del(KEY.partnerSession) };
  const PARTNER_DEMO_PASS = 'dawn1234';

  /* 체험용 비밀번호 보관 — 평문 대신 간단한 해시로 저장합니다. */
  function hashPass(value) {
    const str = String(value || '');
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = (((h * 33) ^ str.charCodeAt(i)) >>> 0);
    return 'h' + h.toString(36);
  }
  function partnerLogout() {
    partnerSession.clear();
    toast('파트너 로그아웃되었습니다.');
    showPartnerSub('login');
  }

  /* ---------------------------------------------------------
     Helpers
     --------------------------------------------------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function pad(n) { return String(n).padStart(2, '0'); }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function isoFromOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function formatDateKR(iso) {
    if (!iso) return '';
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2]);
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return p[1] + '월 ' + p[2] + '일(' + days[d.getDay()] + ')';
  }
  function formatDateTimeKR(isoDt) {
    if (!isoDt) return '';
    const d = new Date(isoDt);
    if (isNaN(d)) return isoDt;
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  const initialOf = (name) => (name || '?').trim().charAt(0) || '?';

  function placeText(p) {
    if (!p) return '';
    const head = [p.district, p.complex].filter(Boolean).join(' · ');
    const tail = [p.dong, p.ho].filter(Boolean).join(' ');
    return [head, tail].filter(Boolean).join(' ') || '위치 미입력';
  }

  /* 주문의 처리 일정 문구 — 완료 희망 시간 없이 "밤사이 처리" 안내로 통일 */
  function whenText(order) {
    const day = order && order.date ? formatDateKR(order.date) + ' 밤 · ' : '';
    return day + NIGHT_WINDOW;
  }

  function toast(message, type) {
    const wrap = $('#toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' is-error' : '');
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  /* ---------------------------------------------------------
     Loyalty / levels
     --------------------------------------------------------- */
  function levelOf(xp) {
    let cur = LEVELS[0];
    LEVELS.forEach((l) => { if (xp >= l.min) cur = l; });
    return cur;
  }
  function nextLevelOf(xp) {
    return LEVELS.filter((l) => l.min > xp)[0] || null;
  }
  function addXp(xpGain, repGain, reason) {
    const l = loyalty.get();
    const before = levelOf(l.xp);
    l.xp += xpGain;
    if (repGain) l.rep = Math.min(100, Math.round((l.rep + repGain) * 10) / 10);
    loyalty.set(l);
    const after = levelOf(l.xp);
    renderLevel();
    if (after.lv > before.lv) {
      toast('Lv.' + after.lv + ' ' + after.name + ' 등급이 되었습니다! ' + after.benefit);
    } else if (reason) {
      toast(reason + ' · +' + xpGain + ' XP');
    }
    return after;
  }
  function renderLevel() {
    const l = loyalty.get();
    const cur = levelOf(l.xp);
    const next = nextLevelOf(l.xp);
    const badge = $('#levelBadge');
    if (!badge) return;
    badge.textContent = 'Lv.' + cur.lv;
    $('#levelName').textContent = cur.name;
    $('#levelNext').textContent = next ? ('다음 등급까지 ' + (next.min - l.xp) + ' XP') : '최고 등급입니다';
    const span = next ? (next.min - cur.min) : 1;
    const done = next ? (l.xp - cur.min) : 1;
    $('#xpFill').style.width = Math.max(4, Math.min(100, Math.round((done / span) * 100))) + '%';
    $('#xpText').textContent = l.xp + ' XP';
    $('#repText').textContent = l.rep.toFixed(1) + '°';
    $('#levelBenefit').textContent = cur.benefit;
  }

  /* ---------------------------------------------------------
     Pricing
     --------------------------------------------------------- */
  function buildLines(service) {
    const svc = service || state.service;
    const lines = [];
    if (svc === 'wash') {
      const o = state.opts.wash;
      lines.push({ label: o.vehicle + ' 외부 세차', amount: WASH_BASE[o.vehicle] || 39000 });
      WASH_ADDONS.forEach((a) => { if (o[a.key]) lines.push({ label: a.label, amount: a.price }); });
    } else if (svc === 'trash') {
      const o = state.opts.trash;
      const kg = trashKg(o.weight);
      lines.push({ label: '방문 기본요금', amount: TRASH_BASE });
      lines.push({ label: '수거 무게 (' + kg + 'kg × ' + won(TRASH_PER_KG) + ')', amount: kg * TRASH_PER_KG });
      if (o.sack) lines.push({ label: '전용 수거백 제공', amount: 3000 });
      if (o.foodBag) lines.push({ label: '음식물 전용 봉투', amount: 1000 });
    } else {
      const o = state.opts.errand;
      ERRANDS.forEach((e) => { if (o.items.indexOf(e.key) > -1) lines.push({ label: e.label, amount: e.price }); });
      if (o.custom.trim()) lines.push({ label: '직접 요청 (협의)', amount: 15000 });
    }
    return { lines: lines, total: lines.reduce((s, l) => s + l.amount, 0) };
  }

  function optionSummary(service) {
    const svc = service || state.service;
    if (svc === 'wash') {
      const o = state.opts.wash;
      const extra = WASH_ADDONS.filter((a) => o[a.key]).map((a) => a.label);
      return [o.vehicle + (o.plate ? ' · ' + o.plate : '')].concat(extra).join(' / ');
    }
    if (svc === 'trash') {
      const o = state.opts.trash;
      return o.types.join(', ') + ' / 예상 무게 ' + trashKg(o.weight) + 'kg' +
        (o.sack ? ' / 전용 수거백' : '') + (o.foodBag ? ' / 음식물 봉투' : '');
    }
    const o = state.opts.errand;
    const items = ERRANDS.filter((e) => o.items.indexOf(e.key) > -1).map((e) => e.label);
    if (o.custom.trim()) items.push('직접 요청: ' + o.custom.trim());
    return items.join(' / ');
  }

  /* ---------------------------------------------------------
     Auth UI
     --------------------------------------------------------- */
  function renderAuth() {
    const user = session.get();
    const loginBtn = $('#headerLoginBtn');
    const dashBtn = $('#headerDashBtn');
    const chip = $('#headerUserChip');
    if (user) {
      loginBtn.hidden = true;
      dashBtn.hidden = false;
      chip.hidden = false;
      $('#headerUserName').textContent = user.name || '사용자';
      $('#headerAvatar').textContent = initialOf(user.name);
    } else {
      loginBtn.hidden = false;
      dashBtn.hidden = true;
      chip.hidden = true;
    }
  }

  /* ---------------------------------------------------------
     Clock
     --------------------------------------------------------- */
  function tickClock() {
    const now = new Date();
    const hh = now.getHours();
    const clockEl = $('#heroClock');
    if (clockEl) clockEl.textContent = '서울 ' + pad(hh) + ':' + pad(now.getMinutes());
    const dot = $('#liveDot');
    const label = $('#liveStatus');
    if (!dot || !label) return;
    if (hh >= 22 || hh < 6) {
      dot.classList.remove('is-off');
      label.textContent = '지금 접수 중';
    } else {
      dot.classList.add('is-off');
      label.textContent = '오늘 밤 22:00 접수 시작';
    }
  }

  /* ---------------------------------------------------------
     Wallet UI
     --------------------------------------------------------- */
  function renderWallet() {
    const w = wallet.get();
    const bal = $('#walletBalance');
    if (bal) bal.textContent = Number(w.balance).toLocaleString('ko-KR');
    const sum = $('#summaryWallet');
    if (sum) {
      sum.textContent = won(w.balance);
      const wrap = sum.closest('.summary-wallet');
      if (wrap) wrap.classList.toggle('is-short', buildLines().total > w.balance);
    }
    const hist = $('#walletHistory');
    if (hist && !hist.hidden) renderWalletHistory();
  }

  function renderWalletHistory() {
    const hist = $('#walletHistory');
    const w = wallet.get();
    if (!hist) return;
    if (!w.history.length) {
      hist.innerHTML = '<p class="wh-empty">아직 충전·차감 내역이 없습니다.</p>';
      return;
    }
    hist.innerHTML = w.history.slice(0, 30).map((h) => {
      const isCharge = h.type === 'charge';
      const amount = isCharge ? (h.amount + (h.bonus || 0)) : -h.amount;
      const label = isCharge ? ('충전' + (h.method ? ' · ' + h.method : '')) : (h.label || '이용 차감');
      const sub = formatDateTimeKR(h.at) + (isCharge && h.bonus ? ' · 보너스 ' + won(h.bonus) : '');
      return '<div class="wh-item"><span class="wh-label">' + esc(label) + '<small>' + esc(sub) + '</small></span>' +
        '<span class="amt' + (isCharge ? '' : ' minus') + '">' + (isCharge ? '+' : '-') + won(Math.abs(amount)) + '</span></div>';
    }).join('');
  }

  function setChargeMethod(method) {
    chargeMethod = method || '카드·계좌이체';
    $$('#chargeMethods [data-method]').forEach((b) => {
      const on = b.dataset.method === chargeMethod;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', String(on));
    });
    const note = $('#chargeMethodNote');
    if (note) {
      note.textContent = chargeMethod === '온누리상품권'
        ? '모바일·카드형 온누리상품권으로 충전합니다. 지류형 상품권은 가맹점 문의가 필요합니다.'
        : '등록한 카드 또는 계좌이체로 충전합니다. 온누리상품권(모바일·카드형)으로도 충전할 수 있습니다.';
    }
  }

  function openCharge(needed, afterAction) {
    pendingChargeAction = afterAction || null;
    const modal = $('#chargeModal');
    modal.hidden = false;
    document.body.classList.add('modal-open');
    const need = $('#chargeNeed');
    if (needed && needed > 0) {
      need.hidden = false;
      need.textContent = '충전이 ' + won(needed) + ' 부족합니다. 충전 후 신청이 이어집니다.';
    } else {
      need.hidden = true;
    }
    const suggest = Math.max(30000, Math.ceil((needed || 0) / 10000) * 10000);
    $('#chargeAmount').value = suggest;
    $$('#chargePresets button').forEach((b) => b.classList.remove('is-active'));
    setChargeMethod(chargeMethod);
    updateChargeBonus();
    setTimeout(() => $('#chargeAmount').focus(), 60);
  }

  function closeCharge() {
    $('#chargeModal').hidden = true;
    document.body.classList.remove('modal-open');
    pendingChargeAction = null;
  }

  function updateChargeBonus() {
    const amount = Number($('#chargeAmount').value) || 0;
    const cur = levelOf(loyalty.get().xp);
    const bonus = Math.round(amount * cur.bonus);
    $('#chargeBonus').textContent = cur.bonus
      ? ('Lv.' + cur.lv + ' ' + cur.name + ' 충전 보너스 +' + Math.round(cur.bonus * 100) + '% · ' + won(bonus) + ' 추가 적립')
      : 'Lv.2부터 충전 보너스가 붙습니다.';
  }

  function submitCharge() {
    const amount = Number($('#chargeAmount').value);
    if (!amount || amount < 1000) { toast('1,000원 이상 충전해 주세요.', 'error'); return; }
    const action = pendingChargeAction;
    const cur = levelOf(loyalty.get().xp);
    const bonus = Math.round(amount * cur.bonus);
    const balance = wallet.charge(amount, bonus, chargeMethod);
    closeCharge();
    toast(won(amount) + (bonus ? ' + 보너스 ' + won(bonus) : '') + ' 충전 완료 · ' + chargeMethod + ' · 잔액 ' + won(balance));
    renderWallet();
    if (action === 'finalize') finalizeOrder();
  }

  /* ---------------------------------------------------------
     Wizard
     --------------------------------------------------------- */
  function setStep(n) {
    state.step = Math.max(1, Math.min(3, n));
    $$('.wizard-panel').forEach((p) => p.classList.toggle('is-active', Number(p.dataset.step) === state.step));
    $$('.wizard-step').forEach((ind) => {
      const num = Number(ind.dataset.stepIndicator);
      ind.classList.toggle('is-active', num === state.step);
      ind.classList.toggle('is-done', num < state.step);
    });
    $('#wizardBack').hidden = state.step === 1;
    $('#wizardNext').textContent = state.step === 3 ? '신청 완료하기' : '다음';
    $('#wizardProgress').textContent = state.step + ' / 3 단계';
    if (state.step === 3) renderOptions();
    if (state.step === 2) fillFromProfile(true);
  }

  function clearErrors() { $$('.field-error').forEach((el) => { el.textContent = ''; }); }

  function validateStep(n) {
    clearErrors();
    if (n === 2) {
      if (!state.district) { $('.field-error[data-error-for="district"]').textContent = '자치구를 선택해 주세요.'; toast('자치구를 선택해 주세요.', 'error'); return false; }
      if (!state.complex.trim()) { $('.field-error[data-error-for="complex"]').textContent = '아파트 단지를 입력해 주세요.'; toast('아파트 단지를 입력해 주세요.', 'error'); return false; }
      const digits = state.phone.replace(/[^0-9]/g, '');
      if (digits.length < 9 || digits.length > 11) { $('.field-error[data-error-for="phone"]').textContent = '연락처를 정확히 입력해 주세요.'; toast('연락처를 확인해 주세요. (예: 010-0000-0000)', 'error'); return false; }
    }
    if (n === 3) {
      if (state.service === 'trash' && state.opts.trash.types.length === 0) { toast('수거할 쓰레기 종류를 하나 이상 선택해 주세요.', 'error'); return false; }
      if (state.service === 'errand') {
        const o = state.opts.errand;
        if (o.items.length === 0 && !o.custom.trim()) { toast('맡길 일을 하나 이상 선택하거나 직접 적어 주세요.', 'error'); return false; }
      }
      if (!$('#agreeTerms').checked) {
        $('.field-error[data-error-for="agree"]').textContent = '신청 내용 확인에 체크해 주세요.';
        toast('신청 내용 확인에 체크해 주세요.', 'error');
        return false;
      }
    }
    return true;
  }

  function updateSummary() {
    $('#summaryService').textContent = SERVICE_NAME[state.service];
    const hasPlace = !!(state.district && state.complex);
    $('#summaryPlace').textContent = hasPlace
      ? placeText({ district: state.district, complex: state.complex, dong: state.dong, ho: state.ho })
      : '위치를 입력해 주세요';
    const roadSummary = $('#summaryRoad');
    if (roadSummary) {
      roadSummary.hidden = !state.roadAddress;
      roadSummary.textContent = state.roadAddress ? '도로명 · ' + state.roadAddress : '';
    }
    $('#summaryWhen').textContent = whenText({ date: state.date });

    const built = buildLines();
    $('#summaryLines').innerHTML = built.lines.length
      ? built.lines.map((l) => '<p class="summary-line"><span>' + esc(l.label) + '</span><em>' + won(l.amount) + '</em></p>').join('')
      : '<p class="summary-line"><span>옵션을 선택하면 금액이 계산됩니다</span><em>0원</em></p>';
    $('#summaryTotal').textContent = won(built.total);
    renderWallet();
  }

  function fillFromProfile(notify) {
    const p = profile.get();
    if (!p) return;
    if (!state.district && p.district) state.district = p.district;
    if (!state.complex && p.complex) state.complex = p.complex;
    if (!state.roadAddress && p.roadAddress) state.roadAddress = p.roadAddress;
    if (!state.dong && p.dong) state.dong = p.dong;
    if (!state.ho && p.ho) state.ho = p.ho;
    if (!state.parkSpot && p.parkSpot) state.parkSpot = p.parkSpot;
    if (!state.accessNote && p.accessNote) state.accessNote = p.accessNote;
    const user = session.get();
    if (!state.phone && user && user.phone) state.phone = user.phone;
    syncLocationFields();
    updateSummary();
    if (notify && (p.district || p.complex)) $('#profileHint').hidden = false;
  }

  function syncLocationFields() {
    $('#district').value = state.district || '';
    $('#complex').value = state.complex || '';
    $('#dong').value = state.dong || '';
    $('#ho').value = state.ho || '';
    $('#parkSpot').value = state.parkSpot || '';
    $('#doorSpot').value = state.doorSpot || '';
    $('#accessNote').value = state.accessNote || '';
    $('#phone').value = state.phone || '';
    $('#memo').value = state.memo || '';
    renderAddressPicked();
    const isWash = state.service === 'wash';
    $('#parkField').hidden = !isWash;
    $('#doorField').hidden = isWash;
  }

  function renderOptions() {
    const panel = $('#optionsPanel');
    const svc = state.service;
    let html = '';

    if (svc === 'wash') {
      const o = state.opts.wash;
      html += '<div class="opt-group"><label class="opt-label" for="vehicleSel">차량 유형 · 번호</label>' +
        '<div class="field-row" style="margin-bottom:.55rem">' +
        '<select id="vehicleSel" data-opt="wash.vehicle" aria-label="차량 유형">' +
        Object.keys(WASH_BASE).map((v) => '<option value="' + v + '"' + (o.vehicle === v ? ' selected' : '') + '>' + v + ' · ' + won(WASH_BASE[v]) + '</option>').join('') +
        '</select>' +
        '<input type="text" data-opt="wash.plate" value="' + esc(o.plate) + '" placeholder="차량 번호 (예: 12가3456)" aria-label="차량 번호" />' +
        '</div><label class="opt-label">추가 옵션</label><div class="opt-list">' +
        WASH_ADDONS.map((a) => optRow('wash.' + a.key, a.label, '+' + won(a.price), o[a.key])).join('') +
        '</div></div>';
    } else if (svc === 'trash') {
      const o = state.opts.trash;
      html += '<div class="opt-group"><span class="opt-label">수거할 쓰레기 종류</span><div class="opt-list">' +
        TRASH_TYPES.map((t) => optRow('trash.type:' + t, t, '무료', o.types.indexOf(t) > -1)).join('') +
        '</div></div>';
      html += '<div class="opt-group"><span class="opt-label">수거 도구</span><div class="opt-list">' +
        optRow('trash.sack', '전용 수거백 제공', '+' + won(3000), o.sack) +
        optRow('trash.foodBag', '음식물 전용 봉투', '+' + won(1000), o.foodBag) +
        '</div></div>';
      html += '<div class="opt-group"><span class="opt-label">예상 무게 (kg)</span>' +
        '<div class="qty-row"><button type="button" class="qty-btn" data-weight="-1" aria-label="예상 무게 줄이기">−</button>' +
        '<span class="qty-value" id="weightQty">' + trashKg(o.weight) + 'kg</span>' +
        '<button type="button" class="qty-btn" data-weight="1" aria-label="예상 무게 늘리기">+</button>' +
        '<span class="weight-fee" id="weightFee">' + won(TRASH_BASE + trashKg(o.weight) * TRASH_PER_KG) + '</span></div>' +
        '<p class="weight-hint">방문 기본요금 2,200원 + 1kg당 1,260원 · ' + TRASH_KG_MIN + '~' + TRASH_KG_MAX + 'kg까지 조절할 수 있습니다. (3kg 5,980원 · 5kg 8,500원 · 10kg 14,800원)</p></div>';
    } else {
      const o = state.opts.errand;
      html += '<div class="opt-group"><span class="opt-label">맡길 일</span><div class="opt-list">' +
        ERRANDS.map((e) => optRow('errand.' + e.key, e.label, '+' + won(e.price), o.items.indexOf(e.key) > -1)).join('') +
        '</div></div>';
      html += '<div class="opt-group"><label class="opt-label" for="customErrand">직접 요청</label>' +
        '<textarea id="customErrand" data-opt="errand.custom" rows="2" placeholder="예: 새벽 5시에 반려견 산책, 현관 앞 택배 정리 (기본 15,000원부터 협의)">' + esc(o.custom) + '</textarea></div>';
    }
    panel.innerHTML = html;
    $('#optionsTitle').textContent = svc === 'wash' ? '세차 옵션을 골라 주세요' : svc === 'trash' ? '수거 항목을 알려 주세요' : '맡길 일을 골라 주세요';
  }

  function optRow(key, label, price, checked) {
    return '<label class="opt' + (checked ? ' is-on' : '') + '">' +
      '<input type="checkbox" data-opt="' + esc(key) + '"' + (checked ? ' checked' : '') + ' />' +
      '<span>' + esc(label) + '</span><span class="opt-price">' + price + '</span></label>';
  }

  function handleOptionChange(target) {
    const key = target.getAttribute('data-opt');
    if (!key) return;
    if (key.indexOf('trash.type:') === 0) {
      const type = key.slice('trash.type:'.length);
      const types = state.opts.trash.types;
      const idx = types.indexOf(type);
      if (target.checked && idx === -1) types.push(type);
      if (!target.checked && idx > -1) types.splice(idx, 1);
      if (target.closest('.opt')) target.closest('.opt').classList.toggle('is-on', target.checked);
    } else if (key === 'wash.vehicle') {
      state.opts.wash.vehicle = target.value;
    } else if (key === 'wash.plate') {
      state.opts.wash.plate = target.value;
    } else if (key === 'errand.custom') {
      state.opts.errand.custom = target.value;
    } else if (key === 'trash.sack' || key === 'trash.foodBag' || key.indexOf('wash.') === 0 || key.indexOf('errand.') === 0) {
      const parts = key.split('.');
      const group = state.opts[parts[0]];
      if (parts[0] === 'errand') {
        const idx = group.items.indexOf(parts[1]);
        if (target.checked && idx === -1) group.items.push(parts[1]);
        if (!target.checked && idx > -1) group.items.splice(idx, 1);
      } else {
        group[parts[1]] = target.checked;
      }
      if (target.closest('.opt')) target.closest('.opt').classList.toggle('is-on', target.checked);
    }
    updateSummary();
  }

  function nextStep() {
    if (!validateStep(state.step)) return;
    if (state.step < 3) { setStep(state.step + 1); scrollToWizardTop(); return; }
    submitOrder();
  }

  function scrollToWizardTop() {
    const shell = $('#bookingShell');
    if (!shell) return;
    const rect = shell.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight * 0.5) {
      window.scrollTo({ top: window.pageYOffset + rect.top - 90, behavior: 'smooth' });
    }
  }

  function submitOrder() {
    if (!session.get()) { openLogin('finalize'); toast('신청을 마무리하려면 로그인이 필요합니다.'); return; }
    const total = buildLines().total;
    if (wallet.get().balance < total) {
      openCharge(total - wallet.get().balance, 'finalize');
      toast('얼리 던 페이 잔액이 부족합니다. 충전 후 신청이 이어집니다.');
      return;
    }
    finalizeOrder();
  }

  function finalizeOrder() {
    const built = buildLines();
    if (wallet.get().balance < built.total) {
      openCharge(built.total - wallet.get().balance, 'finalize');
      return;
    }
    const user = session.get();
    const now = new Date();
    const no = 'ED-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + String(Math.floor(1000 + Math.random() * 9000));
    const hasSpot = state.service === 'wash' ? !!state.parkSpot.trim() : !!state.doorSpot.trim();
    const order = {
      id: 'ord_' + Date.now(),
      no: no,
      service: state.service,
      status: 'scheduled',
      createdAt: now.toISOString(),
      date: state.date,
      place: {
        district: state.district, complex: state.complex, dong: state.dong, ho: state.ho,
        roadAddress: state.roadAddress, jibunAddress: state.jibunAddress,
        parkSpot: state.parkSpot, doorSpot: state.doorSpot, accessNote: state.accessNote, phone: state.phone
      },
      options: JSON.parse(JSON.stringify(state.opts[state.service])),
      optionSummary: optionSummary(),
      lines: built.lines,
      total: built.total,
      memo: state.memo,
      paid: true,
      paidWith: '얼리 던 페이',
      review: null,
      partnerId: null,
      partnerName: null,
      sample: false
    };
    wallet.pay(built.total, SERVICE_NAME[order.service]);
    orders.add(order);

    if (state.saveProfile) {
      profile.set({
        district: state.district, complex: state.complex, dong: state.dong, ho: state.ho,
        roadAddress: state.roadAddress,
        parkSpot: state.parkSpot, accessNote: state.accessNote
      });
    }

    let xpGain = 30;
    if (hasSpot) { xpGain += 10; }
    addXp(xpGain, hasSpot ? 2 : 0, '신청 완료');

    $('#bookingShell').hidden = true;
    const success = $('#bookingSuccess');
    success.hidden = false;
    $('#successNo').textContent = order.no;
    $('#successDesc').innerHTML =
      '<strong>' + esc(whenText(order)) + '</strong><br/>' +
      esc(placeText(order.place)) + '<br/>' +
      (order.place.roadAddress ? esc(order.place.roadAddress) + '<br/>' : '') +
      SERVICE_NAME[order.service] + ' · ' + won(order.total) + ' 결제 (얼리 던 페이)<br/>' +
      '남은 잔액 ' + won(wallet.get().balance) + (hasSpot ? ' · 위치 안내 감사합니다 (+10 XP)' : '');
    success.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('신청이 접수되었습니다. 파트너 콜 목록에 즉시 표시됩니다.');
    updateSummary();
    renderWallet();
  }

  function resetBooking() {
    state.step = 1;
    state.memo = '';
    $('#bookingSuccess').hidden = true;
    $('#bookingShell').hidden = false;
    $('#agreeTerms').checked = false;
    clearErrors();
    setStep(1);
    renderOptions();
    updateSummary();
  }

  /* ---------------------------------------------------------
     Location fields
     --------------------------------------------------------- */
  function buildDistrictSelect(select, value) {
    if (!select) return;
    select.innerHTML = '<option value="">자치구 선택</option>' +
      DISTRICTS.map((d) => '<option value="' + d + '"' + (d === value ? ' selected' : '') + '>' + d + '</option>').join('');
  }

  /* ---------------------------------------------------------
     도로명 주소 검색 (카카오·다음 우편번호 서비스 · API 키 불필요)
     --------------------------------------------------------- */
  const POSTCODE_SRC = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
  let postcodeLoad = null;
  let addrContext = 'booking';

  function postcodeReady() {
    return !!(window.daum && window.daum.Postcode);
  }

  function loadPostcode() {
    if (postcodeReady()) return Promise.resolve(true);
    if (postcodeLoad) return postcodeLoad;
    postcodeLoad = new Promise((resolve) => {
      let settled = false;
      const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
      const script = document.createElement('script');
      script.src = POSTCODE_SRC;
      script.async = true;
      script.addEventListener('load', () => done(postcodeReady()));
      script.addEventListener('error', () => done(postcodeReady()));
      document.head.appendChild(script);
      let tries = 0;
      const timer = setInterval(() => {
        tries += 1;
        if (postcodeReady()) { clearInterval(timer); done(true); }
        else if (tries > 40) { clearInterval(timer); done(postcodeReady()); }
      }, 150);
    });
    return postcodeLoad;
  }

  function openAddressSearch(context) {
    addrContext = context === 'profile' ? 'profile' : 'booking';
    const modal = $('#addrModal');
    const embed = $('#addrEmbed');
    const fallback = $('#addrFallback');
    if (!modal || !embed) return;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    if (fallback) { fallback.hidden = true; fallback.textContent = ''; }
    embed.innerHTML = '<p class="addr-loading">주소 검색을 불러오는 중…</p>';

    loadPostcode().then((ok) => {
      if (modal.hidden) return;
      if (!ok || !postcodeReady()) {
        embed.innerHTML = '';
        if (fallback) {
          fallback.hidden = false;
          fallback.textContent = '주소 검색 서비스를 불러오지 못했습니다. 네트워크 상태를 확인하고 다시 시도하거나, 자치구와 아파트 단지를 직접 입력해 주세요.';
        }
        toast('주소 검색을 불러오지 못했습니다. 직접 입력으로 진행해 주세요.', 'error');
        return;
      }
      embed.innerHTML = '';
      try {
        new window.daum.Postcode({
          oncomplete: (data) => applyPostcodeResult(data),
          onclose: () => closeAddressSearch(),
          width: '100%',
          height: '100%',
          animation: true
        }).embed(embed);
      } catch (err) {
        embed.innerHTML = '';
        if (fallback) {
          fallback.hidden = false;
          fallback.textContent = '주소 검색 창을 열지 못했습니다. 자치구와 아파트 단지를 직접 입력해 주세요.';
        }
        toast('주소 검색을 열지 못했습니다. 직접 입력으로 진행해 주세요.', 'error');
      }
    });
  }

  function closeAddressSearch() {
    const modal = $('#addrModal');
    if (!modal) return;
    modal.hidden = true;
    const embed = $('#addrEmbed');
    if (embed) embed.innerHTML = '';
    const otherOpen = ['#orderModal', '#loginModal', '#chargeModal', '#reviewModal'].some((sel) => {
      const el = $(sel);
      return el && !el.hidden;
    });
    if (!otherOpen) document.body.classList.remove('modal-open');
  }

  function matchDistrict(sigungu, sido, road) {
    const hay = [sigungu, sido, road].filter(Boolean).join(' ');
    return DISTRICTS.filter((d) => hay.indexOf(d) > -1)[0] || '';
  }

  function pickBuildingName(data) {
    return String(data.buildingName || '').split(',')[0].trim();
  }

  function applyPostcodeResult(data) {
    if (!data) return;
    const road = String(data.roadAddress || '').trim();
    const jibun = String(data.jibunAddress || data.autoJibunAddress || '').trim();
    const address = String(data.address || '').trim();
    const building = pickBuildingName(data);
    const gu = matchDistrict(data.sigungu, data.sido, road || address);
    const isSeoul = /^서울/.test(String(data.sido || '').trim()) || /^서울/.test(road) || /^서울/.test(address);
    closeAddressSearch();

    if (addrContext === 'profile') {
      const roadInput = $('#editRoad');
      if (roadInput) roadInput.value = road || jibun || address;
      if (gu && $('#editDistrict')) $('#editDistrict').value = gu;
      else if (!isSeoul && $('#editDistrict')) $('#editDistrict').value = '';
      if (building && $('#editComplex')) $('#editComplex').value = building;
      toast(isSeoul
        ? ((gu ? gu + ' · ' : '') + '도로명 주소를 불러왔습니다.')
        : '서울특별시 주소가 아닙니다. 현재는 서울 아파트만 지원합니다.', isSeoul ? undefined : 'error');
      return;
    }

    state.roadAddress = road || jibun || address;
    state.jibunAddress = jibun && jibun !== state.roadAddress ? jibun : '';
    state.roadSeoul = isSeoul;
    if (gu) { state.district = gu; $('#district').value = gu; }
    else if (!isSeoul) { state.district = ''; $('#district').value = ''; }
    if (building) { state.complex = building; $('#complex').value = building; }
    clearErrors();
    renderAddressPicked();
    updateSummary();

    if (!isSeoul) {
      toast('현재 서울특별시 아파트만 지원합니다. 서울 주소를 선택해 주세요.', 'error');
    } else if (!building) {
      toast('도로명 주소를 채웠습니다. 아파트·건물명을 확인해 주세요.');
      if ($('#complex')) $('#complex').focus();
    } else {
      toast((gu ? gu + ' · ' : '') + building + ' 주소를 채웠습니다.');
    }
  }

  function renderAddressPicked() {
    const box = $('#addrPicked');
    if (!box) return;
    const has = !!state.roadAddress;
    box.hidden = !has;
    const empty = $('#addrEmpty');
    if (empty) empty.hidden = has;
    const warn = $('#addrWarn');
    if (warn) warn.hidden = !(has && !state.roadSeoul);
    if (!has) return;

    const roadEl = $('#addrRoad');
    if (roadEl) roadEl.textContent = state.roadAddress;
    const jibunEl = $('#addrJibun');
    if (jibunEl) {
      jibunEl.hidden = !state.jibunAddress;
      jibunEl.textContent = state.jibunAddress ? '지번 · ' + state.jibunAddress : '';
    }
    const tags = [];
    if (state.district) tags.push('<span class="addr-tag is-gu">' + esc(state.district) + '</span>');
    if (state.complex) tags.push('<span class="addr-tag">' + esc(state.complex) + '</span>');
    tags.push(state.roadSeoul
      ? '<span class="addr-tag is-seoul">서울</span>'
      : '<span class="addr-tag is-warn">서울 외</span>');
    if (!state.complex) tags.push('<span class="addr-tag is-empty">단지명 직접 입력</span>');
    if ($('#addrTags')) $('#addrTags').innerHTML = tags.join('');
  }

  function clearAddressSelection() {
    state.roadAddress = '';
    state.jibunAddress = '';
    state.roadSeoul = true;
    renderAddressPicked();
    updateSummary();
    toast('선택한 도로명 주소를 지웠습니다. 자치구·단지는 그대로 둡니다.');
  }

  /* ---------------------------------------------------------
     Login modal (demo OAuth)
     --------------------------------------------------------- */
  const DEMO_ACCOUNTS = {
    google: [
      { name: '최명재', mail: 'cmj6517@gmail.com' },
      { name: '김도현', mail: 'dohyun.kim@gmail.com' }
    ],
    kakao: [
      { name: '최명재', mail: 'mj.choi@kakao.com' },
      { name: '이지우', mail: 'jiwoo.lee@kakao.com' }
    ]
  };
  let loginProvider = 'google';
  let selectedAccount = null;

  function openLogin(pending) {
    pendingAction = pending || null;
    $('#loginModal').hidden = false;
    document.body.classList.add('modal-open');
    setLoginStep('choose');
  }
  function closeLogin() {
    $('#loginModal').hidden = true;
    document.body.classList.remove('modal-open');
    pendingAction = null;
  }
  function setLoginStep(step) {
    $$('#loginModal .login-step').forEach((el) => { el.hidden = el.dataset.loginStep !== step; });
    if (step === 'direct') setTimeout(() => { const i = $('#signupName'); if (i) i.focus(); }, 60);
  }
  function openConsent(provider) {
    loginProvider = provider;
    selectedAccount = DEMO_ACCOUNTS[provider][0];
    $('#consentBrand').textContent = provider === 'google' ? 'Google' : 'Kakao';
    $('#consentTitle').textContent = (provider === 'google' ? 'Google' : '카카오') + ' 계정으로 얼리 던에 로그인';
    $('#accountList').innerHTML = DEMO_ACCOUNTS[provider].map((acc, i) =>
      '<button type="button" class="account' + (i === 0 ? ' is-active' : '') + '" data-account="' + i + '">' +
      '<span class="avatar">' + esc(initialOf(acc.name)) + '</span>' +
      '<span class="account-info"><span class="account-name">' + esc(acc.name) + '</span>' +
      '<span class="account-mail">' + esc(acc.mail) + '</span></span></button>'
    ).join('');
    $('#consentAgree').checked = true;
    setLoginStep('consent');
  }

  function doLogin(user) {
    session.set({ name: user.name, mail: user.mail, provider: user.provider || 'email', signedInAt: new Date().toISOString() });
    renderAuth();
    const action = pendingAction;
    pendingAction = null;
    closeLogin();
    toast(user.name + ' 님, 얼리 던에 오신 것을 환영합니다.');
    if (action === 'booking') openBooking();
    else if (action === 'finalize') finalizeOrder();
    else if (action === 'dashboard') showDashboard();
    else if (action === 'partner') {
      const p = partnerStore.get();
      setMode('partner');
      showPartnerSub(p ? 'dash' : 'apply');
    } else if (action === 'charge') openCharge(0, null);
  }

  function logout() {
    session.clear();
    renderAuth();
    showHome();
    toast('로그아웃되었습니다.');
  }

  /* ---------------------------------------------------------
     Views & modes
     --------------------------------------------------------- */
  function setModeButtons(mode) {
    $$('.mode-btn').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.mobile-mode').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
  }

  function setMode(mode) {
    document.body.classList.toggle('mode-partner', mode === 'partner');
    document.body.classList.remove('mode-dashboard');
    $('#view-dashboard').hidden = true;
    $('#view-partner').hidden = mode !== 'partner';
    setModeButtons(mode);
    if (mode === 'partner') {
      showPartnerSub(partnerStore.get() ? 'dash' : 'landing');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showHome() {
    document.body.classList.remove('mode-partner', 'mode-dashboard');
    $('#view-dashboard').hidden = true;
    $('#view-partner').hidden = true;
    setModeButtons('customer');
    resetBookingIfDone();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function resetBookingIfDone() {
    const success = $('#bookingSuccess');
    if (success && !success.hidden) resetBooking();
  }

  function openBooking(preselect) {
    showHome();
    if (preselect) selectService(preselect);
    setStep(1);
    const target = $('#booking');
    setTimeout(() => {
      const top = target.getBoundingClientRect().top + window.pageYOffset - 80;
      window.scrollTo({ top: top, behavior: 'smooth' });
    }, 60);
  }

  function selectService(key) {
    state.service = key;
    const radio = $('input[name="service"][value="' + key + '"]');
    if (radio) radio.checked = true;
    syncLocationFields();
    if (state.step === 3) renderOptions();
    updateSummary();
  }

  function showDashboard() {
    if (!session.get()) { openLogin('dashboard'); return; }
    document.body.classList.add('mode-dashboard');
    document.body.classList.remove('mode-partner');
    $('#view-partner').hidden = true;
    $('#view-dashboard').hidden = false;
    setModeButtons('customer');
    renderDashboard();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ---------------------------------------------------------
     Customer dashboard
     --------------------------------------------------------- */
  function seedSamples() {
    if (store.get(KEY.seeded, false)) return;
    if (orders.all().length) { store.set(KEY.seeded, true); return; }
    const yesterday = isoFromOffset(-1);
    const today = todayISO();
    const now = new Date();

    const done = {
      id: 'ord_sample_done', no: 'ED-' + yesterday.replace(/-/g, '') + '-0142', service: 'wash', status: 'done', sample: true,
      createdAt: new Date(now.getTime() - 36 * 3600 * 1000).toISOString(), date: yesterday,
      place: { district: '서초구', complex: '반포자이', roadAddress: '서울 서초구 신반포로 270', dong: '108동', ho: '1203호', parkSpot: '지하 2층 B2-17 기둥 앞', accessNote: '공동현관 비밀번호 1234# · 지하주차장 2번 게이트', phone: '010-4059-1234' },
      options: { vehicle: '세단', plate: '12가3456', interior: true, sanitize: false, coating: true, wheel: false },
      optionSummary: '세단 · 12가3456 / 내부 청소 / 유리 발수 코팅',
      lines: [{ label: '세단 외부 세차', amount: 39000 }, { label: '내부 청소', amount: 20000 }, { label: '유리 발수 코팅', amount: 29000 }],
      total: 88000, memo: '조수석 문에 작은 흠집이 있어요.', paid: true, paidWith: '얼리 던 페이', review: null,
      partnerId: 'sample_partner', partnerName: '김도현 파트너',
      report: {
        completedAt: yesterday + 'T05:12:00', worker: '새벽 3팀 · 김도현',
        photos: [{ src: 'assets/report-before.jpg', label: 'BEFORE · 04:12' }, { src: 'assets/report-after.jpg', label: 'AFTER · 05:09' }],
        checklist: ['고압수 예비 세척 및 휠 클리닝', '외부 손세차 · 유리 클리닝', '실내 진공 · 대시보드 정리', '유리 발수 코팅', '주차 위치 원상 복구 · 출입문 잠금 확인'],
        note: '조수석 문 흠집은 세차 전 사진에 함께 남겨 두었습니다. 이상 없이 완료했습니다.'
      }
    };

    const progress = {
      id: 'ord_sample_progress', no: 'ED-' + today.replace(/-/g, '') + '-0231', service: 'trash', status: 'progress', sample: true,
      createdAt: new Date(now.getTime() - 5 * 3600 * 1000).toISOString(), date: today,
      place: { district: '송파구', complex: '잠실 엘스', roadAddress: '서울 송파구 올림픽로 99', dong: '105동', ho: '802호', doorSpot: '현관 앞 우측, 택배함 옆', accessNote: '공동현관 자유 출입 (카드 태그)', phone: '010-4059-1234' },
      options: { types: ['일반 쓰레기', '음식물', '재활용 · 플라스틱·비닐'], weight: 8, sack: true, foodBag: true },
      optionSummary: '일반 쓰레기, 음식물, 재활용 · 플라스틱·비닐 / 예상 무게 8kg / 전용 수거백 / 음식물 봉투',
      lines: [{ label: '방문 기본요금', amount: 2200 }, { label: '수거 무게 (8kg × 1,260원)', amount: 10080 }, { label: '전용 수거백 제공', amount: 3000 }, { label: '음식물 전용 봉투', amount: 1000 }],
      total: 16280, memo: '', paid: true, paidWith: '얼리 던 페이', review: null, partnerId: null, partnerName: null
    };

    const scheduled = {
      id: 'ord_sample_scheduled', no: 'ED-' + today.replace(/-/g, '') + '-0018', service: 'errand', status: 'scheduled', sample: true,
      createdAt: new Date(now.getTime() - 2 * 3600 * 1000).toISOString(), date: today,
      place: { district: '용산구', complex: '이촌 한가람', roadAddress: '서울 용산구 이촌로 200', dong: '201동', ho: '1502호', doorSpot: '현관 앞', accessNote: '경비실 사전 등록 완료', phone: '010-4059-1234' },
      options: { items: ['breakfast', 'laundry', 'flowers'], custom: '' },
      optionSummary: '우유·빵 문 앞 배치 / 세탁물 수거·새벽 배송 / 꽃 구독 (새벽 생화 배송)',
      lines: [{ label: '우유·빵 문 앞 배치', amount: 6000 }, { label: '세탁물 수거·새벽 배송', amount: 12000 }, { label: '꽃 구독 (새벽 생화 배송)', amount: 14900 }],
      total: 32900, memo: '우유는 저지방으로 부탁드려요. 꽃은 거실에 놓을 수 있게 부탁드립니다.', paid: true, paidWith: '얼리 던 페이', review: null, partnerId: null, partnerName: null
    };

    orders.save([scheduled, progress, done]);
    store.set(KEY.seeded, true);

    /* 파트너 센터 로그인을 바로 시험해 볼 수 있도록 데모 파트너를 한 명 둡니다. */
    if (!partnerStore.get()) {
      partnerStore.set({
        id: 'me',
        name: '김도현',
        phone: '010-2345-6789',
        email: 'partner@earlydawn.kr',
        passHash: hashPass(PARTNER_DEMO_PASS),
        districts: ['송파구', '강남구', '서초구'],
        fields: ['wash', 'trash', 'delivery'],
        hours: '22:00–06:00',
        gear: ['승용차', '세차 장비'],
        intro: '지하주차장 세차 3년. 송파·강남 일대 활동합니다.',
        registeredAt: new Date().toISOString(),
        bank: '카카오뱅크',
        account: '3333012345678',
        xp: 320,
        demo: true,
        wallet: { earned: 0, fee: 0, available: 0, paid: 0, settlements: [], payouts: [] },
        rating: { count: 0, sum: 0 }
      });
    }
  }

  function renderDashboard() {
    seedSamples();
    const user = session.get();
    if (!user) return;
    $('#dashGreeting').textContent = user.name + ' 님, 밤사이 맡긴 일과 새벽 리포트를 확인하세요.';
    $('#profileName').textContent = user.name;
    $('#profileMail').textContent = (user.provider === 'google' ? 'Google 계정 · ' : user.provider === 'kakao' ? '카카오 계정 · ' : '') + user.mail;
    $('#profileAvatar').textContent = initialOf(user.name);

    const p = profile.get();
    $('#profilePlace').textContent = p && (p.district || p.complex)
      ? placeText(p) + (p.parkSpot ? ' · ' + p.parkSpot : '')
      : '아직 저장된 아파트 정보가 없습니다. 신청할 때 자동으로 저장됩니다.';
    const profileRoad = $('#profileRoad');
    if (profileRoad) {
      profileRoad.hidden = !(p && p.roadAddress);
      profileRoad.textContent = p && p.roadAddress ? p.roadAddress : '';
    }

    buildDistrictSelect($('#editDistrict'), p ? p.district : '');
    if ($('#editRoad')) $('#editRoad').value = (p && p.roadAddress) || '';
    $('#editComplex').value = (p && p.complex) || '';
    $('#editDong').value = (p && p.dong) || '';
    $('#editHo').value = (p && p.ho) || '';
    $('#editPark').value = (p && p.parkSpot) || '';
    $('#profileEdit').hidden = true;
    $('#profileBody').hidden = false;

    renderLevel();
    renderWallet();
    renderOrders();
  }

  const statusClass = (s) => s === 'done' ? 'status-done' : s === 'progress' ? 'status-progress' : s === 'canceled' ? 'status-canceled' : 'status-scheduled';

  function renderOrders() {
    const list = orders.all();
    const filtered = state.filter === 'all' ? list : list.filter((o) => o.status === state.filter);
    const wrap = $('#orderList');
    const empty = $('#orderEmpty');
    $$('#orderTabs .tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.filter === state.filter));

    if (!filtered.length) {
      wrap.innerHTML = '';
      empty.hidden = false;
      empty.querySelector('h3').textContent = list.length ? '해당 상태의 신청이 없습니다' : '아직 맡긴 일이 없습니다';
      return;
    }
    empty.hidden = true;
    wrap.innerHTML = filtered.map((o) => {
      const meta = [whenText(o), placeText(o.place), (o.place && o.place.roadAddress) || '', SERVICE_NAME[o.service]].filter(Boolean);
      const reviewBadge = o.review
        ? '<span class="order-rating">★ ' + o.review.rating.toFixed(1) + '</span>'
        : (o.status === 'done' ? '<button type="button" class="order-review" data-review="' + esc(o.id) + '">리뷰 남기기 +20 XP</button>' : '');
      return '<article class="order-card" data-order="' + esc(o.id) + '">' +
        '<div class="order-info"><div class="order-top">' +
        '<span class="status ' + statusClass(o.status) + '">' + STATUS_LABEL[o.status] + '</span>' +
        '<span class="order-service">' + SERVICE_NAME[o.service] + '</span>' +
        (o.sample ? '<span class="order-sample">샘플</span>' : '') +
        reviewBadge +
        '</div>' +
        '<p class="order-meta">' + meta.map((m) => '<span>' + esc(m) + '</span>').join('') + '</p>' +
        '<p class="order-meta" style="color:#6F7B96;font-size:.76rem">' + esc(o.no) + '</p></div>' +
        '<div class="order-side"><span class="order-total">' + won(o.total) + '</span>' +
        '<button type="button" class="order-link" data-order-detail="' + esc(o.id) + '">' +
        (o.status === 'done' ? '새벽 리포트 보기' : '신청 상세') + '</button></div></article>';
    }).join('');
  }

  /* ---------------------------------------------------------
     Order detail modal
     --------------------------------------------------------- */
  function openOrder(id) {
    const order = orders.find(id);
    if (!order) return;
    const isDone = order.status === 'done';
    const lines = (order.lines || []).map((l) => '<p class="om-line"><span>' + esc(l.label) + '</span><em>' + won(l.amount) + '</em></p>').join('');

    let photos = '';
    if (isDone && order.report && order.report.photos && order.report.photos.length) {
      photos = '<p class="om-section-title">현장 사진</p><div class="om-photos">' +
        order.report.photos.map((p) => '<figure><img src="' + esc(p.src) + '" alt="' + esc(p.label) + '" /><figcaption>' + esc(p.label) + '</figcaption></figure>').join('') + '</div>';
    }
    let checklist = '';
    if (isDone && order.report && order.report.checklist) {
      checklist = '<p class="om-section-title">완료 체크리스트</p><ul class="om-checklist">' +
        order.report.checklist.map((c) => '<li><span class="ck">✓</span>' + esc(c) + '</li>').join('') + '</ul>';
    }
    const hasReport = isDone && order.report;
    const timeline = [
      { done: true, label: '신청 접수 · 얼리 던 페이 결제', time: formatDateTimeKR(order.createdAt) },
      { done: order.status !== 'scheduled', label: order.status === 'progress' ? '파트너 수락 · 작업 진행 중' : '파트너 방문 · 작업 완료', time: order.status === 'progress' ? '진행 중' : (hasReport ? formatDateTimeKR(order.report.completedAt) : '예정') },
      { done: isDone, label: '새벽 리포트 발송', time: isDone ? '완료' : '작업 완료 후' }
    ];
    const review = order.review
      ? '<div class="om-review"><strong>★ ' + order.review.rating.toFixed(1) + '</strong> ' +
        (order.review.tags || []).map((t) => '#' + esc(t)).join(' ') +
        (order.review.text ? '<br />“' + esc(order.review.text) + '”' : '') + '</div>'
      : (isDone ? '<button type="button" class="btn btn-outline btn-sm" data-review="' + esc(order.id) + '" style="margin-top:1rem">리뷰 남기기 (+20 XP · 신뢰도 +3)</button>' : '');

    $('#orderModalBody').innerHTML =
      '<div class="order-modal-head"><div><h2 class="order-modal-title" id="orderModalTitle">' + SERVICE_NAME[order.service] + (isDone ? ' 리포트' : ' 신청') + '</h2>' +
      '<p class="order-modal-sub">' + esc(order.no) + ' · ' + esc(formatDateTimeKR(order.createdAt)) + ' 접수</p></div>' +
      '<span class="status ' + statusClass(order.status) + '">' + STATUS_LABEL[order.status] + '</span></div>' +
      '<dl class="om-meta">' +
      '<div><dt>처리 일정</dt><dd>' + esc(whenText(order)) + '</dd></div>' +
      '<div><dt>결제 (얼리 던 페이)</dt><dd>' + won(order.total) + '</dd></div>' +
      '<div class="full"><dt>위치</dt><dd>' + esc(placeText(order.place)) + '</dd></div>' +
      (order.place.roadAddress ? '<div class="full"><dt>도로명 주소</dt><dd>' + esc(order.place.roadAddress) + '</dd></div>' : '') +
      (order.place.parkSpot ? '<div class="full"><dt>주차 위치</dt><dd>' + esc(order.place.parkSpot) + '</dd></div>' : '') +
      (order.place.doorSpot ? '<div class="full"><dt>문 앞 위치</dt><dd>' + esc(order.place.doorSpot) + '</dd></div>' : '') +
      '<div class="full"><dt>옵션</dt><dd>' + esc(order.optionSummary || '-') + '</dd></div>' +
      (order.partnerName ? '<div class="full"><dt>담당 파트너</dt><dd>' + esc(order.partnerName) + '</dd></div>' : '') +
      (order.memo ? '<div class="full"><dt>요청 메모</dt><dd>' + esc(order.memo) + '</dd></div>' : '') +
      '</dl>' + photos + checklist +
      '<p class="om-section-title">진행 상황</p><div class="om-timeline">' +
      timeline.map((t) => '<div class="om-step' + (t.done ? ' is-done' : '') + '"><span class="dot"></span><span>' + esc(t.label) + '</span><time>' + esc(t.time) + '</time></div>').join('') +
      '</div>' +
      '<p class="om-section-title">요금 상세 (체험 · 실제 청구 없음)</p><div class="om-lines">' + lines + '</div>' +
      '<div class="om-total"><span>합계</span><strong>' + won(order.total) + '</strong></div>' +
      (hasReport && order.report.note ? '<div class="om-note">“' + esc(order.report.note) + '” — ' + esc(order.report.worker) + '</div>' : '') +
      (order.sample ? '<div class="om-note">체험을 위해 준비된 샘플 신청입니다.</div>' : '') +
      review +
      '<div class="om-actions"><button type="button" class="btn btn-ghost btn-sm" data-close-order>닫기</button></div>';

    $('#orderModal').hidden = false;
    document.body.classList.add('modal-open');
  }

  function closeOrder() {
    $('#orderModal').hidden = true;
    document.body.classList.remove('modal-open');
  }

  /* ---------------------------------------------------------
     Review modal
     --------------------------------------------------------- */
  function openReview(id) {
    const order = orders.find(id);
    if (!order || order.review) return;
    currentReviewOrder = order;
    reviewStars = 5;
    reviewTags = [];
    $('#reviewSub').textContent = SERVICE_NAME[order.service] + ' · ' + whenText(order);
    $('#reviewText').value = '';
    $$('#reviewTags button').forEach((b) => b.classList.remove('is-on'));
    renderStars();
    $('#reviewModal').hidden = false;
    document.body.classList.add('modal-open');
  }
  function renderStars() {
    $$('#reviewStars button').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.star) <= reviewStars));
  }
  function closeReview() {
    $('#reviewModal').hidden = true;
    document.body.classList.remove('modal-open');
    currentReviewOrder = null;
  }
  function submitReview() {
    if (!currentReviewOrder) return;
    const id = currentReviewOrder.id;
    const order = orders.find(id);
    order.review = { rating: reviewStars, tags: reviewTags.slice(), text: $('#reviewText').value.trim(), at: new Date().toISOString() };
    orders.update(id, { review: order.review });

    const p = partnerStore.get();
    if (p && order.partnerId === 'me') {
      p.rating = p.rating || { count: 0, sum: 0 };
      p.rating.count += 1;
      p.rating.sum += reviewStars;
      const gained = reviewStars >= 5 ? 25 : reviewStars >= 4 ? 20 : 15;
      const before = partnerLevelOf(p.xp);
      p.xp = Math.max(0, Number(p.xp) || 0) + gained;
      partnerStore.set(p);
      const after = partnerLevelOf(p.xp);
      renderPartnerReviews(p);
      renderPartnerReputationGrid();
      if (after.lv > before.lv) toast('리뷰로 파트너 XP +' + gained + ' · Lv.' + after.lv + ' ' + after.name + '(으)로 승급했습니다.');
    }
    addXp(20, 3, '리뷰 작성');
    closeReview();
    renderOrders();
    if (!$('#view-partner').hidden) renderPartnerDash();
    toast('리뷰가 등록되었습니다. 파트너 평판에 반영됩니다.');
  }

  /* ---------------------------------------------------------
     Partner: apply
     --------------------------------------------------------- */
  function buildPartnerForm(partner) {
    const p = partner || {};
    const selectedDistricts = p.districts || [];
    $('#pDistricts').innerHTML = DISTRICTS.map((d) =>
      '<button type="button" class="area-chip' + (selectedDistricts.indexOf(d) > -1 ? ' is-active' : '') + '" data-area="' + esc(d) + '">' + esc(d) + '</button>'
    ).join('');

    const selectedFields = p.fields || [];
    $('#pFields').innerHTML = PARTNER_FIELDS.map((f) =>
      '<label class="opt' + (selectedFields.indexOf(f.key) > -1 ? ' is-on' : '') + '">' +
      '<input type="checkbox" data-pfield="' + f.key + '"' + (selectedFields.indexOf(f.key) > -1 ? ' checked' : '') + ' />' +
      '<span>' + esc(f.label) + '<small style="display:block;color:#6F7B96;font-size:.7rem">' + esc(f.desc) + '</small></span></label>'
    ).join('');

    $('#pName').value = p.name || (session.get() ? session.get().name : '') || '';
    $('#pPhone').value = p.phone || '';
    if ($('#pEmail')) $('#pEmail').value = p.email || (session.get() ? session.get().email : '') || '';
    if ($('#pPass')) { $('#pPass').value = ''; $('#pPass').placeholder = p.passHash ? '변경할 때만 입력 (4자 이상)' : '4자 이상'; }
    if ($('#pPassHint')) $('#pPassHint').textContent = p.passHash ? '비밀번호는 다시 설정하지 않으면 그대로 유지됩니다.' : '파트너 센터 로그인에 사용할 비밀번호입니다. 테스트 계정은 ' + PARTNER_DEMO_PASS + '.';
    if (p.hours) $('#pHours').value = p.hours;
    $('#pIntro').value = p.intro || '';
    $$('#pGear input').forEach((i) => { i.checked = (p.gear || []).indexOf(i.value) > -1; });
    $('#pAgree').checked = !!p.registeredAt;
  }

  function readPartnerForm() {
    return {
      name: $('#pName').value.trim(),
      phone: $('#pPhone').value.trim(),
      email: $('#pEmail') ? $('#pEmail').value.trim() : '',
      districts: $$('#pDistricts .area-chip.is-active').map((b) => b.dataset.area),
      fields: $$('#pFields input:checked').map((i) => i.dataset.pfield),
      hours: $('#pHours').value,
      gear: $$('#pGear input:checked').map((i) => i.value),
      intro: $('#pIntro').value.trim()
    };
  }

  function submitPartner() {
    if (!session.get()) { openLogin('partner'); return; }
    clearErrors();
    const data = readPartnerForm();
    if (!data.name) { $('.field-error[data-error-for="pinfo"]').textContent = '이름을 입력해 주세요.'; toast('이름을 입력해 주세요.', 'error'); return; }
    const digits = data.phone.replace(/[^0-9]/g, '');
    if (digits.length < 9 || digits.length > 11) { $('.field-error[data-error-for="pinfo"]').textContent = '연락처를 정확히 입력해 주세요.'; toast('연락처를 확인해 주세요.', 'error'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { $('.field-error[data-error-for="pinfo"]').textContent = '파트너 로그인에 사용할 이메일을 정확히 입력해 주세요.'; toast('이메일을 확인해 주세요.', 'error'); return; }
    const passInput = $('#pPass') ? $('#pPass').value : '';
    const existingPartner = partnerStore.get();
    if (passInput && passInput.length < 4) { $('.field-error[data-error-for="pinfo"]').textContent = '파트너 비밀번호는 4자 이상으로 정해 주세요.'; toast('비밀번호는 4자 이상이어야 합니다.', 'error'); return; }
    if (!existingPartner && passInput.length < 4) { $('.field-error[data-error-for="pinfo"]').textContent = '파트너 비밀번호(4자 이상)를 입력해 주세요.'; toast('파트너 비밀번호를 입력해 주세요.', 'error'); return; }
    if (!data.districts.length) { $('.field-error[data-error-for="pdistrict"]').textContent = '활동 가능 자치구를 하나 이상 선택해 주세요.'; toast('활동 가능 자치구를 선택해 주세요.', 'error'); return; }
    if (!data.fields.length) { $('.field-error[data-error-for="pfield"]').textContent = '전문 분야를 하나 이상 선택해 주세요.'; toast('전문 분야를 선택해 주세요.', 'error'); return; }
    if (!$('#pAgree').checked) { $('.field-error[data-error-for="pagree"]').textContent = '체험용 파트너 등록 안내를 확인해 주세요.'; toast('등록 안내에 체크해 주세요.', 'error'); return; }

    const existing = partnerStore.get();
    const partner = Object.assign({
      id: 'me',
      registeredAt: new Date().toISOString(),
      bank: '',
      account: '',
      xp: 0,
      wallet: { earned: 0, fee: 0, available: 0, paid: 0, settlements: [], payouts: [] },
      rating: { count: 0, sum: 0 }
    }, existing || {}, data);
    partner.passHash = passInput ? hashPass(passInput) : (existing && existing.passHash) || hashPass(PARTNER_DEMO_PASS);
    partnerStore.set(partner);
    partnerSession.set({ email: partner.email || '', at: new Date().toISOString() });
    toast(data.name + ' 파트너 님, 등록이 완료되었습니다. 배정 콜을 확인해 보세요.');
    renderPartnerReputationGrid();
    showPartnerSub('dash');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------------------------------------------------
     Partner: dashboard
     --------------------------------------------------------- */
  function openPartnerLogin() {
    const p = partnerStore.get();
    const emailEl = $('#partnerLoginEmail');
    if (emailEl) emailEl.value = (p && (p.email || p.phone)) || 'partner@earlydawn.kr';
    const passEl = $('#partnerLoginPass');
    if (passEl) passEl.value = '';
    if ($('#partnerLoginErr')) $('#partnerLoginErr').textContent = '';
    if ($('#partnerLoginHint')) {
      $('#partnerLoginHint').textContent = p
        ? '테스트 계정 — ' + ((p.email) || (p.phone || '')) + ' / 비밀번호 ' + PARTNER_DEMO_PASS
        : '아직 등록된 파트너가 없습니다. 파트너 가입에서 비밀번호를 설정해 주세요.';
    }
    if ($('#partnerLoginName')) $('#partnerLoginName').textContent = p ? p.name + ' 파트너' : '';
  }

  function submitPartnerLogin() {
    const p = partnerStore.get();
    if (!p) { showPartnerSub('apply'); return; }
    const id = ($('#partnerLoginEmail').value || '').trim();
    const pass = $('#partnerLoginPass').value || '';
    const digits = id.replace(/[^0-9]/g, '');
    const idOk = (p.email && id.toLowerCase() === String(p.email).toLowerCase()) ||
      (digits.length >= 9 && (p.phone || '').replace(/[^0-9]/g, '') === digits);
    /* 비밀번호를 정하지 않은 기존·시드 파트너는 테스트 비밀번호(dawn1234)로 들어오게 합니다. */
    const storedHash = p.passHash || hashPass(PARTNER_DEMO_PASS);
    const passOk = pass && storedHash === hashPass(pass);
    if (!idOk) { $('#partnerLoginErr').textContent = '등록된 파트너 이메일 또는 연락처와 다릅니다.'; return; }
    if (!passOk) { $('#partnerLoginErr').textContent = '비밀번호가 맞지 않습니다. (테스트 비밀번호 ' + PARTNER_DEMO_PASS + ')'; return; }
    if (!p.passHash) { p.passHash = storedHash; partnerStore.set(p); }
    partnerSession.set({ email: p.email || '', at: new Date().toISOString() });
    toast(p.name + ' 파트너 님, 파트너 센터에 로그인했습니다.');
    showPartnerSub('dash');
  }

  function showPartnerSub(which) {
    if (!$('#view-partner')) return;
    const p = partnerStore.get();
    if (which === 'dash' && !p) which = 'apply';
    if (which === 'dash' && p && !partnerSession.get()) which = 'login';
    $('#partnerLanding').hidden = which !== 'landing';
    $('#partnerApply').hidden = which !== 'apply';
    if ($('#partnerLogin')) $('#partnerLogin').hidden = which !== 'login';
    $('#partnerDash').hidden = which !== 'dash';
    if (which === 'apply') buildPartnerForm(p);
    if (which === 'login') openPartnerLogin();
    if (which === 'dash') renderPartnerDash();
    if (which === 'landing') window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function partnerStats(p) {
    const mine = orders.all().filter((o) => o.partnerId === 'me');
    const reviewed = mine.filter((o) => o.review);
    const avg = reviewed.length ? (reviewed.reduce((s, o) => s + o.review.rating, 0) / reviewed.length) : 0;
    const accepted = mine.filter((o) => o.status === 'progress' || o.status === 'done').length;
    const doneCount = mine.filter((o) => o.status === 'done').length;
    const rate = accepted ? Math.round((doneCount / accepted) * 100) : 0;
    const temp = Math.max(0, Math.min(99.9, 36.5 + (reviewed.length ? (avg - 3.5) * 7 : 0) + Math.min(9, doneCount * 0.4)));
    return { reviews: reviewed, avg: avg, accepted: accepted, done: doneCount, rate: rate, temp: temp };
  }

  function partnerRatingText(p) {
    const s = partnerStats(p);
    const lv = partnerLevelOf(p && p.xp);
    const badge = '<span class="ptag is-gold">Lv.' + lv.lv + ' ' + esc(lv.name) + '</span>';
    if (!s.reviews.length) {
      return badge + '<span class="rep-star">★ —</span><span>아직 평점이 없습니다 (신규 파트너)</span>' +
        '<span>평판 <strong>' + s.temp.toFixed(1) + '°</strong></span>' +
        '<span>완료율 <strong>' + (s.accepted ? s.rate + '%</strong>' : '—</strong>') + '</span><span>완료 <strong>' + s.done + '건</strong></span>';
    }
    return badge + '<span class="rep-star">★ ' + s.avg.toFixed(1) + '</span><span>평점 ' + s.reviews.length + '건</span>' +
      '<span>평판 <strong>' + s.temp.toFixed(1) + '°</strong></span>' +
      '<span>완료율 <strong>' + s.rate + '%</strong></span><span>완료 <strong>' + s.done + '건</strong></span>';
  }

  function renderPartnerLevel(p) {
    const el = $('#partnerLevel');
    if (!el) return;
    const lv = partnerLevelOf(p.xp);
    const span = lv.next ? (lv.next.min - lv.min) : 1;
    const done = lv.next ? (lv.xp - lv.min) : 1;
    const pct = lv.next ? Math.max(4, Math.min(100, Math.round((done / span) * 100))) : 100;
    el.innerHTML =
      '<div class="plevel-head">' +
      '<span class="level-badge">Lv.' + lv.lv + '</span>' +
      '<div class="level-title"><p class="level-name">' + esc(lv.name) + '</p>' +
      '<p class="level-next">' + (lv.next ? ('다음 등급 ' + esc(lv.next.name) + '까지 ' + (lv.next.min - lv.xp) + ' XP') : '최고 등급입니다') + '</p></div>' +
      '<div class="plevel-fee"><span>현재 수수료</span><strong>' + feePct(lv.fee) + '</strong></div>' +
      '</div>' +
      '<div class="xp-bar"><span style="width:' + pct + '%"></span></div>' +
      '<div class="plevel-foot"><span>파트너 XP <strong>' + lv.xp + '</strong></span><span>' + esc(lv.benefit) + '</span></div>' +
      '<div class="plevel-steps">' + PARTNER_LEVELS.map((l) =>
        '<span class="plevel-step' + (l.lv === lv.lv ? ' is-on' : '') + (l.min <= lv.xp ? ' is-done' : '') + '">Lv.' + l.lv + ' ' + esc(l.name) + ' · ' + feePct(l.fee) + '</span>'
      ).join('') + '</div>';
  }

  function renderPartnerReviews(p) {
    const el = $('#partnerReviews');
    if (!el) return;
    const s = partnerStats(p);
    const list = s.reviews.slice(0, 6);
    el.innerHTML = list.length
      ? list.map((o) => '<li class="preview-item"><div class="preview-top"><strong>★ ' + o.review.rating.toFixed(1) + '</strong>' +
        '<span>' + esc(SERVICE_NAME[o.service] || '') + ' · ' + esc(formatDateTimeKR(o.review.at)) + '</span></div>' +
        (o.review.text ? '<p>' + esc(o.review.text) + '</p>' : '') +
        ((o.review.tags && o.review.tags.length) ? '<div class="preview-tags">' + o.review.tags.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' : '') + '</li>').join('')
      : '<li class="wh-empty">아직 받은 리뷰가 없습니다. 콜을 완료하고 좋은 리뷰를 받으면 여기에 쌓입니다.</li>';
  }

  function renderPartnerReputationGrid() {
    const grid = $('#partnerRepGrid');
    if (!grid) return;
    const card = (name, fields, district, xp, avg, count, temp, reviews, mine) => {
      const lv = partnerLevelOf(xp);
      return '<article class="prep-card' + (mine ? ' is-mine' : '') + '">' +
        '<div class="prep-head"><div><p class="prep-name">' + esc(name) + (mine ? ' <span class="ptag is-mint">내 파트너</span>' : '') + '</p>' +
        '<p class="prep-meta">' + esc(fields) + ' · ' + esc(district) + '</p></div>' +
        '<span class="level-badge">Lv.' + lv.lv + '</span></div>' +
        '<div class="prep-stats"><div><span>평점</span><strong>★ ' + (count ? avg.toFixed(1) : '—') + '</strong></div>' +
        '<div><span>평판</span><strong>' + temp.toFixed(1) + '°</strong></div>' +
        '<div><span>완료</span><strong>' + count + '건</strong></div></div>' +
        '<p class="prep-level">' + esc(lv.name) + ' · ' + esc(lv.benefit) + '</p>' +
        (reviews.length
          ? '<details class="prep-review"><summary>최근 리뷰 ' + reviews.length + '개 보기</summary><ul>' + reviews.map((r) =>
            '<li><div class="preview-top"><strong>★ ' + r.rating.toFixed(1) + '</strong><span>' + esc(r.at) + '</span></div>' + (r.text ? '<p>' + esc(r.text) + '</p>' : '') + '</li>'
          ).join('') + '</ul></details>'
          : '<p class="prep-empty">아직 등록된 리뷰가 없습니다.</p>') +
        '</article>';
    };
    const cards = [];
    const me = partnerStore.get();
    if (me && (!me.demo || partnerSession.get())) {
      const s = partnerStats(me);
      const fieldLabels = (me.fields || []).map((f) => (PARTNER_FIELDS.filter((x) => x.key === f)[0] || {}).label || f).join(' · ') || '활동 분야 미설정';
      cards.push(card(me.name + ' 파트너', fieldLabels, (me.districts || []).slice(0, 3).join(' · ') || '지역 미설정', me.xp, s.avg, s.done, s.temp,
        s.reviews.map((o) => ({ rating: o.review.rating, at: formatDateTimeKR(o.review.at), text: o.review.text })), true));
    }
    FEATURED_PARTNERS.filter((pt) => !me || pt.name !== me.name).forEach((pt) => {
      cards.push(card(pt.name + ' 파트너', pt.fields, pt.district, pt.xp, pt.rating, pt.count, pt.temp, pt.reviews, false));
    });
    grid.innerHTML = cards.join('');
  }

  function renderPartnerDash() {
    const p = partnerStore.get();
    if (!p) return;
    const list = orders.all();
    const waiting = list.filter((o) => o.status === 'scheduled').length;
    const progress = list.filter((o) => o.status === 'progress').length;
    const doneToday = list.filter((o) => o.status === 'done' && (o.date === todayISO() || (o.report && String(o.report.completedAt).slice(0, 10) === todayISO()))).length;
    const monthKey = todayISO().slice(0, 7);
    const monthNet = (p.wallet.settlements || []).filter((s) => String(s.at).slice(0, 7) === monthKey).reduce((sum, s) => sum + s.net, 0);

    $('#partnerGreeting').textContent = p.name + ' 파트너 님, 오늘 밤 배정 콜 ' + waiting + '건이 있습니다.';
    $('#statWaiting').textContent = waiting;
    $('#statProgress').textContent = progress;
    $('#statDone').textContent = doneToday;
    $('#statMonth').textContent = Number(monthNet).toLocaleString('ko-KR');

    const fieldLabels = p.fields.map((f) => (PARTNER_FIELDS.filter((x) => x.key === f)[0] || {}).label || f);
    $('#partnerTags').innerHTML =
      '<span class="ptag is-mint">활동 중</span>' +
      fieldLabels.map((f) => '<span class="ptag">' + esc(f) + ' 파트너</span>').join('') +
      '<span class="ptag">' + esc(p.hours || '22:00–06:00') + '</span>' +
      '<span class="ptag">' + esc((p.districts || []).slice(0, 4).join(' · ')) + ((p.districts || []).length > 4 ? ' 외 ' + ((p.districts || []).length - 4) + '개 구' : '') + '</span>' +
      ((p.gear || []).length ? '<span class="ptag">' + esc(p.gear.join(' · ')) + '</span>' : '');

    $('#partnerRep').innerHTML = partnerRatingText(p);
    renderPartnerLevel(p);
    renderPartnerReviews(p);
    if ($('#settleRate')) $('#settleRate').textContent = feePct(partnerFee(p));
    if ($('#settleRateNote')) $('#settleRateNote').textContent = '지급 가능 금액 · 등급 수수료 ' + feePct(partnerFee(p)) + ' 제외';

    // filters
    $$('#callTabs .tab').forEach((t) => t.classList.toggle('is-active', t.dataset.callFilter === state.callFilter));
    const filtered = state.callFilter === 'all' ? list : list.filter((o) => o.status === state.callFilter);
    const callList = $('#callList');
    const callEmpty = $('#callEmpty');

    if (!filtered.length) {
      callList.innerHTML = '';
      callEmpty.hidden = false;
    } else {
      callEmpty.hidden = true;
      callList.innerHTML = filtered.map((o) => callCard(o, p)).join('');
    }

    // settlement
    const w = p.wallet;
    $('#settleAvailable').textContent = Number(w.available).toLocaleString('ko-KR');
    $('#settleEarned').textContent = won(w.earned);
    $('#settleFee').textContent = won(w.fee);
    $('#settlePaid').textContent = won(w.paid);
    if ($('#pBank')) $('#pBank').value = p.bank || '';
    if ($('#pAccount')) $('#pAccount').value = p.account || '';

    $('#payoutList').innerHTML = (w.payouts || []).slice(0, 4).map((po, i) =>
      '<div class="payout-item"><span>' + esc(formatDateTimeKR(po.at)) + '</span><span>' + won(po.amount) + '</span>' +
      '<span class="pstatus' + (po.status === '지급 완료' ? ' is-paid' : '') + '">' + esc(po.status) + '</span>' +
      (po.status !== '지급 완료' ? '<button type="button" class="payout-done" data-payout-done="' + i + '">체험: 지급 완료</button>' : '') +
      '</div>').join('');

    $('#settleHistory').innerHTML = (w.settlements || []).length
      ? (w.settlements || []).slice(0, 12).map((s) =>
        '<div class="sh-item"><span>' + esc(s.orderNo) + '<br /><small style="color:#6F7B96">' + esc(formatDateTimeKR(s.at)) + '</small></span><em>+' + won(s.net) + '</em></div>').join('')
      : '<p class="wh-empty">아직 정산 내역이 없습니다. 콜을 완료하면 적립됩니다.</p>';
  }

  function callCard(o, p) {
    const fieldKey = (SERVICE_FIELDS[o.service] || [])[0];
    const inArea = (p.districts || []).indexOf(o.place.district) > -1;
    const inField = (SERVICE_FIELDS[o.service] || []).some((f) => (p.fields || []).indexOf(f) > -1);
    const net = Math.round(o.total * (1 - partnerFee(p)));
    const mine = o.partnerId === 'me';
    const phoneLine = o.status === 'scheduled'
      ? '<span style="color:#6F7B96">연락처는 수락 후 공개</span>'
      : esc(o.place.phone || '');

    let action = '';
    if (o.status === 'scheduled') {
      action = '<button type="button" class="btn btn-primary btn-sm" data-accept="' + esc(o.id) + '">요청 수락</button>';
    } else if (o.status === 'progress' && mine) {
      action = '<button type="button" class="btn btn-primary btn-sm" data-complete="' + esc(o.id) + '">새벽 완료 처리</button>';
    } else if (o.status === 'progress') {
      action = '<span class="ptag">다른 파트너 진행 중</span>';
    } else if (o.status === 'done') {
      action = '<button type="button" class="btn btn-ghost btn-sm" data-order-detail="' + esc(o.id) + '">리포트 보기</button>';
    }

    return '<article class="call-card' + (mine ? ' is-mine' : '') + '">' +
      '<div class="call-main">' +
      '<div class="call-top"><span class="status ' + statusClass(o.status) + '">' + CALL_LABEL[o.status] + '</span>' +
      '<span class="call-service">' + SERVICE_NAME[o.service] + '</span>' +
      (inArea ? '<span class="call-tag">내 지역</span>' : '') +
      (inField ? '<span class="call-tag">내 분야</span>' : '') +
      (o.sample ? '<span class="order-sample">샘플</span>' : '') +
      '</div>' +
      '<p class="call-place">' + esc(placeText(o.place)) + '</p>' +
      ((o.place && o.place.roadAddress) ? '<p class="call-meta">도로명 · ' + esc(o.place.roadAddress) + '</p>' : '') +
      '<p class="call-meta">' + esc(whenText(o)) + ' · ' + esc(o.optionSummary || '') + '</p>' +
      '<p class="call-meta">' + phoneLine + (o.place.parkSpot ? ' · ' + esc(o.place.parkSpot) : '') + (o.place.doorSpot ? ' · ' + esc(o.place.doorSpot) : '') + '</p>' +
      (o.memo ? '<p class="call-memo">“' + esc(o.memo) + '”</p>' : '') +
      '</div>' +
      '<div class="call-side"><span class="call-fee">' + won(o.total) + '<em>정산 ' + won(net) + '</em></span>' + action + '</div>' +
      '</article>';
  }

  function acceptCall(id) {
    const p = partnerStore.get();
    if (!p) { showPartnerSub('apply'); return; }
    orders.update(id, { status: 'progress', partnerId: 'me', partnerName: p.name + ' 파트너', acceptedAt: new Date().toISOString() });
    toast('요청을 수락했습니다. 고객에게 진행 알림이 전송됩니다.');
    renderPartnerDash();
    renderOrders();
  }

  function completeCall(id, photos) {
    const p = partnerStore.get();
    const order = orders.find(id);
    if (!p || !order) return;
    const now = new Date().toISOString();
    const checklistMap = {
      wash: ['고압수 예비 세척 · 휠 클리닝', '외부 손세차 · 유리 클리닝', '실내 진공 · 정리', '주차 위치 원상 복구'],
      trash: ['문 앞 수거 · 종류별 분리', '단지 규정에 맞춰 배출', '배출 완료 사진 기록'],
      errand: ['요청 업무 수행', '문 앞 배치 확인', '완료 사진 · 메모 기록']
    };
    const report = {
      completedAt: now,
      worker: p.name + ' 파트너',
      checklist: checklistMap[order.service] || ['작업 완료'],
      note: '요청하신 항목 모두 완료했습니다. 이상 있으면 말씀해 주세요.',
      photos: photos || []
    };
    orders.update(id, { status: 'done', report: report, completedAt: now, partnerId: 'me', partnerName: p.name + ' 파트너' });

    const levelBefore = partnerLevelOf(p.xp);
    const feeRate = partnerFee(p);
    const fee = Math.round(order.total * feeRate);
    const net = order.total - fee;
    const walletData = p.wallet || { earned: 0, fee: 0, available: 0, paid: 0, settlements: [], payouts: [] };
    walletData.earned += net;
    walletData.fee += fee;
    walletData.available += net;
    walletData.settlements.unshift({ at: now, orderNo: order.no, gross: order.total, fee: fee, net: net, feeRate: feeRate });
    p.wallet = walletData;
    p.xp = Math.max(0, Number(p.xp) || 0) + PARTNER_XP_COMPLETE;
    partnerStore.set(p);

    const levelAfter = partnerLevelOf(p.xp);
    toast('새벽 완료 처리되었습니다. 고객 리포트 발송 · 정산 ' + won(net) + ' 적립 (+' + PARTNER_XP_COMPLETE + ' XP)');
    if (levelAfter.lv > levelBefore.lv) {
      toast('파트너 등급이 Lv.' + levelAfter.lv + ' ' + levelAfter.name + '(으)로 올라갔습니다 · 수수료 ' + feePct(levelAfter.fee));
    }
    renderPartnerDash();
    renderOrders();
    renderPartnerReputationGrid();
  }

  /* ---------------------------------------------------------
     Partner: wash before / after proof
     --------------------------------------------------------- */
  let washProofOrderId = null;
  let washProof = { before: null, after: null };

  function openWashComplete(id) {
    const order = orders.find(id);
    if (!order) return;
    const modal = $('#washPhotoModal');
    if (!modal) { completeCall(id); return; }
    washProofOrderId = id;
    washProof = { before: null, after: null };
    if ($('#washPhotoSub')) {
      $('#washPhotoSub').textContent = SERVICE_NAME[order.service] + ' · ' + placeText(order.place) + ' · ' + whenText(order);
    }
    if ($('#washPhotoErr')) $('#washPhotoErr').textContent = '';
    renderWashProof();
    modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  function closeWashComplete() {
    const modal = $('#washPhotoModal');
    if (modal) modal.hidden = true;
    document.body.classList.remove('modal-open');
    washProofOrderId = null;
  }

  function renderWashProof() {
    [['before', '#washBeforePreview'], ['after', '#washAfterPreview']].forEach((pair) => {
      const el = $(pair[1]);
      if (!el) return;
      const k = pair[0];
      el.classList.toggle('has-photo', !!washProof[k]);
      el.innerHTML = washProof[k]
        ? '<img src="' + esc(washProof[k]) + '" alt="' + (k === 'before' ? '세차 전 사진' : '세차 후 사진') + '" />'
        : '<span>' + (k === 'before' ? '세차 전 (Before)' : '세차 후 (After)') + ' 사진</span>';
    });
  }

  function readWashImage(file, slot) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('이미지 파일만 올릴 수 있습니다.', 'error'); return; }
    if (file.size > 1.5 * 1024 * 1024) { toast('1.5MB 이하 이미지를 올려 주세요.', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      washProof[slot] = String(reader.result);
      renderWashProof();
      if ($('#washPhotoErr')) $('#washPhotoErr').textContent = '';
    };
    reader.readAsDataURL(file);
  }

  function fillSampleWashProof() {
    washProof = { before: 'assets/report-before.jpg', after: 'assets/report-after.jpg' };
    renderWashProof();
    if ($('#washPhotoErr')) $('#washPhotoErr').textContent = '';
    toast('샘플 세차 전·후 사진을 채웠습니다.');
  }

  function submitWashComplete() {
    const order = orders.find(washProofOrderId);
    if (!order) { closeWashComplete(); return; }
    if (!washProof.before || !washProof.after) {
      if ($('#washPhotoErr')) $('#washPhotoErr').textContent = '세차 전·후 사진을 모두 등록해 주세요. (샘플 사진 채우기로도 확인할 수 있습니다)'; 
      return;
    }
    const photos = [{ src: washProof.before, label: 'BEFORE · 세차 전' }, { src: washProof.after, label: 'AFTER · 세차 후' }];
    closeWashComplete();
    completeCall(order.id, photos);
  }

  function requestPayout() {
    const p = partnerStore.get();
    if (!p) return;
    const bank = $('#pBank').value;
    const account = $('#pAccount').value.replace(/[^0-9]/g, '');
    if (!bank) { toast('정산 계좌 은행을 선택해 주세요.', 'error'); return; }
    if (account.length < 8) { toast('계좌번호를 정확히 입력해 주세요.', 'error'); return; }
    if (!p.wallet.available) { toast('지급 가능한 금액이 없습니다.', 'error'); return; }
    p.bank = bank;
    p.account = account;
    p.wallet.payouts = p.wallet.payouts || [];
    p.wallet.payouts.unshift({ at: new Date().toISOString(), amount: p.wallet.available, status: '정산 대기' });
    p.wallet.paid += p.wallet.available;
    p.wallet.available = 0;
    partnerStore.set(p);
    toast('지급 신청이 접수되었습니다. (체험용)');
    renderPartnerDash();
  }

  /* ---------------------------------------------------------
     Wiring
     --------------------------------------------------------- */
  function wire() {
    // notice
    const notice = $('#noticeBar');
    if (store.get(KEY.notice, '') === 'closed') notice.classList.add('is-hidden');
    $('[data-close-notice]').addEventListener('click', () => {
      notice.classList.add('is-hidden');
      store.set(KEY.notice, 'closed');
    });

    // mobile menu
    const menuToggle = $('#menuToggle');
    const mobileMenu = $('#mobileMenu');
    menuToggle.addEventListener('click', () => {
      const open = mobileMenu.hidden;
      mobileMenu.hidden = !open;
      mobileMenu.classList.toggle('is-open', open);
      menuToggle.setAttribute('aria-expanded', String(open));
    });
    $$('#mobileMenu a').forEach((a) => a.addEventListener('click', () => {
      mobileMenu.hidden = true;
      mobileMenu.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
    }));

    // auth
    $('#headerLoginBtn').addEventListener('click', () => openLogin(null));
    $$('[data-open-login]').forEach((b) => b.addEventListener('click', () => openLogin(null)));
    $('#headerDashBtn').addEventListener('click', showDashboard);
    $('#headerUserChip').addEventListener('click', showDashboard);

    // mode switch
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      const mode = btn.dataset.mode;
      if (mode === 'partner') setMode('partner');
      else setMode('customer');
      if (mobileMenu) {
        mobileMenu.hidden = true;
        mobileMenu.classList.remove('is-open');
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    });

    $$('[data-open-partner-apply]').forEach((b) => b.addEventListener('click', () => {
      if (!session.get()) { openLogin('partner'); return; }
      setMode('partner');
      showPartnerSub('apply');
    }));
    $$('[data-open-partner-dash]').forEach((b) => b.addEventListener('click', () => {
      if (!partnerStore.get()) {
        if (!session.get()) { openLogin('partner'); return; }
        setMode('partner');
        showPartnerSub('apply');
        toast('먼저 파트너 등록을 완료해 주세요.');
        return;
      }
      setMode('partner');
      showPartnerSub('dash');
    }));
    $$('[data-partner-nav]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      setMode('partner');
      const target = a.dataset.partnerNav;
      if (target === 'dash') showPartnerSub('dash');
      else if (target === 'apply') {
        if (!session.get()) openLogin('partner');
        else showPartnerSub('apply');
      } else showPartnerSub('landing');
    }));

    // booking entry
    $$('[data-start-booking]').forEach((btn) => btn.addEventListener('click', () => {
      if (!session.get()) { openLogin('booking'); return; }
      openBooking();
    }));
    $$('[data-select-service]').forEach((btn) => btn.addEventListener('click', () => {
      const key = btn.dataset.selectService;
      if (!session.get()) { pendingAction = 'booking'; openLogin('booking'); setTimeout(() => selectService(key), 40); return; }
      openBooking(key);
    }));

    // wizard service choice
    $('#serviceChoices').addEventListener('change', (e) => {
      if (e.target.name === 'service') {
        state.service = e.target.value;
        syncLocationFields();
        if (state.step === 3) renderOptions();
        updateSummary();
      }
    });

    buildDistrictSelect($('#district'), '');
    $('#district').addEventListener('change', (e) => {
      state.district = e.target.value;
      updateSummary();
      renderAddressPicked();
    });

    const complexInput = $('#complex');
    complexInput.addEventListener('input', (e) => {
      state.complex = e.target.value;
      updateSummary();
      renderAddressPicked();
    });

    // 도로명 주소 검색 (카카오·다음 우편번호)
    if ($('#addrSearchBtn')) $('#addrSearchBtn').addEventListener('click', () => openAddressSearch('booking'));
    if ($('#editAddrSearchBtn')) $('#editAddrSearchBtn').addEventListener('click', () => openAddressSearch('profile'));
    if ($('#addrClearBtn')) $('#addrClearBtn').addEventListener('click', clearAddressSelection);
    $$('[data-close-addr]').forEach((btn) => btn.addEventListener('click', closeAddressSearch));
    if ($('#addrModal')) $('#addrModal').addEventListener('click', (e) => { if (e.target.id === 'addrModal') closeAddressSearch(); });

    [['#dong', 'dong'], ['#ho', 'ho'], ['#parkSpot', 'parkSpot'], ['#doorSpot', 'doorSpot'], ['#accessNote', 'accessNote'], ['#phone', 'phone'], ['#memo', 'memo']].forEach((pair) => {
      const el = $(pair[0]);
      if (!el) return;
      el.addEventListener('input', (e) => {
        state[pair[1]] = e.target.value;
        if (pair[1] !== 'memo') updateSummary();
      });
    });

    // dates
    $$('#dateChips .chip').forEach((chip) => chip.addEventListener('click', () => {
      state.date = isoFromOffset(Number(chip.dataset.dateOffset));
      $$('#dateChips .chip').forEach((c) => c.classList.toggle('is-active', c === chip));
      updateSummary();
      updateDateHint();
    }));

    // options
    const optPanel = $('#optionsPanel');
    optPanel.addEventListener('change', (e) => { if (e.target.matches('[data-opt]')) handleOptionChange(e.target); });
    optPanel.addEventListener('input', (e) => { if (e.target.matches('textarea[data-opt], input[type="text"][data-opt]')) handleOptionChange(e.target); });
    optPanel.addEventListener('click', (e) => {
      const weightBtn = e.target.closest('[data-weight]');
      if (!weightBtn) return;
      const o = state.opts.trash;
      o.weight = trashKg(trashKg(o.weight) + Number(weightBtn.dataset.weight));
      const weightEl = $('#weightQty');
      if (weightEl) weightEl.textContent = o.weight + 'kg';
      const feeEl = $('#weightFee');
      if (feeEl) feeEl.textContent = won(TRASH_BASE + o.weight * TRASH_PER_KG);
      updateSummary();
    });

    $('#saveProfile').addEventListener('change', (e) => { state.saveProfile = e.target.checked; });

    // wizard nav
    $('#wizardNext').addEventListener('click', nextStep);
    $('#wizardBack').addEventListener('click', () => { clearErrors(); setStep(state.step - 1); scrollToWizardTop(); });
    $('#wizard').addEventListener('submit', (e) => { e.preventDefault(); nextStep(); });
    $('#newBookingBtn').addEventListener('click', resetBooking);

    // login
    $$('#loginModal [data-social]').forEach((btn) => btn.addEventListener('click', () => openConsent(btn.dataset.social)));
    $$('#loginModal [data-close-login]').forEach((btn) => btn.addEventListener('click', closeLogin));
    $$('#loginModal [data-back-login]').forEach((btn) => btn.addEventListener('click', () => setLoginStep('choose')));
    $$('#loginModal [data-login-direct]').forEach((btn) => btn.addEventListener('click', () => setLoginStep('direct')));
    $('#accountList').addEventListener('click', (e) => {
      const btn = e.target.closest('.account');
      if (!btn) return;
      $$('#accountList .account').forEach((a) => a.classList.toggle('is-active', a === btn));
      selectedAccount = DEMO_ACCOUNTS[loginProvider][Number(btn.dataset.account)];
    });
    $('#consentContinue').addEventListener('click', () => {
      if (!$('#consentAgree').checked) { toast('계정 정보 제공에 동의해 주세요.', 'error'); return; }
      if (!selectedAccount) { toast('계정을 선택해 주세요.', 'error'); return; }
      doLogin({ name: selectedAccount.name, mail: selectedAccount.mail, provider: loginProvider });
    });
    $('#directContinue').addEventListener('click', () => {
      const name = $('#signupName').value.trim();
      const mail = $('#signupMail').value.trim();
      const err = $('.field-error[data-error-for="signup"]');
      if (!name) { err.textContent = '이름을 입력해 주세요.'; return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err.textContent = '이메일 형식을 확인해 주세요.'; return; }
      err.textContent = '';
      doLogin({ name: name, mail: mail, provider: 'email' });
    });
    $('#signupName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#signupMail').focus(); } });
    $('#signupMail').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#directContinue').click(); } });

    // dashboard tabs & orders
    $('#orderTabs').addEventListener('click', (e) => {
      const tab = e.target.closest('.tab');
      if (!tab) return;
      state.filter = tab.dataset.filter;
      renderOrders();
    });
    $('#orderList').addEventListener('click', (e) => {
      const rev = e.target.closest('[data-review]');
      if (rev) { openReview(rev.dataset.review); return; }
      const link = e.target.closest('[data-order-detail]');
      if (link) { openOrder(link.dataset.orderDetail); return; }
      const card = e.target.closest('[data-order]');
      if (card) openOrder(card.dataset.order);
    });
    $('#orderModalBody').addEventListener('click', (e) => {
      const rev = e.target.closest('[data-review]');
      if (rev) { closeOrder(); openReview(rev.dataset.review); return; }
      if (e.target.closest('[data-close-order]')) closeOrder();
    });
    $('#orderModal').addEventListener('click', (e) => { if (e.target.id === 'orderModal') closeOrder(); });
    $$('[data-open-dashboard]').forEach((b) => b.addEventListener('click', showDashboard));
    $$('[data-back-home]').forEach((b) => b.addEventListener('click', () => { showHome(); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
    $('#logoutBtn').addEventListener('click', logout);

    // profile edit
    $('#profileEditBtn').addEventListener('click', () => {
      const form = $('#profileEdit');
      form.hidden = !form.hidden;
      $('#profileBody').hidden = !form.hidden;
    });
    $('#profileEditCancel').addEventListener('click', () => {
      $('#profileEdit').hidden = true;
      $('#profileBody').hidden = false;
    });
    $('#profileEdit').addEventListener('submit', (e) => {
      e.preventDefault();
      profile.set({
        district: $('#editDistrict').value,
        complex: $('#editComplex').value.trim(),
        dong: $('#editDong').value.trim(),
        ho: $('#editHo').value.trim(),
        roadAddress: $('#editRoad') ? $('#editRoad').value.trim() : ((profile.get() || {}).roadAddress || ''),
        parkSpot: $('#editPark').value.trim(),
        accessNote: (profile.get() || {}).accessNote || ''
      });
      renderDashboard();
      toast('프로필 아파트 정보를 저장했습니다.');
    });

    // wallet
    $$('.charge-chip').forEach((b) => b.addEventListener('click', () => {
      if (!session.get()) { openLogin('charge'); return; }
      const v = b.dataset.charge;
      openCharge(0, null);
      if (v !== 'custom') {
        $('#chargeAmount').value = v;
        $$('#chargePresets button').forEach((p) => p.classList.toggle('is-active', p.dataset.amount === v));
        updateChargeBonus();
      } else {
        $('#chargeAmount').value = '';
      }
    }));
    $('#walletHistoryBtn').addEventListener('click', () => {
      const hist = $('#walletHistory');
      hist.hidden = !hist.hidden;
      $('#walletHistoryBtn').setAttribute('aria-expanded', String(!hist.hidden));
      if (!hist.hidden) renderWalletHistory();
    });
    $$('#chargePresets button').forEach((b) => b.addEventListener('click', () => {
      $$('#chargePresets button').forEach((x) => x.classList.remove('is-active'));
      b.classList.add('is-active');
      if (b.dataset.amount !== 'custom') {
        $('#chargeAmount').value = b.dataset.amount;
        updateChargeBonus();
      } else {
        $('#chargeAmount').focus();
      }
    }));
    $('#chargeAmount').addEventListener('input', () => {
      $$('#chargePresets button').forEach((x) => x.classList.remove('is-active'));
      updateChargeBonus();
    });
    $('#chargeSubmit').addEventListener('click', submitCharge);
    $$('#chargeMethods [data-method]').forEach((b) => b.addEventListener('click', () => setChargeMethod(b.dataset.method)));
    $$('[data-close-charge]').forEach((b) => b.addEventListener('click', closeCharge));
    $('#chargeModal').addEventListener('click', (e) => { if (e.target.id === 'chargeModal') closeCharge(); });

    // review
    $$('#reviewStars button').forEach((b) => b.addEventListener('click', () => {
      reviewStars = Number(b.dataset.star);
      renderStars();
    }));
    $$('#reviewTags button').forEach((b) => b.addEventListener('click', () => {
      const tag = b.dataset.tag;
      const idx = reviewTags.indexOf(tag);
      if (idx > -1) reviewTags.splice(idx, 1);
      else reviewTags.push(tag);
      b.classList.toggle('is-on', idx === -1);
    }));
    $('#reviewSubmit').addEventListener('click', submitReview);
    $$('[data-close-review]').forEach((b) => b.addEventListener('click', closeReview));
    $('#reviewModal').addEventListener('click', (e) => { if (e.target.id === 'reviewModal') closeReview(); });

    // partner apply
    $('#partnerApplyBack').addEventListener('click', () => showPartnerSub('landing'));
    $('#pDistricts').addEventListener('click', (e) => {
      const chip = e.target.closest('.area-chip');
      if (!chip) return;
      chip.classList.toggle('is-active');
    });
    $('#pFields').addEventListener('change', (e) => {
      const i = e.target.closest('input[data-pfield]');
      if (!i) return;
      const label = i.closest('.opt');
      if (label) label.classList.toggle('is-on', i.checked);
    });
    $('#partnerForm').addEventListener('submit', (e) => { e.preventDefault(); submitPartner(); });
    $('#partnerEditBtn').addEventListener('click', () => showPartnerSub('apply'));
    if ($('#partnerLoginBtn')) $('#partnerLoginBtn').addEventListener('click', submitPartnerLogin);
    if ($('#partnerLoginPass')) $('#partnerLoginPass').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitPartnerLogin(); } });
    if ($('#partnerLogoutBtn')) $('#partnerLogoutBtn').addEventListener('click', partnerLogout);
    $$('[data-partner-logout]').forEach((b) => b.addEventListener('click', partnerLogout));

    // partner dashboard
    $('#callTabs').addEventListener('click', (e) => {
      const tab = e.target.closest('.tab');
      if (!tab) return;
      state.callFilter = tab.dataset.callFilter;
      renderPartnerDash();
    });
    $('#callList').addEventListener('click', (e) => {
      const acc = e.target.closest('[data-accept]');
      if (acc) { acceptCall(acc.dataset.accept); return; }
      const comp = e.target.closest('[data-complete]');
      if (comp) {
        const target = orders.find(comp.dataset.complete);
        if (target && target.service === 'wash') { openWashComplete(target.id); return; }
        completeCall(comp.dataset.complete);
        return;
      }
      const det = e.target.closest('[data-order-detail]');
      if (det) openOrder(det.dataset.orderDetail);
    });
    $('#payoutBtn').addEventListener('click', requestPayout);

    // wash before / after proof
    if ($('#washPhotoModal')) {
      $$('[data-close-wash]').forEach((b) => b.addEventListener('click', closeWashComplete));
      $('#washPhotoModal').addEventListener('click', (e) => { if (e.target.id === 'washPhotoModal') closeWashComplete(); });
      if ($('#washBeforeInput')) $('#washBeforeInput').addEventListener('change', (e) => readWashImage(e.target.files[0], 'before'));
      if ($('#washAfterInput')) $('#washAfterInput').addEventListener('change', (e) => readWashImage(e.target.files[0], 'after'));
      if ($('#washSampleBtn')) $('#washSampleBtn').addEventListener('click', fillSampleWashProof);
      if ($('#washCompleteBtn')) $('#washCompleteBtn').addEventListener('click', submitWashComplete);
    }
    $('#payoutList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-payout-done]');
      if (!btn) return;
      const p = partnerStore.get();
      if (!p) return;
      const idx = Number(btn.dataset.payoutDone);
      if (p.wallet.payouts[idx]) {
        p.wallet.payouts[idx].status = '지급 완료';
        partnerStore.set(p);
        toast('체험: 지급 완료로 처리했습니다.');
        renderPartnerDash();
      }
    });

    // global close
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('#addrModal').hidden) closeAddressSearch();
      else if (!$('#orderModal').hidden) closeOrder();
      else if (!$('#reviewModal').hidden) closeReview();
      else if (!$('#chargeModal').hidden) closeCharge();
      else if (!$('#loginModal').hidden) closeLogin();
    });
    $('#loginModal').addEventListener('click', (e) => { if (e.target.id === 'loginModal') closeLogin(); });

    // reveal
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      $$('.reveal').forEach((el) => io.observe(el));
    } else {
      $$('.reveal').forEach((el) => el.classList.add('is-in'));
    }

    // PWA install
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstall = e;
      const btn = $('#installBtn');
      if (btn) btn.hidden = false;
    });
    const installBtn = $('#installBtn');
    if (installBtn) {
      installBtn.addEventListener('click', () => {
        if (!deferredInstall) { toast('브라우저 메뉴에서 "앱 설치" 또는 "홈 화면에 추가"를 선택해 주세요.'); return; }
        deferredInstall.prompt();
        deferredInstall = null;
        installBtn.hidden = true;
      });
    }
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support optional */ });
      });
    }
  }

  function updateDateHint() {
    const hint = $('#dateHint');
    if (!hint) return;
    const now = new Date();
    hint.textContent = (state.date === todayISO() && now.getHours() >= 22)
      ? '지금은 22시 이후라 오늘 밤 접수분은 내일 새벽에 진행됩니다.'
      : '밤 10시 이후 접수분은 다음 날 밤에 진행됩니다.';
  }

  function syncDateChips() {
    $$('#dateChips .chip').forEach((c) => c.classList.toggle('is-active', isoFromOffset(Number(c.dataset.dateOffset)) === state.date));
  }

  /* ---------------------------------------------------------
     Init
     --------------------------------------------------------- */
  function init() {
    seedSamples();
    renderAuth();
    wire();
    syncLocationFields();
    syncDateChips();
    updateDateHint();
    tickClock();
    setInterval(tickClock, 30000);
    setStep(1);
    renderOptions();
    updateSummary();
    renderLevel();
    renderWallet();
    renderPartnerReputationGrid();
    fillFromProfile(false);
    setStep(1);

    if (location.hash === '#dashboard' && session.get()) showDashboard();
    else if (location.hash === '#partner') setMode('partner');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
