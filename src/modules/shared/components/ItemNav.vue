<template>
    <RouterLink :to="{ name: props.route }" class="sidebar-item" :style="{ '--nav-accent': accentColor }">
        <Icon :class="{ 'mr': sidebarState.isSidebarOpen }"
            :icon="props.icon ? props.icon : 'material-symbols:circle-outline'" />
        <span :class="[sidebarState.isSidebarOpen ? '' : 'none']">{{ label }}</span>
        <span v-if="props.badge" class="nav-badge" :class="{ 'nav-badge--collapsed': !sidebarState.isSidebarOpen }"
            :aria-label="`${props.badge} pendientes`">{{ props.badge > 99 ? '99+' : props.badge }}</span>
    </RouterLink>
</template>

<script setup lang="ts">
import type { RouteLink } from '../../../interfaces/routeLink';
import { useSidebarStore } from '../../../store/sidebar.store';

const sidebarState = useSidebarStore();

const props = defineProps<RouteLink>();

const accentMap: Record<string, string> = {
    'dashboard': '#2d6cdf',
    'calendar': '#6d4dd8',
    'communities-default': '#168a8a',
    'companies-default': '#1f7a6d',
    'costs-default': '#c2410c',
    'recurring-costs-default': '#b45309',
    'recurring-services-default': '#0ea5e9',
    'extras-default': '#8b5cf6',
    'news-default': '#e11d48',
    'services-default': '#2563eb',
    'chat': '#0ea5e9',
    'statuses-default': '#0f766e',
    'types-default': '#9333ea',
    'users-default': '#0ea5e9',
    'registros-default': '#db2777',
    'legal-documents': '#475569',
    'training-settings': '#7c3aed',
};

const accentColor = accentMap[props.route] ?? '#2d6cdf';

</script>

<style scoped lang="scss">
.sidebar-item {
    padding: .55rem .7rem;
    border-radius: 10px;
    display: flex;
    align-items: center;
    color: var(--ink-700);
    transition: background-color 0.2s ease, color 0.2s ease;
    position: relative;

    span {
        text-transform: capitalize;
        text-wrap: none;
    }

    .iconify {
        color: var(--ink-500);
    }

    &:hover {
        background-color: color-mix(in srgb, var(--nav-accent) 16%, transparent);
        color: var(--ink-900);
    }

    &:hover>.iconify {
        color: var(--nav-accent);
    }

    .none {
        display: none;
    }

    .nav-badge {
        margin-left: auto;
        min-width: 1.35rem;
        height: 1.35rem;
        padding: 0 0.4rem;
        border-radius: 999px;
        background: #db2777;
        color: #fff;
        font-size: 0.72rem;
        font-weight: 700;
        line-height: 1.35rem;
        text-align: center;
    }

    .nav-badge--collapsed {
        position: absolute;
        top: 0.1rem;
        right: 0.1rem;
        min-width: 1.05rem;
        height: 1.05rem;
        line-height: 1.05rem;
        font-size: 0.62rem;
        padding: 0 0.25rem;
    }

    .mr {
        margin-right: 1rem;
    }
}

.router-link-active {

    background-color: color-mix(in srgb, var(--nav-accent) 20%, transparent);
    
    span {
        color: var(--ink-900);  
    }

    .iconify {
        color: var(--nav-accent); 
    }
}

.router-link-active::before {
    content: '';
    position: absolute;
    left: -0.5rem;
    width: 4px;
    height: 70%;
    background: var(--nav-accent);
    border-radius: 999px;
    box-shadow: 0 0 10px color-mix(in srgb, var(--nav-accent) 65%, transparent);
}


</style>
