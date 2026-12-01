import Link from 'next/link';
import type { ReactNode } from 'react';
import './public-pages.css';

type PublicPath = '/about' | '/privacy' | '/terms';

const links: Array<{ href: PublicPath; label: string }> = [
  { href: '/about', label: 'Giới thiệu' },
  { href: '/privacy', label: 'Quyền riêng tư' },
  { href: '/terms', label: 'Điều khoản' }
];

export function PublicShell({ current, children }: { current: PublicPath; children: ReactNode }) {
  return <div className="public-shell">
    <a className="skip-link" href="#public-main">Đến nội dung chính</a>
    <header className="public-header">
      <div className="public-header-inner">
        <Link href="/about" className="app-brand public-brand">
          <span className="app-flower" aria-hidden="true">✿</span> Vườn Văn
        </Link>
        <div className="public-controls">
          <nav className="public-nav" aria-label="Điều hướng công khai">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={current === href ? 'page' : undefined}>{label}</Link>
            ))}
          </nav>
          <a className="app-button app-primary" href="/auth/login">Đăng nhập</a>
        </div>
      </div>
    </header>
    <main id="public-main" className="public-main" tabIndex={-1}>{children}</main>
    <footer className="app-footer public-footer">Vườn Văn · Không gian sáng tạo và kết nối</footer>
  </div>;
}
