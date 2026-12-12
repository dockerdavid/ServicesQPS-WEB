import { apiServicesQps } from '../../api/api';
import { useGlobalStateStore } from '../../store/auth.store';
import { isPendingApproval, type PendingApprovalResponse } from '../../utils/pending-approval';

import type {
  AdminApplicationDetail,
  ApplicationStatus,
  ApproveResult,
  AuditEntry,
  ChangeRequest,
  PageDto,
  RevealField,
  TrainingVideo,
} from './onboarding.types';

const emptyPage = <T>(): PageDto<T> => ({
  data: [],
  meta: { page: 1, take: 10, totalCount: 0, pageCount: 0, hasPreviousPage: false, hasNextPage: false },
});

/** El API puede devolver un arreglo o un PageDto: se normaliza a arreglo. */
const asArray = <T>(data: any): T[] => (Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);

/** Respuesta de una acción: el resultado real, o el 202 del Admin Papel (quedó en aprobación). */
export type ActionResult<T> = { pending: true; approval: PendingApprovalResponse } | { pending: false; data: T };

const wrap = <T>(data: any): ActionResult<T> =>
  isPendingApproval(data) ? { pending: true, approval: data } : { pending: false, data: data as T };

/** Descarga un Blob con un nombre de archivo (sin abrirlo en el navegador). */
export const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Endpoints de administración del auto-registro (docs/onboarding-spec.md,
 * sección "API de administración"). Todos usan el JWT del usuario vía
 * `apiServicesQps`; el interceptor ya avisa cuando el Admin Papel queda en aprobación.
 */
export class OnboardingAdminServices {
  /** `silent`: no prende el skeleton global de las tablas (conteos de los chips). */
  static async listApplications(page = 1, take = 10, status?: ApplicationStatus | null, search?: string, silent = false): Promise<PageDto<AdminApplicationDetail>> {
    const store = useGlobalStateStore();
    if (!silent) store.setIsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), take: String(take) });
      if (status) params.set('status', status);
      if (search?.trim()) params.set('search', search.trim());
      const { data } = await apiServicesQps.get<PageDto<AdminApplicationDetail>>(`/admin/onboarding/applications?${params}`);
      return data;
    } catch {
      return emptyPage();
    } finally {
      if (!silent) store.setIsLoading(false);
    }
  }

  /** Solicitudes enviadas sin tomar (badge del menú). */
  static async countSubmitted(): Promise<number> {
    const { data } = await apiServicesQps.get<PageDto<unknown>>('/admin/onboarding/applications?status=submitted&page=1&take=1');
    return Number(data?.meta?.totalCount ?? 0);
  }

  static async getApplication(id: string): Promise<AdminApplicationDetail> {
    const { data } = await apiServicesQps.get<AdminApplicationDetail>(`/admin/onboarding/applications/${id}`);
    return data;
  }

  static async reveal(id: string, field: RevealField, reason: string): Promise<ActionResult<{ field: RevealField; value: string }>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/reveal`, { field, reason });
    return wrap(data);
  }

  /** Archivo como Blob con el token (nunca como <img src> directo ni iframe). */
  static async getFile(fileId: string): Promise<Blob> {
    const { data } = await apiServicesQps.get(`/admin/onboarding/files/${fileId}`, { responseType: 'blob' });
    return data as Blob;
  }

  static async startReview(id: string): Promise<ActionResult<AdminApplicationDetail>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/start-review`, {});
    return wrap(data);
  }

  static async approve(id: string, body: { username?: string; notes?: string; platform?: 'ios' | 'android'; welcome?: string }): Promise<ActionResult<ApproveResult>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/approve`, body);
    return wrap(data);
  }

  /** Marca a una aprobada como Android, pendiente de Google Play (no envía SMS). */
  static async androidPending(id: string): Promise<ActionResult<AdminApplicationDetail>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/android-pending`, {});
    return wrap(data);
  }

  /** Ya está agregada en Google Play: le envía el link por SMS. */
  static async androidAdded(id: string, downloadUrl: string): Promise<ActionResult<AdminApplicationDetail>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/android-added`, { downloadUrl });
    return wrap(data);
  }

  /** Elimina el registro y, si nunca trabajó, también su usuario. Solo super admin. */
  static async remove(id: string): Promise<{ userDeleted: boolean }> {
    const { data } = await apiServicesQps.delete(`/admin/onboarding/applications/${id}`);
    return data;
  }

  static async reject(id: string, reason: string): Promise<ActionResult<AdminApplicationDetail>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/reject`, { reason });
    return wrap(data);
  }

  static async requestChanges(id: string, changeRequests: ChangeRequest[]): Promise<ActionResult<AdminApplicationDetail>> {
    const { data } = await apiServicesQps.post(`/admin/onboarding/applications/${id}/request-changes`, { changeRequests });
    return wrap(data);
  }

  static async getAudit(applicationId: string): Promise<AuditEntry[]> {
    const { data } = await apiServicesQps.get(`/admin/onboarding/audit?applicationId=${encodeURIComponent(applicationId)}`);
    return asArray<AuditEntry>(data);
  }

  /** Usuarios existentes con ese email/teléfono (chequeo de duplicados). Usa la
   *  búsqueda de usuarios que ya existe (`POST /users/search`). */
  static async findUsersMatching(value: string): Promise<{ id: string; name: string; email?: string; phoneNumber?: string }[]> {
    if (!value) return [];
    try {
      const { data } = await apiServicesQps.post('/users/search?page=1&take=10&status=all', { searchWord: value });
      return asArray(data);
    } catch {
      return [];
    }
  }

  static async getTraining(): Promise<TrainingVideo[]> {
    const { data } = await apiServicesQps.get('/admin/onboarding/training');
    return asArray<TrainingVideo>(data);
  }

  static async saveTraining(videos: TrainingVideo[]): Promise<ActionResult<TrainingVideo[]>> {
    // El API rechaza campos desconocidos: se manda exactamente el DTO.
    const body = videos.map((v) => ({
      key: v.key,
      title_es: v.title_es ?? '',
      title_en: v.title_en ?? '',
      videoUrl_es: (v.videoUrl_es ?? '').trim(),
      videoUrl_en: (v.videoUrl_en ?? '').trim(),
      required: Boolean(v.required),
      order: Number(v.order) || 0,
      ...(v.durationSec ? { durationSec: Math.round(Number(v.durationSec)) } : {}),
    }));
    const { data } = await apiServicesQps.put('/admin/onboarding/training', body);
    return wrap(data);
  }
}
