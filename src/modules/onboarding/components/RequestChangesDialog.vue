<script setup lang="ts">
/** Devolver la solicitud: el revisor marca qué pasos corregir con una nota por paso. */
import { computed, ref, watch } from 'vue';
import { Button, Checkbox, Dialog, Message, Textarea } from 'primevue';
import { OnboardingAdminServices } from '../onboarding-admin.services';
import { REVIEWABLE_STEPS, STEP_LABELS } from '../onboarding.constants';
import type { ChangeRequest, StepKey } from '../onboarding.types';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ applicationId: string; initial?: ChangeRequest[]; suggested?: StepKey[] }>();
const visible = defineModel<boolean>('visible', { default: false });
const emit = defineEmits<{ (e: 'done', pending: boolean): void }>();

const selected = ref<Record<string, boolean>>({});
const notes = ref<Record<string, string>>({});
const busy = ref(false);
const error = ref('');

watch(visible, (open) => {
    if (!open) return;
    selected.value = {};
    notes.value = {};
    error.value = '';
    for (const cr of props.initial ?? []) {
        selected.value[cr.step] = true;
        notes.value[cr.step] = cr.note;
    }
    for (const s of props.suggested ?? []) selected.value[s] = selected.value[s] ?? true;
});

const requests = computed<ChangeRequest[]>(() =>
    REVIEWABLE_STEPS.filter((s) => selected.value[s]).map((step) => ({ step, note: (notes.value[step] ?? '').trim() })),
);
const valid = computed(() => requests.value.length > 0 && requests.value.every((r) => r.note.length >= 5));

const submit = async () => {
    if (!valid.value || busy.value) return;
    busy.value = true;
    error.value = '';
    try {
        const res = await OnboardingAdminServices.requestChanges(props.applicationId, requests.value);
        visible.value = false;
        emit('done', res.pending);
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo devolver la solicitud.');
    } finally {
        busy.value = false;
    }
};
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Pedir correcciones" class="w-[95vw] sm:w-[36rem]">
        <div class="flex flex-col gap-3">
            <p class="m-0 text-sm text-gray-600">
                Marca los pasos que el aspirante debe corregir y explícale qué cambiar. Solo podrá editar esos pasos y luego reenviar.
            </p>
            <div v-for="step in REVIEWABLE_STEPS" :key="step" class="step-row" :class="{ 'step-row--on': selected[step] }">
                <div class="flex items-center gap-2">
                    <Checkbox v-model="selected[step]" :input-id="`cr-${step}`" binary />
                    <label :for="`cr-${step}`" class="font-medium cursor-pointer">{{ STEP_LABELS[step] }}</label>
                </div>
                <Textarea v-if="selected[step]" v-model="notes[step]" rows="2" auto-resize class="w-full mt-2"
                    :placeholder="`Qué debe corregir en ${STEP_LABELS[step].toLowerCase()}`" :aria-label="`Nota para ${STEP_LABELS[step]}`" />
            </div>
            <Message v-if="error" severity="error">{{ error }}</Message>
        </div>
        <template #footer>
            <span class="text-sm text-gray-500 mr-auto">{{ requests.length }} paso(s)</span>
            <Button label="Cancelar" text severity="secondary" :disabled="busy" @click="visible = false" />
            <Button label="Enviar correcciones" icon="pi pi-replay" severity="contrast" :disabled="!valid" :loading="busy" @click="submit" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.step-row {
    padding: 0.6rem 0.75rem;
    border: 1px solid #eaecf0;
    border-radius: 10px;

    &--on {
        border-color: #fdb022;
        background: #fffcf5;
    }
}
</style>
