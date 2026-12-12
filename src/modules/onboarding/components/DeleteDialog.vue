<script setup lang="ts">
/** Eliminar un registro (pruebas, rechazados). No se puede deshacer: hay que escribir ELIMINAR. */
import { computed, ref, watch } from 'vue';
import { Button, Dialog, InputText, Message } from 'primevue';
import { OnboardingAdminServices } from '../onboarding-admin.services';
import type { ApplicationStatus } from '../onboarding.types';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ target: { id: string; name: string; email?: string | null; status: ApplicationStatus } | null }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'deleted', userDeleted: boolean): void }>();

const word = ref('');
const busy = ref(false);
const error = ref('');
const valid = computed(() => word.value.trim().toUpperCase() === 'ELIMINAR');

watch(() => props.target, () => {
    word.value = '';
    error.value = '';
});

const submit = async () => {
    if (!props.target || !valid.value || busy.value) return;
    busy.value = true;
    error.value = '';
    try {
        const res = await OnboardingAdminServices.remove(props.target.id);
        emit('deleted', res.userDeleted);
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo eliminar.');
    } finally {
        busy.value = false;
    }
};
</script>

<template>
    <Dialog :visible="!!target" modal :closable="!busy" header="Eliminar registro" class="w-[95vw] sm:w-[30rem]" @update:visible="(v: boolean) => !v && emit('close')">
        <div v-if="target" class="flex flex-col gap-3">
            <p class="m-0">
                Vas a eliminar a <b>{{ target.name }}</b><template v-if="target.email"> ({{ target.email }})</template>, registro #{{ target.id }}.
            </p>
            <ul class="m-0 pl-5 text-sm text-gray-700">
                <li>Se borran sus datos, fotos y documentos subidos. <b>No se puede deshacer.</b></li>
                <li v-if="target.status === 'approved'">También se borra su usuario de la app. Si ya tiene servicios o mensajes, el sistema no lo permite.</li>
                <li>Podrá registrarse otra vez desde cero con el mismo teléfono y correo.</li>
                <li>Quedan guardados el historial y los documentos legales que firmó.</li>
            </ul>
            <label for="delete-word" class="font-semibold text-sm">Escribe ELIMINAR para confirmar</label>
            <InputText id="delete-word" v-model="word" autocomplete="off" @keyup.enter="submit" />
            <Message v-if="error" severity="error">{{ error }}</Message>
        </div>
        <template #footer>
            <Button label="Cancelar" text severity="secondary" :disabled="busy" @click="emit('close')" />
            <Button label="Eliminar" icon="pi pi-trash" severity="danger" :disabled="!valid" :loading="busy" @click="submit" />
        </template>
    </Dialog>
</template>
