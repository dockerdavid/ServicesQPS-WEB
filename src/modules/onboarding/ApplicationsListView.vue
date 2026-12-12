<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Button, IconField, InputIcon, InputText, Message, ProgressBar, useToast } from 'primevue';
import GenericDataView from '../shared/views/GenericDataView.vue';
import ApplicationStatusTag from './components/ApplicationStatusTag.vue';
import DeleteDialog from './components/DeleteDialog.vue';
import { OnboardingAdminServices } from './onboarding-admin.services';
import {
    LANG_LABELS,
    REVIEW_SLA_HOURS,
    STATUS_FILTERS,
    STATUS_LABELS,
    applicantContact,
    applicantName,
    formatAge,
    formatDateTime,
    isOverSla,
    progressOf,
} from './onboarding.constants';
import type { ApplicationStatus } from './onboarding.types';
import { useOnboardingBadgeStore } from '../../store/onboarding-badge.store';
import { useOnboardingRole } from './useOnboardingRole';

const router = useRouter();
const badge = useOnboardingBadgeStore();
const { isReadOnly, canManage } = useOnboardingRole();
const toast = useToast();
const toDelete = ref<{ id: string; name: string; email?: string | null; status: ApplicationStatus } | null>(null);

/** `null` = todas. */
const status = ref<ApplicationStatus | null>(null);
const counts = ref<Partial<Record<ApplicationStatus, number>>>({});
const dataViewRef = ref<InstanceType<typeof GenericDataView> | null>(null);

const reloadKey = computed(() => status.value ?? 'all');

const fetchRows = (page: number, rows: number) => OnboardingAdminServices.listApplications(page, rows, status.value);
const searchRows = (word: string, page: number, rows: number) => OnboardingAdminServices.listApplications(page, rows, status.value, word);

/** Conteo por estado para los chips (una consulta liviana `take=1` por estado). */
const loadCounts = async () => {
    const entries = await Promise.all(
        STATUS_FILTERS.map(async (s) => {
            try {
                const page = await OnboardingAdminServices.listApplications(1, 1, s, undefined, true);
                return [s, page.meta.totalCount] as const;
            } catch {
                return [s, undefined] as const;
            }
        }),
    );
    counts.value = Object.fromEntries(entries);
    if (typeof counts.value.submitted === 'number') badge.submitted = counts.value.submitted;
};

const refresh = () => {
    loadCounts();
    dataViewRef.value?.reload();
};

onMounted(loadCounts);

const openDetail = (id: string) => router.push({ name: 'registros-edit', params: { id } });

const onDeleted = (userDeleted: boolean) => {
    toast.add({ severity: 'success', summary: 'Registro eliminado', detail: userDeleted ? 'También se eliminó su usuario.' : undefined, life: 4000 });
    toDelete.value = null;
    refresh();
};

const noop = async () => undefined;
</script>

