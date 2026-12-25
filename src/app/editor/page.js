import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/customer-auth';
import ImageEditorClient from '@/components/ImageEditorClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Image Editor',
};

export default async function EditorPage({ searchParams }) {
  const user = await getCustomerSession();
  if (!user) {
    redirect('/login');
  }

  const sp = await searchParams;
  const defaultVehicle = sp?.vehicle === 'bike' ? 'bike' : 'car';

  return <ImageEditorClient initialUser={user} defaultVehicle={defaultVehicle} />;
}
