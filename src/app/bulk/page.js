import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/customer-auth';
import BulkStudioClient from '@/components/BulkStudioClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Bulk Batch Studio — Consistent Dealership Processing',
};

export default async function BulkStudioPage() {
  const user = await getCustomerSession();
  if (!user) {
    redirect('/login');
  }
  return <BulkStudioClient initialUser={user} />;
}
