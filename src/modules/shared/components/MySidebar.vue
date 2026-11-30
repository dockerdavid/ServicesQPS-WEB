<script setup lang="ts">
import ItemNav from './ItemNav.vue';
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import { useSidebarStore } from '../../../store/sidebar.store';
import { useUserStore } from '../../../store/user.store';
import type { RouteLink } from '../../../interfaces/routeLink';
import { isAdminLikeRole, resolveRoleKey } from '../../../router/role-routes';
import { useOnboardingBadgeStore } from '../../../store/onboarding-badge.store';

const adminRoutes: RouteLink[] = [
  { route: 'dashboard', icon: 'ph:house-line', label: 'dashboard' },
  { route: 'calendar', icon: 'ph:calendar-dots', label: 'calendar' },
  { route: 'kds-admin-default', icon: 'ph:kanban-duotone', label: 'KDS Admin' },
  { route: 'communities-default', icon: 'ph:fediverse-logo-duotone', label: 'communities' },
  { route: 'companies-default', icon: 'ph:briefcase-duotone', label: 'companies' },
  { route: 'costs-default', icon: 'ph:calculator-duotone', label: 'cost' },
  { route: 'recurring-costs-default', icon: 'ph:repeat-duotone', label: 'recurring costs' },
  { route: 'recurring-services-default', icon: 'ph:repeat-duotone', label: 'recurring services' },
  { route: 'extras-default', icon: 'ph:stack-plus-duotone', label: 'extras' },
  { route: 'news-default', icon: 'ph:newspaper-duotone', label: 'last news' },
  { route: 'services-default', icon: 'ph:folder-open-duotone', label: 'services' },
  { route: 'services-tracking', icon: 'ph:map-trifold-duotone', label: 'tracking map' },
  { route: 'chat', icon: 'ph:chats-circle-duotone', label: 'chat' },
  { route: 'statuses-default', icon: 'ph:faders-duotone', label: 'statuses' },
  { route: 'types-default', icon: 'ph:shapes-duotone', label: 'types' },
  { route: 'users-default', icon: 'ph:users-three-duotone', label: 'users' },
  // Auto-registro de cleaners
  { route: 'registros-default', icon: 'ph:identification-card-duotone', label: 'registros' },
  { route: 'legal-documents', icon: 'ph:scroll-duotone', label: 'documentos legales' },
  { route: 'training-settings', icon: 'ph:video-duotone', label: 'capacitación' },
]

const superAdminRoutes: RouteLink[] = [
  ...adminRoutes,
  { route: 'approvals', icon: 'ph:seal-check-duotone', label: 'solicitudes de aprobación' },
]

/** Admin Papel: mismo menú que el admin + sus solicitudes. */
const adminPapelRoutes: RouteLink[] = [
  ...adminRoutes,
  { route: 'approvals-mine', icon: 'ph:seal-question-duotone', label: 'mis solicitudes' },
]

const cleanerRoutes: RouteLink[] = [
  { route: 'services-default', icon: 'ph:folder-open-duotone', label: 'services' },
  { route: 'calendar', icon: 'ph:calendar-dots', label: 'calendar' },
]

const managerRoutes: RouteLink[] = [
  { route: 'services-default', icon: 'ph:folder-open-duotone', label: 'services' },
  { route: 'services-tracking', icon: 'ph:map-trifold-duotone', label: 'tracking map' },
]

const cheoRoutes: RouteLink[] = [
  { route: 'dashboard', icon: 'ph:house-line', label: 'dashboard' },
  { route: 'calendar', icon: 'ph:calendar-dots', label: 'calendar' },
  { route: 'costs-default', icon: 'ph:calculator-duotone', label: 'cost' },
  { route: 'recurring-costs-default', icon: 'ph:repeat-duotone', label: 'recurring costs' },
]

const vendedorRoutes: RouteLink[] = [
  { route: 'vendedor-comisiones', icon: 'ph:chart-line-up-duotone', label: 'mis comisiones' },
]

