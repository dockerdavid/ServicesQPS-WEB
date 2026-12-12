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

const props = defineProps<{ applicationId: string; defaultUsername: string; applicantName: string; phone: string; language?: string; detectedPlatform?: 'ios' | 'android' | null; browserPlatform?: 'ios' | 'android' | null }>();
const visible = defineModel<boolean>('visible', { default: false });
const emit = defineEmits<{ (e: 'approved'): void; (e: 'pending'): void }>();

const username = ref('');
/** Mismo texto automático que manda el API (onboarding-messages.ts), en el idioma de la cleaner. */
const defaultWelcome = () => props.language === 'en'
    ? "Welcome to the QPS family! We're happy to have you with us and wish you every success in this new stage. 💙"
    : '¡Bienvenida a la familia QPS! Nos alegra contar contigo y te deseamos mucho éxito en esta nueva etapa. 💙';
const welcome = ref('');
const notes = ref('');
const platform = ref<'ios' | 'android' | null>(null);
const phoneName = (p?: string | null) => (p === 'android' ? 'Android' : 'iPhone');
const mismatch = computed(() => !!platform.value && !!props.browserPlatform && platform.value !== props.browserPlatform);
const busy = ref(false);
const error = ref('');
const result = ref<ApproveResult | null>(null);
const copied = ref(false);

const usernameValid = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username.value.trim()));

watch(visible, (open) => {
    if (open) {
        username.value = props.defaultUsername;
        welcome.value = defaultWelcome();
        notes.value = '';
        platform.value = props.detectedPlatform ?? null;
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
    if (!usernameValid.value || !platform.value || busy.value) return;
    busy.value = true;
    error.value = '';
    try {
        const res = await OnboardingAdminServices.approve(props.applicationId, {
            username: username.value.trim(),
            notes: notes.value.trim() || undefined,
            platform: platform.value,
            welcome: welcome.value.trim(),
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
    const lines = [
        `Usuario: ${result.value.user?.username ?? username.value}`,
        `Contraseña temporal: ${result.value.temporaryPassword}`,
    ];
    if (result.value.download?.iosUrl) lines.push(`Descarga la app (iPhone): ${result.value.download.iosUrl}`);
    if (result.value.download?.androidUrl) lines.push(`Android: ${result.value.download.androidUrl}`);
    const text = lines.join('\n');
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
                (deberá cambiarla al entrar) y se le enviará un SMS a {{ phone }} con sus datos de acceso.
            </p>
            <label for="approve-username" class="font-semibold text-sm">Usuario (email)</label>
            <InputText id="approve-username" v-model="username" autocomplete="off" :invalid="!!username && !usernameValid" />
            <small v-if="username && !usernameValid" class="text-red-600">Debe ser un email válido.</small>
            <span class="font-semibold text-sm">¿Qué celular usa la cleaner?</span>
            <div class="flex gap-2">
                <Button label="iPhone" icon="pi pi-apple" :outlined="platform !== 'ios'" severity="secondary" :aria-pressed="platform === 'ios'" @click="platform = 'ios'" />
                <Button label="Android" icon="pi pi-android" :outlined="platform !== 'android'" severity="secondary" :aria-pressed="platform === 'android'" @click="platform = 'android'" />
            </div>
            <small v-if="detectedPlatform" class="text-gray-500">
                Según su registro: {{ detectedPlatform === 'android' ? 'Android' : 'iPhone' }}.
            </small>
            <Message v-if="mismatch" severity="error" :closable="false">
                <b>Ojo: llenó el registro desde un {{ phoneName(browserPlatform) }}</b>, pero está marcado {{ phoneName(platform) }}.
                Confírmalo con ella antes de aprobar: si está mal, el link que recibe no le va a servir.
            </Message>
            <Message v-if="platform === 'android'" severity="warn" :closable="false">
                <b>Falta agregarla a la cuenta de Google Play.</b> Al aprobar recibirá su usuario y clave, pero todavía no el link.
                Escálalo con el software developer.
            </Message>
            <label for="approve-welcome" class="font-semibold text-sm">Mensaje de bienvenida (le llega en el SMS)</label>
            <Textarea id="approve-welcome" v-model="welcome" rows="3" auto-resize maxlength="300" />
            <label for="approve-notes" class="font-semibold text-sm">Notas internas (la cleaner no las ve)</label>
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
                    <div class="font-semibold break-all">{{ result.user?.username ?? username }}</div>
                </div>
                <div>
                    <div class="text-xs uppercase tracking-wide text-gray-500">Contraseña temporal</div>
                    <code class="password" data-testid="temp-password">{{ result.temporaryPassword }}</code>
                </div>
                <div v-if="result.download?.iosUrl">
                    <div class="text-xs uppercase tracking-wide text-gray-500">Link de descarga (iPhone, un solo uso)</div>
                    <a :href="result.download.iosUrl" target="_blank" rel="noopener" class="break-all text-sm">{{ result.download.iosUrl }}</a>
                </div>
                <Button :label="copied ? 'Copiado' : result.download?.iosUrl ? 'Copiar usuario, contraseña y link' : 'Copiar usuario y contraseña'" :icon="copied ? 'pi pi-check' : 'pi pi-copy'"
                    :severity="copied ? 'success' : 'secondary'" outlined @click="copy" />
            </div>
            <Message v-if="result.download?.androidPending" severity="warn" :closable="false">
                <b>Usa Android: falta agregarla a Google Play.</b> Al cerrar, en la solicitud encuentras el mensaje para el
                software developer y el botón <b>Usuaria agregada</b>, que le envía el link.
            </Message>
            <p class="m-0 text-sm flex items-start gap-2 text-gray-700">
                <i class="pi pi-send mt-0.5" />
                <span>Se envía un SMS a {{ phone }} con el usuario y la contraseña temporal{{ result.download?.androidPending ? '' : ', y el link de la app' }}. Si no le llega, entrégale estos datos por otro medio.</span>
            </p>
            <Message v-if="result.download?.noCodesLeft" severity="error" :closable="false">
                <b>No quedan códigos de descarga de iPhone.</b> El SMS salió sin link de descarga: hay que pedir más códigos en Apple Business y cargarlos.
            </Message>
            <Message v-else-if="(result.download?.iosCodesRemaining ?? 99) <= 5" severity="warn" :closable="false">
                Quedan <b>{{ result.download?.iosCodesRemaining }}</b> códigos de descarga de iPhone. Pide más en Apple Business pronto.
            </Message>
            <Message severity="warn" :closable="false">
                Esta contraseña se muestra <b>solo esta vez</b>. Si la pierdes, pide un cambio de clave desde Usuarios.
            </Message>
        </div>

        <template #footer>
            <template v-if="!result">
                <Button label="Cancelar" text severity="secondary" :disabled="busy" @click="visible = false" />
                <Button label="Aprobar y crear usuario" icon="pi pi-check" severity="success" :disabled="!usernameValid || !platform" :loading="busy" @click="approve" />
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
