import { apiServicesQps } from '../../api/api';
import { isPendingApproval } from '../../utils/pending-approval';
import type { ActionResult } from './onboarding-admin.services';
import { ONBOARDING_MOCK } from './onboarding.flags';

import type { LegalDocument, LegalSignature, NewLegalDocument } from './onboarding.types';

/** El mock va en su propio chunk: en producción nunca se descarga. */
const mock = async () => (await import('./onboarding.mock')).OnboardingMock;

const asArray = <T>(data: any): T[] => (Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);

/** Documentos legales versionados y su histórico de firmas (docs/onboarding-spec.md). */
export class LegalAdminServices {
  static async listDocuments(): Promise<LegalDocument[]> {
    if (ONBOARDING_MOCK) return (await mock()).listLegal();
    const { data } = await apiServicesQps.get('/admin/legal/documents');
    return asArray<LegalDocument>(data);
  }

  static async createDocument(doc: NewLegalDocument): Promise<ActionResult<LegalDocument>> {
    if (ONBOARDING_MOCK) return { pending: false, data: await (await mock()).createLegal(doc) };
    const { data } = await apiServicesQps.post('/admin/legal/documents', doc);
    return isPendingApproval(data) ? { pending: true, approval: data } : { pending: false, data };
  }

  static async activateDocument(id: string): Promise<ActionResult<LegalDocument>> {
    if (ONBOARDING_MOCK) return { pending: false, data: await (await mock()).activateLegal(id) };
    const { data } = await apiServicesQps.post(`/admin/legal/documents/${id}/activate`, {});
    return isPendingApproval(data) ? { pending: true, approval: data } : { pending: false, data };
  }

  static async listSignatures(filters: { userId?: string; applicationId?: string } = {}): Promise<LegalSignature[]> {
    if (ONBOARDING_MOCK) return (await mock()).signatures(filters);
    const params = new URLSearchParams();
    if (filters.userId) params.set('userId', filters.userId);
    if (filters.applicationId) params.set('applicationId', filters.applicationId);
    const qs = params.toString();
    const { data } = await apiServicesQps.get(`/admin/legal/signatures${qs ? `?${qs}` : ''}`);
    return asArray<LegalSignature>(data);
  }

  /** PDF firmado. El contrato dice "descarga del PDF firmado" sin ruta; se asume
   *  `GET /admin/legal/signatures/:id/pdf` (attachment). */
  static async getSignaturePdf(signatureId: string): Promise<Blob> {
    if (ONBOARDING_MOCK) return (await mock()).signaturePdf(signatureId);
    const { data } = await apiServicesQps.get(`/admin/legal/signatures/${signatureId}/pdf`, { responseType: 'blob' });
    return data as Blob;
  }
}
