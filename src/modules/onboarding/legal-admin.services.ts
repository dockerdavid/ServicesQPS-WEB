import { apiServicesQps } from '../../api/api';
import { isPendingApproval } from '../../utils/pending-approval';
import type { ActionResult } from './onboarding-admin.services';

import type { LegalDocument, LegalSignature, NewLegalDocument } from './onboarding.types';

const asArray = <T>(data: any): T[] => (Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);

/** Documentos legales versionados y su histórico de firmas (docs/onboarding-spec.md). */
export class LegalAdminServices {
  static async listDocuments(): Promise<LegalDocument[]> {
    const { data } = await apiServicesQps.get('/admin/legal/documents');
    return asArray<LegalDocument>(data);
  }

  static async createDocument(doc: NewLegalDocument): Promise<ActionResult<LegalDocument>> {
    const { data } = await apiServicesQps.post('/admin/legal/documents', doc);
    return isPendingApproval(data) ? { pending: true, approval: data } : { pending: false, data };
  }

  static async activateDocument(id: string, requiresReacceptance?: boolean): Promise<ActionResult<LegalDocument>> {
    const body = typeof requiresReacceptance === 'boolean' ? { requiresReacceptance } : {};
    const { data } = await apiServicesQps.post(`/admin/legal/documents/${id}/activate`, body);
    return isPendingApproval(data) ? { pending: true, approval: data } : { pending: false, data };
  }

  static async listSignatures(filters: { userId?: string; applicationId?: string } = {}): Promise<LegalSignature[]> {
    const params = new URLSearchParams();
    if (filters.userId) params.set('userId', filters.userId);
    if (filters.applicationId) params.set('applicationId', filters.applicationId);
    const qs = params.toString();
    const { data } = await apiServicesQps.get(`/admin/legal/signatures${qs ? `?${qs}` : ''}`);
    return asArray<LegalSignature>(data);
  }

  /** PDF firmado (consentimiento o W-9): `GET /admin/legal/signatures/:id/download` con el JWT. */
  static async getSignaturePdf(signatureId: string): Promise<Blob> {
    const { data } = await apiServicesQps.get(`/admin/legal/signatures/${encodeURIComponent(signatureId)}/download`, { responseType: 'blob' });
    return data as Blob;
  }
}
