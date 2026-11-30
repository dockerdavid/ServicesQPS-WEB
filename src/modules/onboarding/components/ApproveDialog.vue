<script setup lang="ts">
/**
 * Aprobar: crea el usuario cleaner. La contraseña temporal llega UNA sola vez en
 * la respuesta: se muestra con botón copiar y se descarta al cerrar el diálogo.
 */
import { computed, ref, watch } from 'vue';
import { Button, Dialog, InputText, Message, Textarea } from 'primevue';
import { OnboardingAdminServices } from '../onboarding-admin.services';
import type { ApproveResult } from '../onboarding.types';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ applicationId: string; defaultUsername: string; applicantName: string; phone: string }>();
const visible = defineModel<boolean>('visible', { default: false });
const emit = defineEmits<{ (e: 'approved'): void; (e: 'pending'): void }>();

const username = ref('');
const notes = ref('');
const busy = ref(false);
const error = ref('');
const result = ref<ApproveResult | null>(null);
const copied = ref(false);

const usernameValid = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username.value.trim()));

watch(visible, (open) => {
    if (open) {
        username.value = props.defaultUsername;
        notes.value = '';
        error.value = '';
        copied.value = false;
        result.value = null;
    } else {
        // La contraseña no se guarda en ningún lado: al cerrar se pierde.
        if (result.value) emit('approved');
        result.value = null;
    }
});

const approve = async () => {
    if (!usernameValid.value || busy.value) return;
    busy.value = true;
    error.value = '';
    try {
        const res = await OnboardingAdminServices.approve(props.applicationId, {
            username: username.value.trim(),
            notes: notes.value.trim() || undefined,
        });
        if (res.pending) {
            visible.value = false;
            emit('pending');
            return;
        }
        result.value = res.data;
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo aprobar la solicitud.');
    } finally {
        busy.value = false;
    }
};

const copy = async () => {
    if (!result.value) return;
    const text = `Usuario: ${result.value.username ?? username.value}\nContraseña temporal: ${result.value.temporaryPassword}`;
    try {
        await navigator.clipboard.writeText(text);
        copied.value = true;
        setTimeout(() => (copied.value = false), 2500);
    } catch {
        copied.value = false;
    }
};
</script>

<template>
    <Dialog v-model:visible="visible" modal :closable="!busy" :header="result ? 'Cleaner aprobada' : 'Aprobar registro'"
        class="w-[95vw] sm:w-[32rem]">
        <div v-if="!result" class="flex flex-col gap-3">
            <p class="m-0 text-sm text-gray-600">
                Se creará el usuario <b>Cleaner</b> de <b>{{ applicantName }}</b> con una contraseña temporal
                (deberá cambiarla al entrar) y se le enviará un SMS a {{ phone }} con sus datos de acceso y el link de la app.
            </p>
            <label for="approve-username" class="font-semibold text-sm">Usuario (email)</label>
            <InputText id="approve-username" v-model="username" autocomplete="off" :invalid="!!username && !usernameValid" />
            <small v-if="username && !usernameValid" class="text-red-600">Debe ser un email válido.</small>
            <label for="approve-notes" class="font-semibold text-sm">Notas internas (opcional)</label>
            <Textarea id="approve-notes" v-model="notes" rows="2" auto-resize />
            <Message v-if="error" severity="error">{{ error }}</Message>
        </div>

        <div v-else class="flex flex-col gap-4">
            <Message severity="success" :closable="false">
                Usuario creado. Debe ver los videos de capacitación en la app antes de quedar activo.
            </Message>
            <div class="credentials">
                <div>
                    <div class="text-xs uppercase tracking-wide text-gray-500">Usuario</div>
                    <div class="font-semibold break-all">{{ result.username ?? username }}</div>
                </div>
                <div>
                    <div class="text-xs uppercase tracking-wide text-gray-500">Contraseña temporal</div>
                    <code class="password" data-testid="temp-password">{{ result.temporaryPassword }}</code>
                </div>
                <Button :label="copied ? 'Copiado' : 'Copiar usuario y contraseña'" :icon="copied ? 'pi pi-check' : 'pi pi-copy'"
                    :severity="copied ? 'success' : 'secondary'" outlined @click="copy" />
            </div>
            <p class="m-0 text-sm flex items-center gap-2" :class="result.smsSent === false ? 'text-red-700' : 'text-green-700'">
                <i :class="result.smsSent === false ? 'pi pi-times-circle' : 'pi pi-send'" />
                <span v-if="result.smsSent === false">No se pudo enviar el SMS: entrega los datos por otro medio.</span>
                <span v-else>SMS enviado a {{ phone }} con el usuario, la contraseña temporal y el link de descarga.</span>
            </p>
            <Message severity="warn" :closable="false">
                Esta contraseña se muestra <b>solo esta vez</b>. Si la pierdes, pide un cambio de clave desde Usuarios.
            </Message>
        </div>

        <template #footer>
            <template v-if="!result">
                <Button label="Cancelar" text severity="secondary" :disabled="busy" @click="visible = false" />
                <Button label="Aprobar y crear usuario" icon="pi pi-check" severity="success" :disabled="!usernameValid" :loading="busy" @click="approve" />
            </template>
            <Button v-else label="Listo" icon="pi pi-check" @click="visible = false" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.credentials {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1rem;
    border: 1px dashed #98a2b3;
    border-radius: 12px;
    background: #f9fafb;
}

.password {
    display: inline-block;
    margin-top: 0.15rem;
    font-family: 'IBM Plex Mono', ui-monospace, monospace;
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    user-select: all;
}
</style>
