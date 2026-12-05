/*
  Ba thứ tiếng cho trang kích hoạt Danh Thiết: Việt, Anh, Trung.
  Lần đầu đoán theo ngôn ngữ điện thoại (máy chủ đọc Accept-Language), khách đổi ở nút VI · EN · 中 trên cùng,
  chọn rồi thì nhớ trong cookie (máy chủ trả đúng tiếng ngay từ lần mở sau, không nháy chữ) và localStorage.
*/

export const LANGS = ["vi", "en", "zh"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "dt_lang";
export const LANG_LABEL: Record<Lang, string> = { en: "EN", vi: "VI", zh: "中" };

/** Từ cookie đã nhớ hoặc Accept-Language của máy, chọn tiếng hiển thị (mặc định tiếng Việt). */
export function pickLang(cookie: string | undefined | null, acceptLanguage: string | null | undefined): Lang {
  if (cookie && (LANGS as readonly string[]).includes(cookie)) return cookie as Lang;
  const al = (acceptLanguage ?? "").toLowerCase();
  const first = al.split(",").map((p) => p.trim().slice(0, 2));
  for (const code of first) {
    if (code === "vi") return "vi";
    if (code === "zh") return "zh";
    if (code === "en") return "en";
  }
  return "vi";
}

export function rememberLang(lang: Lang) {
  try {
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    localStorage.setItem(LANG_COOKIE, lang);
  } catch {
    // trình duyệt chặn bộ nhớ: lần sau đoán lại theo máy
  }
  document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
}

export function readLangClient(): Lang | null {
  try {
    const m = document.cookie.match(/(?:^|; )dt_lang=(vi|en|zh)/);
    if (m) return m[1] as Lang;
    const v = localStorage.getItem(LANG_COOKIE);
    if (v === "vi" || v === "en" || v === "zh") return v;
  } catch {
    // bỏ qua
  }
  return null;
}

type Step = { title: string; sub: string; badge?: string };

export type Dict = {
  langName: string;
  maker: string;
  lead: string;
  cta: string;
  login: string;
  scrollHint: string;
  lab: string;
  tiltAsk: string;
  tiltOn: string;
  cap1: [string, string];
  cap1Link: string;
  cap2: [string, string];
  cap2Card: (name: string | null, element: string) => string;
  cap3: [string, string];
  steps: { photo: Step; cover: Step; name: Step; phone: Step; birthDate: Step; account: Step; finish: Step };
  stepOf: (n: number, total: number) => string;
  optional: string;
  next: string;
  skip: string;
  skipNow: string;
  back: string;
  activate: string;
  activating: string;
  loginLine: string;
  loginLink: string;
  photoPick: string;
  photoChange: string;
  photoHint: string;
  photoCrop: string;
  coverPresets: string;
  coverUpload: string;
  coverCrop: string;
  coverHint: string;
  nameLabel: string;
  namePh: string;
  phoneLabel: string;
  birthLabel: string;
  birthHint: string;
  day: string;
  month: string;
  year: string;
  emailLabel: string;
  emailChecking: string;
  emailFree: string;
  emailTaken: string;
  passwordLabel: string;
  passwordHint: string;
  showPw: string;
  hidePw: string;
  codeLabel: string;
  codeHint: string;
  consentA: string;
  consentLink: string;
  consentB: string;
  badgesLabel: string;
  newBadge: string;
  progress: string;
  err: {
    name: string;
    phone: string;
    birthDate: string;
    email: string;
    password: string;
    activationCode: string;
    consent: string;
    check_fields: string;
    used: string;
    need_code: string;
    avatar_type: string;
    cover_type: string;
    email_exists: string;
    signup_failed: string;
  };
  crop: { title: string; zoom: string; done: string; cancel: string; hint: string };
  card: {
    header: string;
    name: string;
    phone: string;
    email: string;
    save: string;
    call: string;
    done: string;
    percent: (p: number) => string;
    photo: string;
    maker: string;
  };
  done: {
    title: (name: string) => string;
    sub: string;
    what: string;
    goPage: string;
    shareHint: string;
  };
  labUi: {
    open: string;
    close: string;
    levels: { zoom: string; name: string; note: string }[];
    nano: [string, string, string];
    broken: string;
    magnification: string;
    drop: string;
    pick: string;
    result: string;
    source: (lab: string) => string;
    seeCert: string;
    note: string;
    failed: string;
    showTitle: string;
    agents: Record<string, { label: string; type: string; value: string }>;
  };
};

const vi: Dict = {
  langName: "Tiếng Việt",
  maker: "Sản xuất bởi MHG",
  lead: "Thẻ của bạn đã sẵn sàng. Kích hoạt một lần, ai quét cũng lưu được số của bạn.",
  cta: "Kích hoạt thẻ của bạn",
  login: "Đã có tài khoản? Đăng nhập",
  scrollHint: "Hoặc vuốt lên để xem thẻ",
  lab: "Soi bề mặt thẻ ×100.000",
  tiltAsk: "Chạm vào màn hình để thẻ 3D nghiêng theo tay",
  tiltOn: "Đã bật: nghiêng máy là thẻ nghiêng theo",
  cap1: ["MHG – Tập đoàn Mai Hoa", " làm vật liệu Nano Airpurity: bảo vệ khỏi virus, vi khuẩn và nấm trên những thứ bạn chạm mỗi ngày."],
  cap1Link: "Soi bề mặt thẻ ×100.000 →",
  cap2: ["Danh Thiết", " dán lưng điện thoại. Ai mở camera quét thẻ này là thấy ngay bạn, không cần cài ứng dụng."],
  cap2Card: (name, element) => `Thẻ của bạn${name ? ` · ${name}` : ""} · sắc ${element}`,
  cap3: ["Mặt sau là hồ sơ của bạn", ": lưu danh bạ, gọi chỉ một chạm. Đang trống, mình cùng điền nhé, chưa tới một phút."],
  steps: {
    photo: { badge: "Gương mặt thân quen", sub: "Người quét nhận ra bạn ngay. Kéo, phóng to để ảnh vừa khung tròn.", title: "Thêm ảnh của bạn" },
    cover: { badge: "Phông nền riêng", sub: "Phủ kín cả thẻ: chọn một bức tranh có sẵn hoặc ảnh của bạn, rồi cắt cho vừa.", title: "Chọn ảnh nền" },
    name: { badge: "Danh chính ngôn thuận", sub: "Tên hiện to nhất trên hồ sơ của bạn.", title: "Bạn tên là gì?" },
    phone: { badge: "Một chạm là gọi", sub: "Người quét bấm một lần là lưu danh bạ hoặc gọi cho bạn.", title: "Số điện thoại của bạn" },
    birthDate: { badge: "Ngày vui đã nhớ", sub: "Chỉ bạn thấy, không hiện công khai.", title: "Ngày sinh của bạn" },
    account: { badge: "Chủ thẻ chính chủ", sub: "Để sau này bạn đăng nhập sửa thẻ, đổi ảnh, thêm Zalo, Facebook.", title: "Tạo chỗ đăng nhập" },
    finish: { sub: "Bấm một lần là thẻ sáng lên, ai quét cũng thấy hồ sơ của bạn.", title: "Sẵn sàng kích hoạt" },
  },
  stepOf: (n, t) => `Bước ${n}/${t}`,
  optional: "không bắt buộc",
  next: "Tiếp tục",
  skip: "Bỏ qua, để sau",
  skipNow: "Bỏ qua bước này",
  back: "Quay lại bước trước",
  activate: "Kích hoạt thẻ",
  activating: "Đang kích hoạt…",
  loginLine: "Đã có tài khoản?",
  loginLink: "Đăng nhập để kích hoạt",
  photoPick: "Chọn ảnh hoặc chụp ngay",
  photoChange: "Đổi ảnh khác",
  photoHint: "Ảnh rõ mặt, sáng là đẹp nhất",
  photoCrop: "Chỉnh lại khung",
  coverPresets: "Tranh có sẵn",
  coverUpload: "Ảnh của bạn",
  coverCrop: "Cắt, chỉnh ảnh nền",
  coverHint: "Ảnh nền phủ kín cả thẻ và trang hồ sơ",
  nameLabel: "Họ và tên",
  namePh: "Nguyễn Văn An",
  phoneLabel: "Số điện thoại",
  birthLabel: "Ngày sinh",
  birthHint: "Không hiện công khai",
  day: "Ngày",
  month: "Tháng",
  year: "Năm",
  emailLabel: "Email",
  emailChecking: "Đang kiểm email…",
  emailFree: "Email này dùng được",
  emailTaken: "Email này đã có tài khoản.",
  passwordLabel: "Mật khẩu",
  passwordHint: "Ít nhất 8 ký tự",
  showPw: "Hiện mật khẩu",
  hidePw: "Ẩn mật khẩu",
  codeLabel: "Mã kích hoạt",
  codeHint: "In bên trong bao bì",
  consentA: "Tôi đồng ý với ",
  consentLink: "điều khoản và chính sách",
  consentB: " của Danh Thiết.",
  badgesLabel: "Huy hiệu của bạn",
  newBadge: "Huy hiệu mới",
  progress: "Hồ sơ hoàn thiện",
  err: {
    activationCode: "Nhập mã in bên trong bao bì.",
    avatar_type: "Ảnh cần là JPG, PNG hoặc WebP, nhỏ hơn 5 MB.",
    birthDate: "Ngày sinh chưa đúng.",
    check_fields: "Kiểm tra lại các ô được đánh dấu.",
    consent: "Hãy đồng ý điều khoản để kích hoạt.",
    cover_type: "Ảnh nền cần là JPG, PNG hoặc WebP, nhỏ hơn 8 MB.",
    email: "Email chưa đúng (vd ten@gmail.com).",
    email_exists: "Email này đã có tài khoản. Đăng nhập để kích hoạt thẻ.",
    name: "Nhập họ và tên (ít nhất 2 chữ).",
    need_code: "Nhập mã kích hoạt in trong bao bì.",
    password: "Mật khẩu ít nhất 8 ký tự.",
    phone: "Số điện thoại chưa đúng (vd 0912 345 678).",
    signup_failed: "Chưa tạo được tài khoản. Thử lại sau ít phút.",
    used: "Mã thẻ này đã được kích hoạt hoặc không còn dùng được.",
  },
  crop: { cancel: "Huỷ", done: "Xong", hint: "Kéo để di chuyển, chụm hai ngón hoặc kéo thanh để phóng to", title: "Chỉnh khung ảnh", zoom: "Phóng to" },
  card: {
    call: "Gọi ngay",
    done: "Đã kích hoạt · ai quét cũng thấy",
    email: "Email",
    header: "DANH THIẾT · HỒ SƠ CỦA BẠN",
    maker: "sản xuất bởi MHG",
    name: "Tên của bạn",
    percent: (p) => `Hoàn thiện ${p}%`,
    phone: "Số điện thoại",
    photo: "+ Ảnh",
    save: "Lưu danh bạ",
  },
  done: {
    goPage: "Vào trang của tôi",
    shareHint: "Từ giờ ai quét thẻ cũng thấy hồ sơ này và lưu được số của bạn.",
    sub: "Thẻ của bạn đã sáng.",
    title: (n) => `Chúc mừng${n ? ` ${n}` : ""}!`,
    what: "Xem thẻ diệt khuẩn ra sao (3D)",
  },
  labUi: {
    agents: {
      ecoli: { label: "E. coli", type: "Vi khuẩn", value: "> 99,9999% sau 24 giờ" },
      fungi: { label: "Nấm mốc", type: "Nấm", value: "5 chủng: bảo vệ trên 90% bề mặt" },
      hcov: { label: "Virus cảm lạnh HCoV-229E", type: "Virus", value: "chống 99,99% sau 60 phút" },
      klebsiella: { label: "Klebsiella pneumoniae", type: "Vi khuẩn", value: "> 99,999% sau 24 giờ" },
      nh3: { label: "Mùi khai (amoniac)", type: "Mùi", value: "khử 99,8%" },
      salmonella: { label: "Salmonella", type: "Vi khuẩn", value: "> 99,999% sau 24 giờ" },
      staph: { label: "Tụ cầu vàng", type: "Vi khuẩn", value: "> 99,99% sau 24 giờ" },
      tma: { label: "Mùi tanh cá", type: "Mùi", value: "khử 99,6%" },
    },
    broken: "Đã phá vỡ",
    close: "Đóng kính hiển vi",
    drop: "Thả xuống bề mặt nano",
    failed: "Máy này chưa chạy được hình 3D.",
    levels: [
      { name: "Thẻ của bạn", note: "Tấm thẻ Danh Thiết dán lưng điện thoại.", zoom: "×1" },
      { name: "Sợi vải", note: "Vải không dệt Freetex: hàng nghìn sợi đan chéo, lấp lánh hạt nano.", zoom: "×1.000" },
      { name: "Bề mặt nano", note: "Hạt bạc, đồng, kẽm trên sợi vải hút mầm bệnh và phân tử mùi về, rồi phá vỡ chúng.", zoom: "×100.000" },
    ],
    magnification: "Độ phóng đại",
    nano: ["Bạc (Ag)", "Đồng (Cu)", "Kẽm (Zn)"],
    note: "Hình 3D mô phỏng minh hoạ cơ chế, không phải ảnh chụp kính hiển vi. Con số lấy từ phiếu kiểm nghiệm trong phòng thí nghiệm; hiệu quả thực tế tuỳ điều kiện sử dụng.",
    open: "Soi bề mặt thẻ ×100.000",
    pick: "Chọn vi sinh vật hoặc mùi",
    result: "KẾT QUẢ KIỂM NGHIỆM",
    seeCert: "xem phiếu gốc",
    showTitle: "Thẻ của bạn đang làm gì?",
    source: (lab) => `Vật liệu Nano Airpurity, kiểm nghiệm bởi ${lab}`,
  },
};

const en: Dict = {
  langName: "English",
  maker: "Made by MHG",
  lead: "Your card is ready. Activate it once and anyone who scans it can save your number.",
  cta: "Activate your card",
  login: "Already have an account? Log in",
  scrollHint: "Or swipe up to see the card",
  lab: "Zoom into the card ×100,000",
  tiltAsk: "Tap the screen so the 3D card tilts with your phone",
  tiltOn: "On: tilt your phone and the card follows",
  cap1: ["MHG – Mai Hoa Group", " makes Nano Airpurity material: protection against viruses, bacteria and mould on the things you touch every day."],
  cap1Link: "Zoom into the card ×100,000 →",
  cap2: ["Danh Thiết", " sticks on the back of your phone. Anyone who points a camera at it sees you instantly, no app needed."],
  cap2Card: (name, element) => `Your card${name ? ` · ${name}` : ""} · ${element} element`,
  cap3: ["The back is your profile", ": save contact or call in one tap. It is empty, let's fill it in, under a minute."],
  steps: {
    photo: { badge: "Familiar face", sub: "People recognise you at once. Drag and zoom to fit the circle.", title: "Add your photo" },
    cover: { badge: "Your own backdrop", sub: "Covers the whole card: pick one of our paintings or your own photo, then crop it.", title: "Choose a background" },
    name: { badge: "Name on the card", sub: "Your name is the biggest line on your profile.", title: "What is your name?" },
    phone: { badge: "One tap to call", sub: "Scanners save your contact or call you in one tap.", title: "Your phone number" },
    birthDate: { badge: "Birthday saved", sub: "Only you see it, never shown publicly.", title: "Your date of birth" },
    account: { badge: "Card owner", sub: "So you can log in later to edit the card, change photos, add Zalo, Facebook.", title: "Create your login" },
    finish: { sub: "One tap and your card lights up: anyone who scans it sees your profile.", title: "Ready to activate" },
  },
  stepOf: (n, t) => `Step ${n}/${t}`,
  optional: "optional",
  next: "Continue",
  skip: "Skip for now",
  skipNow: "Skip this step",
  back: "Previous step",
  activate: "Activate card",
  activating: "Activating…",
  loginLine: "Already have an account?",
  loginLink: "Log in to activate",
  photoPick: "Choose or take a photo",
  photoChange: "Choose another photo",
  photoHint: "A clear, bright face works best",
  photoCrop: "Adjust the frame",
  coverPresets: "Our paintings",
  coverUpload: "Your photo",
  coverCrop: "Crop the background",
  coverHint: "The background covers the whole card and profile page",
  nameLabel: "Full name",
  namePh: "Nguyen Van An",
  phoneLabel: "Phone number",
  birthLabel: "Date of birth",
  birthHint: "Not shown publicly",
  day: "Day",
  month: "Month",
  year: "Year",
  emailLabel: "Email",
  emailChecking: "Checking email…",
  emailFree: "This email is available",
  emailTaken: "This email already has an account.",
  passwordLabel: "Password",
  passwordHint: "At least 8 characters",
  showPw: "Show password",
  hidePw: "Hide password",
  codeLabel: "Activation code",
  codeHint: "Printed inside the packaging",
  consentA: "I agree to the ",
  consentLink: "terms and policy",
  consentB: " of Danh Thiết.",
  badgesLabel: "Your badges",
  newBadge: "New badge",
  progress: "Profile complete",
  err: {
    activationCode: "Enter the code printed inside the packaging.",
    avatar_type: "The photo must be JPG, PNG or WebP, under 5 MB.",
    birthDate: "That date of birth is not valid.",
    check_fields: "Please check the highlighted fields.",
    consent: "Please accept the terms to activate.",
    cover_type: "The background must be JPG, PNG or WebP, under 8 MB.",
    email: "That email is not valid (e.g. name@gmail.com).",
    email_exists: "This email already has an account. Log in to activate the card.",
    name: "Enter your full name (at least 2 letters).",
    need_code: "Enter the activation code printed in the packaging.",
    password: "Password must be at least 8 characters.",
    phone: "That phone number is not valid (e.g. 0912 345 678).",
    signup_failed: "Could not create the account. Please try again in a few minutes.",
    used: "This card is already activated or can no longer be used.",
  },
  crop: { cancel: "Cancel", done: "Done", hint: "Drag to move, pinch or use the slider to zoom", title: "Adjust the photo", zoom: "Zoom" },
  card: {
    call: "Call",
    done: "Activated · visible to every scan",
    email: "Email",
    header: "DANH THIẾT · YOUR PROFILE",
    maker: "made by MHG",
    name: "Your name",
    percent: (p) => `${p}% complete`,
    phone: "Phone number",
    photo: "+ Photo",
    save: "Save contact",
  },
  done: {
    goPage: "Go to my page",
    shareHint: "From now on, anyone who scans your card sees this profile and can save your number.",
    sub: "Your card is live.",
    title: (n) => `Congratulations${n ? `, ${n}` : ""}!`,
    what: "See how your card fights germs (3D)",
  },
  labUi: {
    agents: {
      ecoli: { label: "E. coli", type: "Bacteria", value: "> 99.9999% after 24 hours" },
      fungi: { label: "Mould", type: "Fungus", value: "5 strains: over 90% of the surface protected" },
      hcov: { label: "Common cold virus HCoV-229E", type: "Virus", value: "99.99% resisted after 60 minutes" },
      klebsiella: { label: "Klebsiella pneumoniae", type: "Bacteria", value: "> 99.999% after 24 hours" },
      nh3: { label: "Urine odour (ammonia)", type: "Odour", value: "99.8% removed" },
      salmonella: { label: "Salmonella", type: "Bacteria", value: "> 99.999% after 24 hours" },
      staph: { label: "Golden staph", type: "Bacteria", value: "> 99.99% after 24 hours" },
      tma: { label: "Fishy odour", type: "Odour", value: "99.6% removed" },
    },
    broken: "Broken up",
    close: "Close the microscope",
    drop: "Drop onto the nano surface",
    failed: "This device cannot run the 3D view.",
    levels: [
      { name: "Your card", note: "Your Danh Thiết card on the back of your phone.", zoom: "×1" },
      { name: "Fibres", note: "Freetex non-woven fabric: thousands of criss-crossing fibres glinting with nanoparticles.", zoom: "×1,000" },
      { name: "Nano surface", note: "Silver, copper and zinc particles on the fibres draw in germs and odour molecules, then break them up.", zoom: "×100,000" },
    ],
    magnification: "Magnification",
    nano: ["Silver (Ag)", "Copper (Cu)", "Zinc (Zn)"],
    note: "The 3D view illustrates the mechanism; it is not a microscope photo. Figures come from laboratory test reports; real-world results depend on conditions of use.",
    open: "Zoom into the card ×100,000",
    pick: "Choose a microbe or odour",
    result: "LAB RESULT",
    seeCert: "see the original report",
    showTitle: "What is your card doing?",
    source: (lab) => `Nano Airpurity material, tested by ${lab}`,
  },
};

const zh: Dict = {
  langName: "中文",
  maker: "MHG 出品",
  lead: "您的卡片已准备好。激活一次，任何人扫码都能保存您的号码。",
  cta: "激活您的卡片",
  login: "已有账号？登录",
  scrollHint: "或向上滑动查看卡片",
  lab: "放大卡面 ×100,000",
  tiltAsk: "轻触屏幕，3D 卡片随手机倾斜",
  tiltOn: "已开启：倾斜手机，卡片随之转动",
  cap1: ["MHG 梅花集团", " 生产 Nano Airpurity 纳米材料：保护您每天触碰的物品免受病毒、细菌和霉菌侵害。"],
  cap1Link: "放大卡面 ×100,000 →",
  cap2: ["Danh Thiết", " 贴在手机背面。任何人用相机扫码即可看到您，无需安装应用。"],
  cap2Card: (name, element) => `您的卡片${name ? ` · ${name}` : ""} · ${element}`,
  cap3: ["背面是您的名片主页", "：一键保存联系人或拨打电话。现在还是空的，一起填写吧，不到一分钟。"],
  steps: {
    photo: { badge: "熟悉的面孔", sub: "让扫码的人一眼认出您。拖动、放大，让照片对准圆框。", title: "添加您的照片" },
    cover: { badge: "专属背景", sub: "铺满整张卡片：选择我们的名画或您自己的照片，再裁剪合适。", title: "选择背景图" },
    name: { badge: "名正言顺", sub: "您的名字是主页上最大的一行。", title: "您叫什么名字？" },
    phone: { badge: "一键拨号", sub: "扫码的人一键即可保存联系人或给您打电话。", title: "您的电话号码" },
    birthDate: { badge: "生日已记", sub: "仅您可见，不会公开。", title: "您的出生日期" },
    account: { badge: "卡片主人", sub: "以后登录即可修改卡片、更换照片、添加 Zalo、Facebook。", title: "创建登录账号" },
    finish: { sub: "一键点亮卡片，任何人扫码都能看到您的主页。", title: "准备激活" },
  },
  stepOf: (n, t) => `第 ${n}/${t} 步`,
  optional: "可选",
  next: "继续",
  skip: "跳过，稍后再填",
  skipNow: "跳过此步",
  back: "上一步",
  activate: "激活卡片",
  activating: "正在激活…",
  loginLine: "已有账号？",
  loginLink: "登录后激活",
  photoPick: "选择或拍摄照片",
  photoChange: "换一张照片",
  photoHint: "清晰、明亮的正脸最好看",
  photoCrop: "调整取景",
  coverPresets: "现成名画",
  coverUpload: "您的照片",
  coverCrop: "裁剪背景图",
  coverHint: "背景图铺满整张卡片和主页",
  nameLabel: "姓名",
  namePh: "王小明",
  phoneLabel: "电话号码",
  birthLabel: "出生日期",
  birthHint: "不公开显示",
  day: "日",
  month: "月",
  year: "年",
  emailLabel: "邮箱",
  emailChecking: "正在检查邮箱…",
  emailFree: "此邮箱可以使用",
  emailTaken: "此邮箱已有账号。",
  passwordLabel: "密码",
  passwordHint: "至少 8 个字符",
  showPw: "显示密码",
  hidePw: "隐藏密码",
  codeLabel: "激活码",
  codeHint: "印在包装内侧",
  consentA: "我同意 Danh Thiết 的",
  consentLink: "条款与政策",
  consentB: "。",
  badgesLabel: "您的徽章",
  newBadge: "新徽章",
  progress: "主页完成度",
  err: {
    activationCode: "请输入包装内侧印的激活码。",
    avatar_type: "照片须为 JPG、PNG 或 WebP，小于 5 MB。",
    birthDate: "出生日期不正确。",
    check_fields: "请检查标记的栏目。",
    consent: "请同意条款后再激活。",
    cover_type: "背景图须为 JPG、PNG 或 WebP，小于 8 MB。",
    email: "邮箱格式不正确（例如 name@gmail.com）。",
    email_exists: "此邮箱已有账号，请登录后激活卡片。",
    name: "请输入姓名（至少 2 个字）。",
    need_code: "请输入包装内侧印的激活码。",
    password: "密码至少 8 个字符。",
    phone: "电话号码不正确（例如 0912 345 678）。",
    signup_failed: "暂时无法创建账号，请几分钟后再试。",
    used: "此卡已被激活或无法再使用。",
  },
  crop: { cancel: "取消", done: "完成", hint: "拖动移动位置，双指捏合或拖动滑块放大", title: "调整照片", zoom: "放大" },
  card: {
    call: "拨打",
    done: "已激活 · 扫码即可看到",
    email: "邮箱",
    header: "DANH THIẾT · 您的主页",
    maker: "MHG 出品",
    name: "您的名字",
    percent: (p) => `完成 ${p}%`,
    phone: "电话号码",
    photo: "+ 照片",
    save: "保存联系人",
  },
  done: {
    goPage: "进入我的主页",
    shareHint: "从现在起，任何人扫您的卡片都能看到这个主页并保存您的号码。",
    sub: "您的卡片已点亮。",
    title: (n) => `恭喜您${n ? `，${n}` : ""}！`,
    what: "您的卡片如何杀菌？3D 演示",
  },
  labUi: {
    agents: {
      ecoli: { label: "大肠杆菌", type: "细菌", value: "24 小时后 > 99.9999%" },
      fungi: { label: "霉菌", type: "真菌", value: "5 种菌株：90% 以上表面受保护" },
      hcov: { label: "感冒病毒 HCoV-229E", type: "病毒", value: "60 分钟后抑制 99.99%" },
      klebsiella: { label: "肺炎克雷伯菌", type: "细菌", value: "24 小时后 > 99.999%" },
      nh3: { label: "氨臭味", type: "气味", value: "去除 99.8%" },
      salmonella: { label: "沙门氏菌", type: "细菌", value: "24 小时后 > 99.999%" },
      staph: { label: "金黄色葡萄球菌", type: "细菌", value: "24 小时后 > 99.99%" },
      tma: { label: "鱼腥味", type: "气味", value: "去除 99.6%" },
    },
    broken: "已破坏",
    close: "关闭显微镜",
    drop: "放到纳米表面",
    failed: "此设备无法运行 3D 画面。",
    levels: [
      { name: "您的卡片", note: "贴在手机背面的 Danh Thiết 卡片。", zoom: "×1" },
      { name: "纤维", note: "Freetex 无纺布：成千上万根纤维纵横交错，纳米颗粒闪闪发光。", zoom: "×1,000" },
      { name: "纳米表面", note: "纤维上的银、铜、锌颗粒把病菌和气味分子吸附过来，再将其破坏。", zoom: "×100,000" },
    ],
    magnification: "放大倍数",
    nano: ["银 (Ag)", "铜 (Cu)", "锌 (Zn)"],
    note: "3D 图像是对作用机理的示意模拟，并非显微镜照片。数据来自实验室检测报告；实际效果视使用条件而定。",
    open: "放大卡面 ×100,000",
    pick: "选择微生物或气味",
    result: "检测结果",
    seeCert: "查看原始报告",
    showTitle: "您的卡片在做什么？",
    source: (lab) => `Nano Airpurity 材料，检测机构：${lab}`,
  },
};

export const DICT: Record<Lang, Dict> = { en, vi, zh };
