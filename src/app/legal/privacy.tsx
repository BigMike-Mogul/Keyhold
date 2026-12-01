import { LegalDocument } from '@/components/LegalDocument';
import { PRIVACY_MD } from '@/content/privacy';

export default function Privacy() {
  return <LegalDocument title="Privacy Policy" source={PRIVACY_MD} />;
}
