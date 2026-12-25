import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('creative-compositing');
export default function Page() {
  return <ServiceDetailPage slug="creative-compositing" />;
}
