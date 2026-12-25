import ServiceDetailPage, { buildServiceMetadata } from '@/components/ServiceDetailPage';
export const dynamic = 'force-dynamic';
export const generateMetadata = () => buildServiceMetadata('apparel-image-editing');
export default function Page() {
  return <ServiceDetailPage slug="apparel-image-editing" />;
}
