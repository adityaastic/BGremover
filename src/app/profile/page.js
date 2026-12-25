import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/customer-auth';
import ProfileClient from '@/components/ProfileClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'User Profile',
};

export default async function ProfilePage() {
  const user = await getCustomerSession();
  if (!user) {
    redirect('/login');
  }
  return <ProfileClient initialUser={user} />;
}
