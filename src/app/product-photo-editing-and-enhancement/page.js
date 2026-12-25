import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('product-photo-editing-and-enhancement');
export default function Page() {
  return <ServiceDetailPage slug="product-photo-editing-and-enhancement" />;
}
