'use client';

import {
  BellRing,
  KeyRound,
  LayoutDashboard,
  LayoutTemplate,
  Library,
  Mail,
  Package,
  ScanLine,
  Settings,
  Sparkles,
  Tags,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DecorativeIcon } from '@/components/ui/decorative-icon';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import adminStyles from './admin.module.css';
import { navBadgeLabel, navBadgeText } from './alerts/alerts-copy';
import styles from './shell/admin-sidebar.module.css';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

const ITEMS: NavItem[] = [
  { href: ADMIN_PATHS.overview, label: 'Tổng quan', icon: LayoutDashboard, exact: true },
  { href: ADMIN_PATHS.home, label: 'Trang chủ', icon: LayoutTemplate },
  { href: ADMIN_PATHS.outfits, label: 'Outfit', icon: Package },
  { href: ADMIN_PATHS.products, label: 'Sản phẩm', icon: Tags },
  { href: ADMIN_PATHS.collections, label: 'Bộ sưu tập', icon: Library },
  { href: ADMIN_PATHS.newsletter, label: 'Đăng ký nhận tin', icon: Mail },
  { href: ADMIN_PATHS.alerts, label: 'Thống kê & cảnh báo', icon: BellRing },
  { href: ADMIN_PATHS.aiImport, label: 'Nhập poster (AI)', icon: ScanLine },
  { href: ADMIN_PATHS.aiJobs, label: 'Lịch sử AI', icon: Sparkles },
  { href: ADMIN_PATHS.settings, label: 'Cài đặt', icon: Settings },
  { href: ADMIN_PATHS.users, label: 'Quản trị viên', icon: Users },
  { href: ADMIN_PATHS.importTokens, label: 'Token nhập desktop', icon: KeyRound },
];

const isActive = (item: NavItem, pathname: string) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** Same list for sidebar, rail and drawer; rail hides the text visually (CSS), never from assistive tech. */
export function AdminNav({ label = 'Quản trị', alertCount = 0 }: { label?: string; alertCount?: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={styles.nav}>
      {ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={styles.link}
          data-tip={item.label}
          aria-current={isActive(item, pathname) ? 'page' : undefined}
        >
          <DecorativeIcon icon={item.icon} />
          <span className={styles.label}>{item.label}</span>
          {item.href === ADMIN_PATHS.alerts && alertCount > 0 ? (
            <>
              <span className={styles.badge} aria-hidden="true">
                {navBadgeText(alertCount)}
              </span>
              <span className={adminStyles.srOnly}>, {navBadgeLabel(alertCount)}</span>
            </>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
