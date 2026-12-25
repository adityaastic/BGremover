import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('clipping-path-and-background-removal');
export default function Page() {
  return <ServiceDetailPage slug="clipping-path-and-background-removal" />;
}
