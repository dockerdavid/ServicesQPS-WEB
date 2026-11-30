<script setup lang="ts">
import { Tag } from 'primevue';
import { STATUS_LABELS, STATUS_SEVERITY } from '../onboarding.constants';
import type { ApplicationStatus } from '../onboarding.types';

defineProps<{ status: ApplicationStatus }>();
</script>

<template>
    <Tag :value="STATUS_LABELS[status] ?? status" :severity="(STATUS_SEVERITY[status] as any) ?? 'secondary'" />
</template>
