import { redirect } from 'next/navigation';
import { ADMIN_PATHS } from '@/lib/admin-paths';

export default function AdminOutfitNewPage() {
  redirect(ADMIN_PATHS.outfits);
}
