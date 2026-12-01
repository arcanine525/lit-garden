import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import book from '../../../docs/research/vuon-van-ca-nhan.pages.dev/source/vuon-trong-trang-sach.webp';
import { PublicShell } from '../public-shell';

export const metadata: Metadata = {
  title: 'Giới thiệu · Vườn Văn',
  description: 'Vườn Văn là không gian dạy và học viết cho giáo viên và học sinh, lưu nội dung học tập trên Google Drive của giáo viên.'
};

export default function AboutPage() {
  return <PublicShell current="/about">
    <section className="app-hero" aria-labelledby="about-title">
      <div className="app-hero-content">
        <h1 id="about-title">Vườn Văn — Không gian dạy và học viết</h1>
        <p>
          Giáo viên quản lý lớp, giao bài, chấm rubric và góp ý trực tiếp; học sinh viết bài, nộp nhiều phiên bản và
          theo dõi tiến bộ theo khu vườn <strong>Mầm → Hoa → Quả</strong>.
        </p>
      </div>
      <Image className="app-hero-image" src={book} alt="Khu vườn nhỏ trên trang sách" preload
        sizes="(max-width: 760px) 100vw, 45vw"/>
    </section>

    <section className="app-panel" aria-labelledby="about-benefits">
      <h2 id="about-benefits">Lợi ích cho giáo viên và học sinh</h2>
      <ul>
        <li>
          <strong>Giáo viên:</strong> Quản lý lớp và thư viện độc lập, giao bài Markdown, chấm rubric dùng chung, góp ý
          theo đoạn không đổi bài gốc và trao đổi dưới nhận xét đã trả.
        </li>
        <li>
          <strong>Học sinh:</strong> Dùng một tài khoản cho nhiều lớp mà không cần Google; lưu nháp, nộp nhiều phiên
          bản và xem nhận xét theo từng bài.
        </li>
      </ul>
    </section>

    <section className="app-panel" aria-labelledby="about-accounts">
      <h2 id="about-accounts">Cách cấp tài khoản</h2>
      <p>
        Không tự đăng ký và không đăng nhập bằng Google. Quản trị viên cấp tài khoản giáo viên; giáo viên cấp tài khoản
        học sinh mới hoặc duyệt vào lớp bằng mã lớp. Tài khoản mới phải đổi mật khẩu tạm ở lần đầu.
      </p>
    </section>

    <section className="app-panel" aria-labelledby="about-drive">
      <h2 id="about-drive">Vì sao giáo viên kết nối Google Drive?</h2>
      <p>
        Đề bài, bài nộp, nhận xét, hội thoại, thư viện và ảnh được lưu trong thư mục <strong>Vườn Văn</strong> trên
        Drive của giáo viên, không lưu lâu dài trên máy chủ. Kết nối chỉ dành cho giáo viên với quyền{' '}
        <code>openid</code> và <code>drive.file</code>. Xem <Link href="/privacy">Quyền riêng tư</Link>,{' '}
        <Link href="/terms">Điều khoản</Link> hoặc <a href="/auth/login">Đăng nhập</a>.
      </p>
    </section>
  </PublicShell>;
}
