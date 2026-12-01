import { LegalDocument } from '@/components/LegalDocument';
import { TERMS_MD } from '@/content/terms';

export default function Terms() {
  return <LegalDocument title="Terms of Service" source={TERMS_MD} />;
}
