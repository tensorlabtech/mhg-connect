/**
 * Nội dung điều khoản và chính sách hiển thị cho khách. Đổi nội dung thì đổi luôn POLICY_DATE:
 * ngày này được lưu kèm mỗi lần khách bấm đồng ý, để biết họ đã đồng ý với bản nào.
 */
export const POLICY_DATE = "2026-11-14";

/** Câu đồng ý khi đặt hàng, lưu nguyên văn vào đơn. */
export const ORDER_CONSENT_TEXT =
  "Tôi đã đọc và đồng ý với Điều khoản sử dụng và các chính sách thanh toán, giao hàng, đổi trả. Tôi đồng ý để MaiHoa Group dùng họ tên, số điện thoại và địa chỉ này chỉ để xử lý, in, giao đơn hàng và liên hệ về đơn hàng.";

export const REGISTER_CONSENT_LABEL =
  "Tôi đã đọc và đồng ý với Điều khoản sử dụng và Chính sách bảo mật dữ liệu cá nhân.";

export type Policy = {
  sections: { heading: string; items: string[] }[];
  slug: string;
  summary: string;
  title: string;
};

export const policies: Policy[] = [
  {
    slug: "dieu-khoan",
    title: "Điều khoản sử dụng",
    summary: "Quy định khi tạo tài khoản, kích hoạt thẻ và đăng hồ sơ.",
    sections: [
      {
        heading: "Tài khoản",
        items: [
          "Mỗi tài khoản gắn với một địa chỉ email. Bạn chịu trách nhiệm giữ kín mật khẩu và mọi thao tác thực hiện bằng tài khoản của mình.",
          "Một tài khoản có thể quản lý nhiều thẻ và nhiều hồ sơ.",
        ],
      },
      {
        heading: "Thẻ, mã QR và mã kích hoạt",
        items: [
          "Mỗi thẻ có một mã QR riêng. Nếu bao bì có in mã kích hoạt thì người nhập đúng mã đó trở thành người quản lý thẻ; thẻ không kèm mã kích hoạt thì người đầu tiên tạo tài khoản từ mã QR trở thành người quản lý. Hãy kích hoạt ngay khi nhận thẻ.",
          "Hãy giữ kín mã kích hoạt cho tới khi kích hoạt xong. Nếu mất mã, liên hệ để được xác minh và cấp mã mới.",
          "Nhập sai mã kích hoạt nhiều lần liên tiếp thì thẻ bị tạm khoá trong một thời gian để chống dò mã.",
          "Sau khi kích hoạt, bất kỳ ai quét mã QR đều xem được hồ sơ bạn đã đăng mà không cần đăng nhập.",
        ],
      },
      {
        heading: "Nội dung hồ sơ",
        items: [
          "Bạn tự quyết định thông tin nào hiện trên hồ sơ và chịu trách nhiệm về tính chính xác, hợp pháp của thông tin đó.",
          "Không đăng nội dung vi phạm pháp luật, mạo danh người hoặc tổ chức khác, xâm phạm quyền của người khác, lừa đảo hoặc gây hại.",
          "Hồ sơ hoặc thẻ vi phạm có thể bị tạm khoá. Bạn sẽ được báo lý do và cách khắc phục.",
        ],
      },
      {
        heading: "Thay đổi điều khoản",
        items: [
          "Khi điều khoản thay đổi, bản mới được đăng tại trang này kèm ngày cập nhật. Thay đổi quan trọng sẽ được báo qua email của tài khoản.",
        ],
      },
    ],
  },
  {
    slug: "bao-mat",
    title: "Chính sách bảo mật dữ liệu cá nhân",
    summary: "Dữ liệu nào được thu thập, dùng vào việc gì và quyền của bạn.",
    sections: [
      {
        heading: "Dữ liệu được thu thập",
        items: [
          "Khi tạo tài khoản: email và mật khẩu. Mật khẩu được lưu ở dạng đã mã hoá một chiều, không ai đọc lại được.",
          "Khi dựng hồ sơ: những thông tin bạn tự nhập và chọn cho hiện (tên, chức danh, số điện thoại, liên kết, ảnh, logo).",
          "Khi đặt thẻ: họ tên, số điện thoại và địa chỉ nhận hàng.",
          "Khi có người quét thẻ: thời điểm quét và loại thiết bị (điện thoại hay máy tính). Không lưu danh tính người quét.",
        ],
      },
      {
        heading: "Mục đích sử dụng",
        items: [
          "Hiển thị hồ sơ theo đúng lựa chọn của bạn, xử lý và giao đơn hàng, liên hệ về đơn hàng và hỗ trợ khi bạn yêu cầu.",
          "Dữ liệu không được bán cho bên thứ ba và không dùng để quảng cáo khi chưa có sự đồng ý riêng của bạn.",
        ],
      },
      {
        heading: "Chia sẻ và lưu trữ",
        items: [
          "Thông tin đơn hàng được chuyển cho hệ thống đơn hàng của MaiHoa Group, đơn vị in và đơn vị vận chuyển, ở mức cần thiết để thu tiền, in và giao hàng.",
          "Dữ liệu được lưu trên máy chủ thuê ngoài có kiểm soát truy cập.",
        ],
      },
      {
        heading: "Quyền của bạn",
        items: [
          "Bạn có thể xem và sửa hồ sơ bất cứ lúc nào trong tài khoản, ẩn từng thông tin khỏi trang công khai.",
          "Bạn có quyền yêu cầu xem, sửa, xoá dữ liệu cá nhân hoặc rút lại sự đồng ý bằng cách liên hệ theo thông tin ở cuối trang. Một số dữ liệu về đơn hàng phải được giữ theo quy định về kế toán và thuế.",
        ],
      },
    ],
  },
  {
    slug: "thanh-toan",
    title: "Chính sách thanh toán và đặt cọc",
    summary: "Trả trước khi in; đơn lớn của tổ chức được đặt cọc.",
    sections: [
      {
        heading: "Thanh toán trước khi in",
        items: [
          "Thẻ lẻ theo mẫu có sẵn và đơn in thẻ của cá nhân: thanh toán đủ trước khi in.",
          "Đơn in theo thiết kế riêng cho nhiều người từ 50 thẻ trở lên: đặt cọc 50% để bắt đầu in, thanh toán phần còn lại trước khi giao.",
          "Thẻ in theo thiết kế riêng đặt tối thiểu 4 thẻ mỗi đơn.",
        ],
      },
      {
        heading: "Cách thanh toán",
        items: [
          "Thanh toán bằng chuyển khoản vào tài khoản của MaiHoa Group theo đúng số tiền và nội dung hiện trên trang đơn hàng. Không chuyển khoản vào tài khoản cá nhân nào.",
          "Đơn chưa có giá sẵn sẽ được báo giá trước; bạn chỉ thanh toán sau khi đã thấy tổng tiền trên trang đơn hàng.",
          "Hoá đơn được xuất theo thông tin bạn cung cấp khi có yêu cầu.",
        ],
      },
    ],
  },
  {
    slug: "giao-hang",
    title: "Chính sách giao hàng",
    summary: "Thời gian in, giao và việc kiểm hàng khi nhận.",
    sections: [
      {
        heading: "Thời gian và phí",
        items: [
          "Thời gian in và giao, cùng phí vận chuyển nếu có, được báo khi xác nhận đơn và hiện trên trang đơn hàng.",
          "Đơn được giao tới địa chỉ bạn ghi khi đặt. Muốn đổi địa chỉ, hãy liên hệ trước khi đơn chuyển sang trạng thái đang in.",
        ],
      },
      {
        heading: "Khi nhận hàng",
        items: [
          "Hãy kiểm số lượng và quét thử mã QR trên thẻ khi nhận. Nên quay video lúc mở hộp để việc đổi hàng, nếu cần, được nhanh.",
        ],
      },
    ],
  },
  {
    slug: "doi-tra",
    title: "Chính sách đổi trả và hoàn tiền",
    summary: "Trường hợp được đổi, được hoàn và cách yêu cầu.",
    sections: [
      {
        heading: "Được đổi hoặc in lại",
        items: [
          "Thẻ in sai so với thiết kế đã duyệt, mã QR không quét được, mã kích hoạt không dùng được, thẻ hỏng do vận chuyển, hoặc giao thiếu số lượng.",
          "Hãy báo trong vòng 7 ngày kể từ khi nhận hàng, kèm ảnh hoặc video.",
        ],
      },
      {
        heading: "Huỷ đơn và hoàn tiền",
        items: [
          "Bạn tự huỷ được đơn trên trang đơn hàng khi chưa thanh toán.",
          "Đơn đã thanh toán nhưng chưa in: liên hệ để huỷ và được hoàn lại số tiền đã trả.",
          "Thẻ in theo thiết kế riêng đã vào in thì không huỷ và không hoàn tiền, trừ các trường hợp được đổi nêu trên, vì thẻ không thể bán lại cho người khác.",
        ],
      },
    ],
  },
  {
    slug: "noi-dung-tai-len",
    title: "Quy định về logo và hình ảnh bạn tải lên",
    summary: "Áp dụng khi bạn đưa logo, ảnh của mình lên thẻ hoặc hồ sơ.",
    sections: [
      {
        heading: "Cam kết của bạn",
        items: [
          "Bạn cam kết có quyền sử dụng logo, nhãn hiệu, hình ảnh và nội dung mà bạn tải lên hoặc yêu cầu in.",
          "Không tải lên nội dung xâm phạm quyền sở hữu trí tuệ, mạo danh thương hiệu khác hoặc vi phạm pháp luật.",
        ],
      },
      {
        heading: "Quyền từ chối in",
        items: [
          "Đơn có nội dung vi phạm hoặc có dấu hiệu mạo danh có thể bị từ chối in. Khi đó số tiền đã trả cho đơn được hoàn lại.",
        ],
      },
    ],
  },
];

export function findPolicy(slug: string) {
  return policies.find((policy) => policy.slug === slug) ?? null;
}
