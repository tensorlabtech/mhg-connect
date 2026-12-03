/**
 * Thẻ Danh Thiết in sẵn (đợt thử 100 thẻ, 12/2026). Mỗi mã đã in trên một thẻ vật lý có tranh nền;
 * ảnh thẻ nằm ở /the-in-san/<mã>.webp. Không cần đổi cơ sở dữ liệu: mã nào có trong danh sách này
 * thì trang quản lý và trang kích hoạt hiện đúng thẻ khách đang cầm.
 */
export const PRINTED_CARD_DESIGNS: Record<string, string> = {
  M1: "Vườn hoa",
  M2: "Ao súng",
  M3: "Rừng dẻ",
  M4: "Những cây bách",
  M5: "Thẻ in tên, logo",
};

export type CardElement = "Kim" | "Thủy" | "Mộc" | "Hỏa" | "Thổ";

/** Hành được sinh ra: thẻ sắc X hợp mệnh X và mệnh mà X sinh ra (Kim → Thủy → Mộc → Hỏa → Thổ → Kim). */
export const ELEMENT_GENERATES: Record<CardElement, CardElement> = {
  Kim: "Thủy",
  Thủy: "Mộc",
  Mộc: "Hỏa",
  Hỏa: "Thổ",
  Thổ: "Kim",
};

export type ArtCardDesign = {
  id: string;
  name: string;
  painter: string;
  element: CardElement;
};

/**
 * Bộ 5 sắc ngũ hành (12/2026): 10 tranh Van Gogh, Monet, mỗi hành 2 tranh. Nền tranh (không chữ, không QR)
 * nằm ở /the-mau/<id>.webp, dùng cho thẻ mặc định của người chưa có thẻ in sẵn.
 */
export const ART_CARD_DESIGNS: ArtCardDesign[] = [
  {
    id: "kim-chim-ac-la",
    name: "Chim ác là",
    painter: "Monet",
    element: "Kim",
  },
  {
    id: "kim-hoa-hanh-nhan",
    name: "Hoa hạnh nhân",
    painter: "Van Gogh",
    element: "Kim",
  },
  {
    id: "thuy-dem-day-sao",
    name: "Đêm đầy sao",
    painter: "Van Gogh",
    element: "Thủy",
  },
  {
    id: "thuy-hoa-sung-xanh",
    name: "Hoa súng xanh",
    painter: "Monet",
    element: "Thủy",
  },
  {
    id: "moc-nhung-cay-bach",
    name: "Những cây bách",
    painter: "Van Gogh",
    element: "Mộc",
  },
  { id: "moc-ao-sung", name: "Ao súng", painter: "Monet", element: "Mộc" },
  {
    id: "hoa-vuon-nho-do",
    name: "Vườn nho đỏ",
    painter: "Van Gogh",
    element: "Hỏa",
  },
  {
    id: "hoa-hoang-hon-london",
    name: "Hoàng hôn London",
    painter: "Monet",
    element: "Hỏa",
  },
  {
    id: "tho-hoa-huong-duong",
    name: "Hoa hướng dương",
    painter: "Van Gogh",
    element: "Thổ",
  },
  {
    id: "tho-dong-rom-cuoi-ha",
    name: "Đống rơm cuối hạ",
    painter: "Monet",
    element: "Thổ",
  },
];

const artDesignById = new Map(ART_CARD_DESIGNS.map((d) => [d.id, d]));

/** Mẫu tranh mặc định cho một mã (cố định theo mã, không đổi giữa các lần xem). */
export function defaultArtDesign(token: string): ArtCardDesign {
  let h = 0;
  for (const ch of token) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ART_CARD_DESIGNS[h % ART_CARD_DESIGNS.length];
}

