<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Button, Dialog, Message, Textarea } from 'primevue';
import { OnboardingAdminServices } from '../onboarding-admin.services';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ applicationId: string; applicantName: string }>();
const visible = defineModel<boolean>('visible', { default: false });
const emit = defineEmits<{ (e: 'done', pending: boolean): void }>();

const reason = ref('');
const busy = ref(false);
const error = ref('');
const valid = computed(() => reason.value.trim().length >= 10);

watch(visible, (open) => {
    if (open) {
        reason.value = '';
        error.value = '';
    }
});

const submit = async () => {
    if (!valid.value || busy.value) return;
    busy.value = true;
    error.value = '';
    try {
        const res = await OnboardingAdminServices.reject(props.applicationId, reason.value.trim());
        visible.value = false;
        emit('done', res.pending);
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo rechazar.');
    } finally {
        busy.value = false;
    }
};
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Rechazar registro" class="w-[95vw] sm:w-[30rem]">
        <div class="flex flex-col gap-3">
            <p class="m-0 text-sm text-gray-600">
                <b>{{ applicantName }}</b> recibirá un SMS/email con el motivo. La solicitud no se puede reabrir;
                sus datos sensibles se purgan según la política de retención.
            </p>
            <label for="reject-reason" class="font-semibold text-sm">Motivo (lo verá el aspirante)</label>
            <Textarea id="reject-reason" v-model="reason" rows="4" auto-resize />
            <small v-if="reason && !valid" class="text-red-600">Explica el motivo (mínimo 10 caracteres).</small>
            <Message v-if="error" severity="error">{{ error }}</Message>
        </div>
        <template #footer>
            <Button label="Cancelar" text severity="secondary" :disabled="busy" @click="visible = false" />
            <Button label="Rechazar" icon="pi pi-times" severity="danger" :disabled="!valid" :loading="busy" @click="submit" />
        </template>
    </Dialog>
</template>
