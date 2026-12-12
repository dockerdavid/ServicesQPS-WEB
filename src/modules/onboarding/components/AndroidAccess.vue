<script setup lang="ts">
/**
 * Cleaner aprobada con Android: hay que agregarla a Google Play antes de que
 * pueda descargar la app. El admin se lo pasa al software developer por WhatsApp
 * y, cuando confirma, marca "Usuaria agregada" y el sistema le envía el link.
 */
import { computed, ref, watch } from 'vue';
import { Button, InputText, Message } from 'primevue';
import { OnboardingAdminServices } from '../onboarding-admin.services';
import type { AdminApplicationDetail } from '../onboarding.types';
import { formatDateTime } from '../onboarding.constants';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ app: AdminApplicationDetail; name: string; email: string; phone: string; canManage: boolean }>();
const emit = defineEmits<{ (e: 'done', pending: boolean, message: string): void }>();

const url = ref('');
const busy = ref(false);
const copied = ref(false);
const error = ref('');
watch(() => props.app, (a) => (url.value = a.androidDownloadUrl ?? ''), { immediate: true });

const confirming = ref(false);
const mismatch = computed(() => props.app.browserPlatform === 'android' && !props.app.androidAccess);
const urlValid = computed(() => /^https:\/\/play\.google\.com\/\S+$/.test(url.value.trim()));
const escalation = computed(() => `QPS: agregar cleaner de Android a Google Play.\nNombre: ${props.name}\nCorreo: ${props.email}\nSolicitud #${props.app.id}`);

const copy = async () => {
    try {
        await navigator.clipboard.writeText(escalation.value);
        copied.value = true;
        setTimeout(() => (copied.value = false), 2500);
    } catch {
        copied.value = false;
    }
};

const run = async (action: () => Promise<{ pending: boolean }>, message: string) => {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    try {
        const res = await action();
        emit('done', res.pending, message);
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo guardar.');
    } finally {
        busy.value = false;
    }
};
const markAndroid = () => run(() => OnboardingAdminServices.androidPending(props.app.id), 'Marcada como Android');
const markAdded = () => urlValid.value && run(() => OnboardingAdminServices.androidAdded(props.app.id, url.value.trim()), 'Link de Android enviado a la cleaner');
</script>

<template>
    <Message v-if="app.androidAccess === 'pending'" severity="warn" class="mt-4">
        <div class="flex flex-col gap-3">
            <div>
                <b>Usa Android: falta agregarla a la cuenta de Google Play.</b><br />
                1. Escálalo con el software developer: envíale este mensaje por WhatsApp. El correo debe ser el de su cuenta de Google.<br />
                2. Cuando confirme que ya está, pulsa <b>Usuaria agregada</b> y le llega el link por SMS a {{ phone }}.
            </div>
            <pre class="m-0 p-3 rounded bg-white text-gray-800 text-sm whitespace-pre-wrap">{{ escalation }}</pre>
            <template v-if="canManage">
                <Button class="self-start" :label="copied ? 'Copiado' : 'Copiar mensaje'" :icon="copied ? 'pi pi-check' : 'pi pi-copy'" severity="secondary" size="small" @click="copy" />
                <label for="android-url" class="font-semibold text-sm">Link de Google Play (te lo da el software developer)</label>
                <InputText id="android-url" v-model="url" placeholder="https://play.google.com/..." :invalid="!!url && !urlValid" />
                <Button class="self-start" label="Usuaria agregada: enviar link" icon="pi pi-send" severity="success" :disabled="!urlValid" :loading="busy" @click="markAdded" />
            </template>
            <span v-if="error" class="text-red-700">{{ error }}</span>
        </div>
    </Message>
    <Message v-else-if="app.androidAccess === 'added'" severity="success" class="mt-4">
        Android: usuaria agregada y link enviado el {{ formatDateTime(app.androidAddedAt) }}.
    </Message>
    <div v-else-if="canManage" class="mt-3">
        <Message v-if="mismatch" severity="warn" class="mb-2">
            <b>{{ name }} llenó el registro desde un Android</b>, pero se aprobó como iPhone: el link que recibió no le sirve. Si usa Android, márcalo aquí.
        </Message>
        <Button v-if="!confirming" label="Cambiar a Android" icon="pi pi-android" severity="secondary" size="small" outlined @click="confirming = true" />
        <div v-else class="flex flex-wrap items-center gap-2">
            <span>¿Seguro que <b>{{ name }}</b> usa Android?</span>
            <Button label="Sí, cambiar" size="small" :loading="busy" @click="markAndroid" />
            <Button label="Cancelar" size="small" text severity="secondary" :disabled="busy" @click="confirming = false" />
        </div>
        <span v-if="error" class="text-red-700 ml-2">{{ error }}</span>
    </div>
</template>
