import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('fashion-and-portrait-editing');
export default function Page() {
  return <ServiceDetailPage slug="fashion-and-portrait-editing" />;
}
