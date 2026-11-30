import { computed } from 'vue';
import { useUserStore } from '../../store/user.store';
import { isAdminPapelRole } from '../../router/role-routes';

/**
 * Permisos de pantalla del auto-registro. Solo el super admin (rol 1) decide,
 * revela datos sensibles o edita documentos/capacitación. El Admin Papel (rol 9)
 * ve todo en solo lectura (si llegara a mutar algo, el API lo deja en aprobación).
 */
export const useOnboardingRole = () => {
  const userStore = useUserStore();
  const roleId = computed(() => String(userStore.userData?.roleId ?? ''));
  const roleName = computed(() => (userStore.userData?.role?.name ?? '').toLowerCase().replace(/[-\s]+/g, '_'));
  const isReadOnly = computed(() => isAdminPapelRole(roleId.value, roleName.value));
  const canManage = computed(() => roleId.value === '1' || roleName.value === 'super_admin');
  return { isReadOnly, canManage };
};
