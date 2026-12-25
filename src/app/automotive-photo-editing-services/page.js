import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('automotive-photo-editing-services');
export default function Page() {
  return <ServiceDetailPage slug="automotive-photo-editing-services" />;
}
