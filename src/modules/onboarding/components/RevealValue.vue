<script setup lang="ts">
/**
 * Dato sensible enmascarado con botón "Revelar": pide un motivo (queda en el
 * audit log del API), muestra el valor en claro y lo vuelve a ocultar a los 30 s.
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import { Button, Dialog, Textarea, useToast } from 'primevue';
import { OnboardingAdminServices } from '../onboarding-admin.services';
import type { RevealField } from '../onboarding.types';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const REVEAL_SECONDS = 30;

const props = defineProps<{
    applicationId: string;
    field: RevealField;
    label: string;
    masked: string;
    canReveal: boolean;
}>();

const toast = useToast();
const dialog = ref(false);
const reason = ref('');
const busy = ref(false);
const value = ref<string | null>(null);
const remaining = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

const reasonValid = computed(() => reason.value.trim().length >= 5);

const hide = () => {
    value.value = null;
    remaining.value = 0;
    if (timer) clearInterval(timer);
    timer = null;
};

const confirm = async () => {
    if (!reasonValid.value || busy.value) return;
    busy.value = true;
    try {
        const result = await OnboardingAdminServices.reveal(props.applicationId, props.field, reason.value.trim());
        dialog.value = false;
        if (result.pending) return; // Admin Papel: quedó en aprobación (el interceptor avisa).
        value.value = result.data.value;
        remaining.value = REVEAL_SECONDS;
        timer = setInterval(() => {
            remaining.value -= 1;
            if (remaining.value <= 0) hide();
        }, 1000);
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo revelar', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        busy.value = false;
    }
};

const open = () => {
    reason.value = '';
    dialog.value = true;
};

onBeforeUnmount(hide);
</script>

<template>
    <span class="reveal">
        <code class="reveal__value" :class="{ 'reveal__value--clear': value }">{{ value ?? masked }}</code>
        <template v-if="value">
            <span class="reveal__timer" :aria-label="`Se oculta en ${remaining} segundos`">
                <i class="pi pi-eye" /> {{ remaining }} s
            </span>
            <Button label="Ocultar" icon="pi pi-eye-slash" size="small" text @click="hide" />
        </template>
        <Button v-else-if="canReveal" label="Revelar" icon="pi pi-eye" size="small" text severity="warn" @click="open" />
    </span>

    <Dialog v-model:visible="dialog" modal :header="`Revelar ${label}`" class="w-[95vw] sm:w-[28rem]">
        <div class="flex flex-col gap-3">
            <p class="m-0 text-sm text-gray-600">
                Este acceso queda registrado (quién, cuándo, IP y motivo). El valor se oculta solo a los {{ REVEAL_SECONDS }} segundos.
            </p>
            <label for="reveal-reason" class="font-semibold text-sm">Motivo</label>
            <Textarea id="reveal-reason" v-model="reason" rows="3" auto-resize placeholder="Ej: comparar con la tarjeta del seguro social" />
            <small v-if="reason && !reasonValid" class="text-red-600">Escribe un motivo (mínimo 5 caracteres).</small>
        </div>
        <template #footer>
            <Button label="Cancelar" text severity="secondary" @click="dialog = false" />
            <Button label="Revelar" icon="pi pi-eye" severity="warn" :disabled="!reasonValid" :loading="busy" @click="confirm" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.reveal {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
}

.reveal__value {
    font-family: 'IBM Plex Mono', ui-monospace, monospace;
    background: #f2f4f7;
    border-radius: 6px;
    padding: 0.1rem 0.45rem;
    letter-spacing: 0.04em;

    &--clear {
        background: #fffaeb;
        outline: 1px solid #fec84b;
    }
}

.reveal__timer {
    font-size: 0.75rem;
    color: #b54708;
    font-variant-numeric: tabular-nums;
}
</style>
