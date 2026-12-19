import { redirect } from 'next/navigation';
import { ADMIN_PATHS } from '@/lib/admin-paths';

export default function AdminProductNewPage() {
  redirect(ADMIN_PATHS.products);
}
