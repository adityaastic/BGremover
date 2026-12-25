import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('real-estate-photo-editing');
export default function Page() {
  return <ServiceDetailPage slug="real-estate-photo-editing" />;
}