const qaRoutes: RouteLink[] = [
  { route: 'kds-qa-default', icon: 'ph:squares-four-duotone', label: 'KDS' },
  { route: 'calendar', icon: 'ph:calendar-dots', label: 'calendar' },
  { route: 'chat', icon: 'ph:chats-circle-duotone', label: 'chat' },
]



const store = useSidebarStore();
const userStore = useUserStore();
const windowWidth = ref(window.innerWidth);


/** Badge de "Registros": solicitudes enviadas que nadie ha tomado. */
const onboardingBadge = useOnboardingBadgeStore();
const isAdminLike = computed(() => isAdminLikeRole(userStore?.userData?.roleId, userStore?.userData?.role?.name));
watch(isAdminLike, (admin) => (admin ? onboardingBadge.start() : onboardingBadge.stop()), { immediate: true });
onBeforeUnmount(() => onboardingBadge.stop());

const withBadges = (list: RouteLink[]): RouteLink[] =>
  list.map((item) => (item.route === 'registros-default' ? { ...item, badge: onboardingBadge.submitted } : item));

const routes = computed(() => withBadges(baseRoutes.value));

const baseRoutes = computed(() => {
  const roleKey = resolveRoleKey(userStore?.userData?.role?.name, userStore?.userData?.roleId);

  switch (roleKey) {
    case "super_admin":
      return superAdminRoutes;
    case "admin_papel":
      return adminPapelRoutes;
    case "manager":
      return managerRoutes;
    case "cleaner":
      return cleanerRoutes;
    case "cheo":
      return cheoRoutes;
    case "qa":
      return qaRoutes;
    case "vendedor":
      return vendedorRoutes;
    case "supervisor":
      return managerRoutes;
    default:
      return [
        { route: 'services-default', icon: 'ph:folder-open-duotone', label: 'services' },
      ];
  }
});


onMounted(() => {
  store.isSidebarOpen = windowWidth.value > 992;
});

watchEffect(() => {
  if (windowWidth.value > 992) {
    store.isSidebarOpen = true;
  } else if (windowWidth.value <= 992) {
    store.isSidebarOpen = false;
  }
});

window.addEventListener('resize', () => {
  windowWidth.value = window.innerWidth;
});

</script>

<template>
  <aside class="relative" :class="['sidebar', store.isSidebarOpen ? 'sidebar--open' : 'sidebar--close']">

    <div class="flex">
      <Icon @click="store.toggleSidebar" v-if="store.isSidebarOpen" class="absolute right-5 icon-close" icon="ph:x">
      </Icon>
    </div>
    
    <ul v-if="userStore?.userData">
      <li v-for="route in routes" :key="route.route">
        <ItemNav :icon="route.icon" :label="route.label" :route="route.route" :badge="route.badge" />
      </li>
    </ul>

  </aside>
</template>


<style scoped lang="scss">
.sidebar {
  position: relative;
  z-index: 10;
  height: 100vh;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: linear-gradient(180deg, var(--surface-50) 0%, var(--surface-100) 100%);
  border-right: 1px solid var(--border-soft);
  box-shadow: var(--shadow-soft);
  overflow-x: hidden;

  img {
    height: 70px;
  }

  ul {
    margin-top: 48px;
    list-style: none;
    width: 100%;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;

    li {
      width: 100%;
    }
  }


  &--open {
    width: 14rem;
  }

  &--close {
    transition: width var(--sidebar-open-transition), transform var(--sidebar-open-transition);
    width: 4.6rem;
  }

  .icon-close {
    display: none;
    color: var(--ink-700);
  }

}


@media(max-width: 992px) {
  .sidebar {
    position: absolute;

    &--close {
      width: 5rem;
      transform: translateX(-100%);
    }

    &--open {
      width: 14rem;
      transform: translateX(0);
    }

    .icon-close {
      display: block;
    }
  }
}
</style>