<template>
    <GenericDataView
        ref="dataViewRef"
        view-title="Registros"
        route-base="registros"
        :headers="[
            { field: 'name', name: 'Aspirante', slotName: 'name' },
            { field: 'phone', name: 'Teléfono', slotName: 'phone' },
            { field: 'email', name: 'Email', slotName: 'email' },
            { field: 'language', name: 'Idioma', slotName: 'language' },
            { field: 'progress', name: 'Avance', slotName: 'progress', style: 'min-width: 8rem' },
            { field: 'status', name: 'Estado', slotName: 'status' },
            { field: 'submittedAt', name: 'Enviada', slotName: 'submittedAt' },
            { field: 'age', name: 'Espera', slotName: 'age' },
            { field: 'open', name: '', slotName: 'open' },
        ]"
        :fetch-data="fetchRows"
        :search-data="searchRows"
        :delete-data="noop"
        :lock-edit="true"
        :hide-delete="true"
        :lock-create-new="true"
        :reload-key="reloadKey"
    >
        <template #header-button>
            <div class="flex flex-col gap-3 w-full">
                <Message v-if="isReadOnly" severity="info" size="small">
                    Solo lectura: las decisiones sobre los registros las toma un super admin.
                </Message>
                <div class="status-chips" role="tablist" aria-label="Filtrar por estado">
                    <button type="button" role="tab" class="chip" :class="{ 'chip--active': status === null }"
                        :aria-selected="status === null" @click="status = null">
                        Todas
                    </button>
                    <button v-for="s in STATUS_FILTERS" :key="s" type="button" role="tab" class="chip"
                        :class="[`chip--${s}`, { 'chip--active': status === s }]" :aria-selected="status === s"
                        @click="status = s">
                        {{ STATUS_LABELS[s] }}
                        <span v-if="counts[s] !== undefined" class="chip__count">{{ counts[s] }}</span>
                    </button>
                </div>
            </div>
        </template>

        <template #header-search="{ searchWord, clearSearch, setSearchWord }">
            <div class="flex flex-wrap items-center justify-between gap-3 w-full">
                <span class="text-sm text-gray-500">
                    La meta es responder en {{ REVIEW_SLA_HOURS }} h desde el envío; en rojo las que ya pasaron.
                </span>
                <div class="flex items-center gap-2">
                    <IconField>
                        <InputIcon class="pi pi-search" />
                        <InputText :model-value="searchWord" placeholder="Nombre, teléfono o email"
                            @update:model-value="(v?: string) => setSearchWord(v ?? '')" />
                        <InputIcon v-if="searchWord" class="pi pi-times cursor-pointer text-gray-500 hover:text-black"
                            @click="clearSearch" />
                    </IconField>
                    <Button icon="pi pi-refresh" severity="secondary" outlined aria-label="Actualizar" @click="refresh" />
                </div>
            </div>
        </template>

        <template #name="{ row }">
            <a class="font-semibold text-[var(--ink-900)] hover:underline cursor-pointer" @click="openDetail(row.id)">
                {{ applicantName(row) }}
            </a>
        </template>
        <template #phone="{ row }">
            <span class="whitespace-nowrap">{{ applicantContact(row).phone || '—' }}</span>
        </template>
        <template #email="{ row }">
            <span class="text-sm">{{ applicantContact(row).email || '—' }}</span>
        </template>
        <template #language="{ row }">
            <span class="uppercase text-xs font-bold tracking-wide" :title="LANG_LABELS[row.language]">{{ row.language }}</span>
        </template>
        <template #progress="{ row }">
            <div class="flex items-center gap-2">
                <ProgressBar :value="progressOf(row)" :show-value="false" style="height: 6px; width: 5rem" />
                <span class="text-xs tabular-nums">{{ progressOf(row) }}%</span>
            </div>
        </template>
        <template #status="{ row }">
            <ApplicationStatusTag :status="row.status" />
        </template>
        <template #submittedAt="{ row }">
            <span class="text-sm whitespace-nowrap">{{ formatDateTime(row.submittedAt) }}</span>
        </template>
        <template #age="{ row }">
            <span v-if="row.submittedAt" class="age" :class="{ 'age--late': isOverSla(row.status, row.submittedAt) }"
                v-tooltip.top="isOverSla(row.status, row.submittedAt) ? `Pasó el SLA de ${REVIEW_SLA_HOURS} h` : undefined">
                <i v-if="isOverSla(row.status, row.submittedAt)" class="pi pi-exclamation-triangle" />
                {{ formatAge(row.submittedAt) }}
            </span>
            <span v-else class="text-gray-400">—</span>
        </template>
        <template #open="{ row }">
            <div class="flex items-center justify-end whitespace-nowrap">
                <Button label="Revisar" icon="pi pi-arrow-right" icon-pos="right" size="small" text @click="openDetail(row.id)" />
                <Button v-if="canManage" icon="pi pi-trash" size="small" text severity="danger" aria-label="Eliminar registro" v-tooltip.top="'Eliminar'"
                    @click="toDelete = { id: row.id, name: applicantName(row), email: applicantContact(row).email, status: row.status }" />
            </div>
        </template>
    </GenericDataView>
    <DeleteDialog :target="toDelete" @close="toDelete = null" @deleted="onDeleted" />
</template>

<style scoped lang="scss">
.status-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
}

.chip {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.35rem 0.8rem;
    border-radius: 999px;
    border: 1px solid var(--border-soft, #d0d5dd);
    background: #fff;
    color: var(--ink-700, #344054);
    font-size: 0.85rem;
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease;

    &:hover {
        border-color: #98a2b3;
    }

    &:focus-visible {
        outline: 2px solid #2563eb;
        outline-offset: 2px;
    }

    &--active {
        background: var(--ink-900, #101828);
        border-color: var(--ink-900, #101828);
        color: #fff;

        .chip__count {
            background: rgba(255, 255, 255, 0.2);
            color: #fff;
        }
    }
}

.chip__count {
    min-width: 1.3rem;
    padding: 0 0.35rem;
    border-radius: 999px;
    background: #f2f4f7;
    font-size: 0.72rem;
    font-weight: 700;
    text-align: center;
}

.chip--submitted:not(.chip--active) .chip__count {
    background: #db2777;
    color: #fff;
}

.age {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;

    &--late {
        color: #b42318;
        font-weight: 700;
        background: #fef3f2;
        border-radius: 6px;
        padding: 0.1rem 0.45rem;
    }
}
</style>
