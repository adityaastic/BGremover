import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('ecommerce-image-editing');
export default function Page() {
  return <ServiceDetailPage slug="ecommerce-image-editing" />;
}
