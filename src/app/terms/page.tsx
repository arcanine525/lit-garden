import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicShell } from '../public-shell';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng · Vườn Văn',
  description: 'Phạm vi sử dụng Vườn Văn, trách nhiệm tài khoản, nội dung học tập trên Google Drive và chia sẻ trong lớp học.'
};

export default function TermsPage() {
  return <PublicShell current="/terms">
    <h1>Điều khoản sử dụng</h1>
    <p className="public-lead">
      Quy tắc về phạm vi hoạt động, tài khoản, nội dung học tập và chia sẻ trong lớp trên Vườn Văn.
    </p>

    <section className="app-panel" aria-labelledby="terms-scope">
      <h2 id="terms-scope">1. Phạm vi sử dụng</h2>
      <p>
        Vườn Văn phục vụ dạy và học viết: quản lý lớp, giao bài, viết Markdown, chấm rubric, trao đổi dưới nhận xét và
        thư viện lớp. Giáo viên vận hành lớp và Drive độc lập; học sinh dùng một tài khoản cho nhiều giáo viên. Phiên
        bản hiện tại không có AI, bản dùng thử công khai, xuất DOCX, liên kết ngoài thư viện hay đổi tài khoản Google
        sau khi có dữ liệu.
      </p>
    </section>

    <section className="app-panel" aria-labelledby="terms-account">
      <h2 id="terms-account">2. Trách nhiệm tài khoản</h2>
      <ul>
        <li>
          Tài khoản do quản trị viên hoặc giáo viên cấp, không tự đăng ký; đổi mật khẩu tạm lần đầu và không dùng chung
          tài khoản.
        </li>
        <li>
          Học sinh đã có tài khoản nhập mã lớp chờ giáo viên duyệt. Quản trị viên đặt lại mật khẩu học sinh và khóa/mở
          giáo viên.
        </li>
        <li>Đăng xuất và xóa dữ liệu trình duyệt sau khi dùng máy chung.</li>
      </ul>
    </section>

    <section className="app-panel" aria-labelledby="terms-content">
      <h2 id="terms-content">3. Nội dung và chia sẻ trong lớp</h2>
      <ul>
        <li>Người dùng chịu trách nhiệm về nội dung mình soạn và tải lên; chỉ giáo viên tải ảnh và thư viện.</li>
        <li>
          Lưu nháp không thay cho nộp bài. Đề và rubric cố định khi giao; bài đã nộp không sửa trực tiếp; nhận xét có
          phản hồi và tin đã gửi không sửa hay xóa.
        </li>
        <li>
          Giáo viên duy trì Drive liên kết và không sửa/xóa tệp bài nộp ngoài ứng dụng vì máy chủ không có bản sao khôi
          phục.
        </li>
        <li>
          Chia sẻ chỉ trong lớp được phân quyền, không công khai Internet. Tham chiếu công khai sau khi đóng bài cho học
          sinh đã nhận bài; thư viện hiển thị cho lớp đang hoạt động được chọn.
        </li>
      </ul>
    </section>

    <section className="app-panel" aria-labelledby="terms-support">
      <h2 id="terms-support">4. Hỗ trợ</h2>
      <p>
        Học sinh liên hệ <strong>giáo viên phụ trách</strong>; giáo viên liên hệ <strong>quản trị viên</strong>. Xem{' '}
        <Link href="/privacy">Quyền riêng tư</Link> và <Link href="/about">Giới thiệu</Link>.
      </p>
    </section>
  </PublicShell>;
}