const printedCardDesignByToken: Record<string, string> = {
  "LL26-G5R2-8WZB": "M4",
  "LL26-WPLW-VHW4": "M2",
  "LL26-9AG6-LDCR": "M4",
  "LL26-G694-3C3N": "M2",
  "LL26-2ZH6-2K35": "M4",
  "LL26-T53N-DSK4": "M2",
  "LL26-PKHQ-J3AN": "M4",
  "LL26-TERD-MTBU": "M4",
  "LL26-FXJX-JWHV": "M4",
  "LL26-K7VA-UR3F": "M2",
  "LL26-D6TR-WW7C": "M4",
  "LL26-PWUM-8XZ3": "M2",
  "LL26-TLFB-7XGL": "M4",
  "LL26-ZJHW-YLSV": "M2",
  "LL26-BAUG-DP45": "M4",
  "LL26-KTCG-ZLPP": "M2",
  "LL26-VTRZ-GA7D": "M4",
  "LL26-A3BD-RPJQ": "M2",
  "LL26-76CY-Q8W2": "M4",
  "LL26-UNJW-CTFZ": "M2",
  "LL26-F4AG-EU6Y": "M4",
  "LL26-KU8Y-H85G": "M2",
  "LL26-NN3A-QQVW": "M4",
  "LL26-2J38-BF5Y": "M2",
  "LL26-V2TD-ESPA": "M4",
  "LL26-52CX-VEUM": "M2",
  "LL26-KWR2-U75P": "M4",
  "LL26-NYGG-L8L2": "M2",
  "LL26-HGLZ-R7RW": "M4",
  "LL26-A7LR-N8NN": "M2",
  "LL26-3AX8-QAYQ": "M4",
  "LL26-6QRZ-GY3A": "M2",
  "LL26-DD9C-SKUU": "M4",
  "LL26-2MQM-CH6N": "M2",
  "LL26-BZDB-NZVT": "M4",
  "LL26-TB8Y-XJPJ": "M2",
  "LL26-AGHL-ENWY": "M4",
  "LL26-3AZA-WDUH": "M4",
  "LL26-4HES-HDJH": "M4",
  "LL26-RUY5-2RFA": "M2",
  "LL26-Q6NH-2GYX": "M4",
  "LL26-ULTR-ZMHB": "M2",
  "LL26-LMP5-MF44": "M4",
  "LL26-27TR-4Z6J": "M2",
  "LL26-83TT-MQQB": "M4",
  "LL26-AV9W-5KET": "M2",
  "LL26-XDEK-F6CD": "M4",
  "LL26-FCDE-WYWL": "M2",
  "LL26-FRJ6-PH3C": "M4",
  "LL26-G8MF-QNB5": "M2",
  "LL26-YKGJ-RLMU": "M4",
  "LL26-Y7WA-EHVZ": "M2",
  "LL26-9CWN-W38L": "M4",
  "LL26-KZ2H-9QJE": "M2",
  "LL26-ATCK-YQ88": "M4",
  "LL26-UVBZ-A286": "M2",
  "LL26-28E4-XSHX": "M4",
  "LL26-ABJR-4QF2": "M2",
  "LL26-TLLU-SZEL": "M4",
  "LL26-LA5A-BANA": "M2",
  "LL26-KXBT-8EAF": "M4",
  "LL26-7V9Y-R4R5": "M2",
  "LL26-8UJH-T7S2": "M4",
  "LL26-BNM4-7MHL": "M2",
  "LL26-A7MT-AAPE": "M4",
  "LL26-KUDA-VLZ6": "M2",
  "LL26-UYAN-BQ8S": "M4",
  "LL26-BPYW-LJP3": "M2",
  "LL26-KFJE-YCGJ": "M4",
  "LL26-UKGP-ZVZ2": "M2",
  "LL26-FZ2N-7BF7": "M4",
  "LL26-FD5C-ZQ92": "M2",
  "LL26-ESCK-9W3Z": "M4",
  "LL26-552B-65C3": "M2",
  "LL26-FYWX-8M6X": "M4",
  "LL26-KZ7Q-A2XH": "M2",
  "LL26-G7ZE-F4EY": "M4",
  "LL26-SV97-3K29": "M2",
  "LL26-VZFQ-P23G": "M4",
  "LL26-9C29-UKCZ": "M2",
  "LL26-WCJH-5BEA": "M4",
  "LL26-NY5G-GNTJ": "M2",
  "LL26-E89M-LBGU": "M4",
  "LL26-5JNK-3YGB": "M2",
  "LL26-GNV5-CAUF": "M4",
  "LL26-6U3R-DRAJ": "M4",
  "LL26-LY2Z-A28E": "M4",
  "LL26-GQXV-DEYR": "M2",
  "LL26-DYJ9-5JTQ": "M4",
  "LL26-ZFQX-54BK": "M2",
  "LL26-Y47X-ZWPG": "M4",
  "LL26-PEHW-Z3RH": "M2",
  "LL26-BGMU-D3SP": "M4",
  "LL26-B4AZ-SNYR": "M2",
  "LL26-ZJBD-ZVBR": "M4",
  "LL26-C3RL-R5CY": "M2",
  "LL26-G7HT-FQSR": "M4",
  "LL26-Y6KD-RZUS": "M2",
  "LL26-V4HY-E6CJ": "M4",
  "LL26-C3QA-UR9W": "M2",
  // Lô 100 thẻ bộ 5 sắc ngũ hành (03/12/2026), mã mới hoàn toàn chưa kích hoạt.
  "LL26-HQMS-KM5F": "kim-chim-ac-la",
  "LL26-FNAB-Q5VB": "kim-hoa-hanh-nhan",
  "LL26-SWKJ-RDHZ": "thuy-dem-day-sao",
  "LL26-737V-J6WU": "thuy-hoa-sung-xanh",
  "LL26-N6F6-63TS": "moc-nhung-cay-bach",
  "LL26-T4WL-UFKY": "moc-ao-sung",
  "LL26-6YKG-Q83X": "hoa-vuon-nho-do",
  "LL26-LSS3-285L": "hoa-hoang-hon-london",
  "LL26-MRA4-V8T5": "tho-hoa-huong-duong",
  "LL26-FPA9-88BM": "tho-dong-rom-cuoi-ha",
  "LL26-KBDZ-58EZ": "kim-chim-ac-la",
  "LL26-27D7-H2RQ": "kim-hoa-hanh-nhan",
  "LL26-XMM5-T32H": "thuy-dem-day-sao",
  "LL26-X2ZH-UMSQ": "thuy-hoa-sung-xanh",
  "LL26-2GDD-6T9K": "moc-nhung-cay-bach",
  "LL26-4LX2-YE39": "moc-ao-sung",
  "LL26-RDBF-XKJ9": "hoa-vuon-nho-do",
  "LL26-XPYX-XAUA": "hoa-hoang-hon-london",
  "LL26-FMT6-AH3A": "tho-hoa-huong-duong",
  "LL26-G6WZ-CDBU": "tho-dong-rom-cuoi-ha",
  "LL26-JY6F-ZQU5": "kim-chim-ac-la",
  "LL26-BSDT-4JP4": "kim-hoa-hanh-nhan",
  "LL26-BJRN-595A": "thuy-dem-day-sao",
  "LL26-XUHD-FDPB": "thuy-hoa-sung-xanh",
  "LL26-RDXK-J68S": "moc-nhung-cay-bach",
  "LL26-KM73-CCZX": "moc-ao-sung",
  "LL26-2ZF4-RM9C": "hoa-vuon-nho-do",
  "LL26-4HP2-2TDX": "hoa-hoang-hon-london",
  "LL26-ND2T-5TT6": "tho-hoa-huong-duong",
  "LL26-BGWY-DF38": "tho-dong-rom-cuoi-ha",
  "LL26-BQ4T-PYTF": "kim-chim-ac-la",
  "LL26-WX6L-TB52": "kim-hoa-hanh-nhan",
  "LL26-3ZZ8-Y22P": "thuy-dem-day-sao",
  "LL26-AHGA-BG2P": "thuy-hoa-sung-xanh",
  "LL26-KDNV-4YCF": "moc-nhung-cay-bach",
  "LL26-5FTD-CSSJ": "moc-ao-sung",
  "LL26-DEPX-Q7SH": "hoa-vuon-nho-do",
  "LL26-WWYS-2QLV": "hoa-hoang-hon-london",
  "LL26-VYTL-HXWQ": "tho-hoa-huong-duong",
  "LL26-JWRL-AKMD": "tho-dong-rom-cuoi-ha",
  "LL26-NY4Y-8G4W": "kim-chim-ac-la",
  "LL26-RXW4-PZCU": "kim-hoa-hanh-nhan",
  "LL26-REUC-NSYJ": "thuy-dem-day-sao",
  "LL26-BKEQ-CDFX": "thuy-hoa-sung-xanh",
  "LL26-3SYF-7ZHT": "moc-nhung-cay-bach",
  "LL26-2GHR-ABYX": "moc-ao-sung",
  "LL26-G5TW-4D3F": "hoa-vuon-nho-do",
  "LL26-AAFA-M8QD": "hoa-hoang-hon-london",
  "LL26-WAEW-SPNE": "tho-hoa-huong-duong",
  "LL26-MV5D-HCZC": "tho-dong-rom-cuoi-ha",
  "LL26-PDDL-548G": "kim-chim-ac-la",
  "LL26-C9W4-YDFF": "kim-hoa-hanh-nhan",
  "LL26-KVT5-CK3K": "thuy-dem-day-sao",
  "LL26-KWJV-SPDT": "thuy-hoa-sung-xanh",
  "LL26-34MY-83XW": "moc-nhung-cay-bach",
  "LL26-JNTH-SJDM": "moc-ao-sung",
  "LL26-6YLG-M5Q8": "hoa-vuon-nho-do",
  "LL26-XEHZ-JBXY": "hoa-hoang-hon-london",
  "LL26-LLX7-2U4N": "tho-hoa-huong-duong",
  "LL26-VLTS-RVKC": "tho-dong-rom-cuoi-ha",
  "LL26-QL99-W9PL": "kim-chim-ac-la",
  "LL26-A3G5-ZJXU": "kim-hoa-hanh-nhan",
  "LL26-YAEV-2FKA": "thuy-dem-day-sao",
  "LL26-UNYB-GDMH": "thuy-hoa-sung-xanh",
  "LL26-KPDJ-JFHX": "moc-nhung-cay-bach",
  "LL26-8CW5-C7R5": "moc-ao-sung",
  "LL26-J7AY-QPVB": "hoa-vuon-nho-do",
  "LL26-7SVP-PDCA": "hoa-hoang-hon-london",
  "LL26-QFKM-QFA6": "tho-hoa-huong-duong",
  "LL26-F6BK-S8X5": "tho-dong-rom-cuoi-ha",
  "LL26-G69Q-Y5RV": "kim-chim-ac-la",
  "LL26-WG57-NKHZ": "kim-hoa-hanh-nhan",
  "LL26-AMYN-RZSW": "thuy-dem-day-sao",
  "LL26-RSND-66PD": "thuy-hoa-sung-xanh",
  "LL26-Y7VE-KRU7": "moc-nhung-cay-bach",
  "LL26-99KC-HNFR": "moc-ao-sung",
  "LL26-S3SJ-DXZU": "hoa-vuon-nho-do",
  "LL26-9RWA-RWV8": "hoa-hoang-hon-london",
  "LL26-HEA4-46TP": "tho-hoa-huong-duong",
  "LL26-USP9-N6AB": "tho-dong-rom-cuoi-ha",
  "LL26-ZDRX-4966": "kim-chim-ac-la",
  "LL26-YVVP-M7KS": "kim-hoa-hanh-nhan",
  "LL26-LD33-T7MP": "thuy-dem-day-sao",
  "LL26-CTWZ-DNCW": "thuy-hoa-sung-xanh",
  "LL26-KGAC-C24L": "moc-nhung-cay-bach",
  "LL26-2KH7-Q8TX": "moc-ao-sung",
  "LL26-F9UU-8W9B": "hoa-vuon-nho-do",
  "LL26-4HN8-ZYDY": "hoa-hoang-hon-london",
  "LL26-EB24-KS82": "tho-hoa-huong-duong",
  "LL26-QQCS-QUBV": "tho-dong-rom-cuoi-ha",
  "LL26-555K-HKQ6": "kim-chim-ac-la",
  "LL26-K3R5-86FW": "kim-hoa-hanh-nhan",
  "LL26-535M-J8KR": "thuy-dem-day-sao",
  "LL26-VQ49-JHS4": "thuy-hoa-sung-xanh",
  "LL26-EYDV-CWUG": "moc-nhung-cay-bach",
  "LL26-ALC7-G33G": "moc-ao-sung",
  "LL26-H5UK-BACK": "hoa-vuon-nho-do",
  "LL26-W3F4-JPAT": "hoa-hoang-hon-london",
  "LL26-W6T7-Z276": "tho-hoa-huong-duong",
  "LL26-5DYA-BNMG": "tho-dong-rom-cuoi-ha",
};

/** Mọi mã đã in ra thẻ vật lý (theo thứ tự lô), dùng cho sổ quản lý thẻ trên Google Sheet. */
export function listPrintedTokens(): string[] {
  return Object.keys(printedCardDesignByToken);
}

export type PrintedCard = {
  designName: string;
  imageUrl: string;
  element: CardElement | null;
};

export function getPrintedCard(token: string): PrintedCard | null {
  const design = printedCardDesignByToken[token];
  if (!design) return null;
  const art = artDesignById.get(design);
  return {
    designName: art
      ? `${art.name} (${art.painter})`
      : (PRINTED_CARD_DESIGNS[design] ?? "Thẻ in sẵn"),
    imageUrl: `/the-in-san/${encodeURIComponent(token)}.webp`,
    element: art?.element ?? null,
  };
}
