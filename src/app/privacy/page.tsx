import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicShell } from '../public-shell';

export const metadata: Metadata = {
  title: 'Chính sách quyền riêng tư · Vườn Văn',
  description: 'Cách Vườn Văn dùng quyền Google OAuth openid và drive.file, lưu trữ dữ liệu trên Drive, cơ sở dữ liệu, trình duyệt và quyền xem theo vai trò.'
};

export default function PrivacyPage() {
  return <PublicShell current="/privacy">
    <h1>Chính sách quyền riêng tư</h1>
    <p className="public-lead">
      Vườn Văn đăng nhập bằng tài khoản được cấp, không đăng nhập bằng Google và không yêu cầu học sinh có Google hay
      email. Google OAuth chỉ dùng cho giáo viên để lưu nội dung trên Drive riêng.
    </p>

    <section className="app-panel" aria-labelledby="privacy-oauth">
      <h2 id="privacy-oauth">1. Phạm vi Google OAuth</h2>
      <ul>
        <li>
          <code>openid</code>: đọc định danh Google ổn định để gắn đúng giáo viên và đối chiếu khi kết nối lại; không
          dùng email làm định danh.
        </li>
        <li>
          <code>https://www.googleapis.com/auth/drive.file</code>: chỉ thao tác trên thư mục <strong>Vườn Văn</strong>{' '}
          và tệp do ứng dụng tạo trong thư mục giáo viên chọn qua Google Picker; không đọc toàn bộ Drive.
        </li>
      </ul>
      <p>
        Khóa làm mới được mã hóa phía máy chủ; trình duyệt giáo viên chỉ dùng mã ngắn hạn lúc mở Picker, học sinh không
        nhận token Google.
      </p>
    </section>

    <section className="app-panel" aria-labelledby="privacy-storage">
      <h2 id="privacy-storage">2. Dữ liệu trên Drive, cơ sở dữ liệu và trình duyệt</h2>
      <ul>
        <li>
          <strong>Google Drive giáo viên:</strong> Lưu đề bài, ngữ liệu, tham chiếu, rubric bài giao, nháp đồng bộ, bài
          nộp, nháp chấm, kết quả, hội thoại, thư viện và ảnh. Máy chủ không giữ bản sao lâu dài hay chia sẻ công khai.
        </li>
        <li>
          <strong>Cơ sở dữ liệu:</strong> Lưu tài khoản, mật khẩu băm, phiên, lớp, thành viên, trạng thái bài, mã tệp
          Drive, khóa kết nối mã hóa, chia sẻ thư viện, thông báo và nhật ký quản trị (không chứa mật khẩu hay nội dung
          bài) cùng rubric mẫu.
        </li>
        <li>
          <strong>Lưu cục bộ và phiên:</strong> Cookie phiên hạn 8 giờ, hủy khi đăng xuất, đổi/đặt lại mật khẩu hoặc
          khóa tài khoản. Trình duyệt lưu nháp viết, nháp chấm và đồng hồ tập trung (không lưu token Google); hãy đăng
          xuất và xóa dữ liệu trình duyệt trên máy chung.
        </li>
      </ul>
    </section>

    <section className="app-panel" aria-labelledby="privacy-roles">
      <h2 id="privacy-roles">3. Quyền xem theo vai trò</h2>
      <ul>
        <li>
          <strong>Quản trị viên:</strong> Quản lý tài khoản, trạng thái Drive, đặt lại mật khẩu học sinh và rubric mẫu;
          không đọc bài, điểm hay nhận xét.
        </li>
        <li>
          <strong>Giáo viên:</strong> Chỉ xem lớp, bài nộp, chấm bài, hội thoại và thư viện của mình; không mở nháp học
          sinh trong ứng dụng (tệp nháp nằm trên Drive giáo viên).
        </li>
        <li>
          <strong>Học sinh:</strong> Chỉ xem bài được giao, nháp, bài nộp, kết quả hiện hành, hội thoại của mình và thư
          viện lớp; không thấy bài bạn khác hay nháp chấm. Lớp lưu trữ hoặc giáo viên bị khóa chỉ đọc; rời lớp chỉ đọc
          bài đã nộp.
        </li>
      </ul>
    </section>

    <section className="app-panel" aria-labelledby="privacy-control">
      <h2 id="privacy-control">4. Thu hồi kết nối và hỗ trợ, xóa</h2>
      <p>
        Giáo viên thu hồi quyền Vườn Văn trong Tài khoản Google bất cứ lúc nào; ứng dụng ngừng đọc/ghi nhưng không xóa
        tệp Drive. Sau khi có dữ liệu, chỉ kết nối lại cùng tài khoản Google. Xóa tài liệu thư viện chuyển tệp vào Thùng
        rác Drive.
      </p>
      <p>
        Học sinh liên hệ <strong>giáo viên phụ trách</strong>, giáo viên liên hệ <strong>quản trị viên</strong> khi cần
        hỗ trợ hoặc xử lý dữ liệu quản lý. Giáo viên tự xóa tệp trên Drive (máy chủ không có bản sao khôi phục). Xem{' '}
        <Link href="/terms">Điều khoản</Link>.
      </p>
    </section>
  </PublicShell>;
}
