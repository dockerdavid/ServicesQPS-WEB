<script setup lang="ts">
/**
 * Usuarios → editar: estado de onboarding (capacitación pendiente / activa) y
 * documentos legales firmados por el usuario, con descarga del PDF.
 */
import { onMounted, ref } from 'vue';
import { Button, Card, Column, DataTable, Tag, useToast } from 'primevue';
import { LegalAdminServices } from '../../onboarding/legal-admin.services';
import { saveBlob } from '../../onboarding/onboarding-admin.services';
import { formatDateTime } from '../../onboarding/onboarding.constants';
import type { LegalSignature, OnboardingUserStatus } from '../../onboarding/onboarding.types';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ userId: string; onboardingStatus?: OnboardingUserStatus }>();
const toast = useToast();

const signatures = ref<LegalSignature[]>([]);
const loading = ref(true);
const failed = ref(false);
const downloading = ref<string | null>(null);

onMounted(async () => {
    try {
        signatures.value = await LegalAdminServices.listSignatures({ userId: props.userId });
    } catch {
        failed.value = true;
    } finally {
        loading.value = false;
    }
});

const download = async (sig: LegalSignature) => {
    downloading.value = sig.id;
    try {
        const blob = await LegalAdminServices.getSignaturePdf(sig.id);
        saveBlob(blob, `${sig.code}_v${sig.version}_${sig.language}_${sig.fullName.replace(/\s+/g, '_')}.pdf`);
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo descargar', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        downloading.value = null;
    }
};
</script>

<template>
    <Card>
        <template #title>
            <div class="flex flex-wrap items-center gap-3">
                <span>Documentos firmados</span>
                <Tag v-if="onboardingStatus === 'training_pending'" value="Capacitación pendiente" severity="warn" icon="pi pi-video" />
                <Tag v-else-if="onboardingStatus === 'active'" value="Onboarding completo" severity="success" icon="pi pi-check" />
            </div>
        </template>
        <template #subtitle>
            <span v-if="onboardingStatus === 'training_pending'">Aprobada por auto-registro: debe terminar los videos de capacitación en la app.</span>
            <span v-else>Consentimiento y re-aceptaciones de documentos legales.</span>
        </template>
        <template #content>
            <p v-if="failed" class="text-sm text-gray-500 m-0">No se pudo cargar el historial de firmas.</p>
            <DataTable v-else :value="signatures" :loading="loading" size="small" scrollable>
                <template #empty>Este usuario no ha firmado documentos todavía.</template>
                <Column header="Documento" style="min-width: 12rem">
                    <template #body="{ data }">{{ data.code }} v{{ data.version }} · {{ data.language.toUpperCase() }}</template>
                </Column>
                <Column header="Firmado (NY)" style="min-width: 11rem">
                    <template #body="{ data }">{{ formatDateTime(data.signedAt) }}</template>
                </Column>
                <Column header="Firma" style="width: 7rem">
                    <template #body="{ data }">{{ data.method === 'typed' ? 'Escrita' : 'Dibujada' }}</template>
                </Column>
                <Column header="Origen" style="min-width: 9rem">
                    <template #body="{ data }">
                        <router-link v-if="data.applicationId" :to="{ name: 'registros-edit', params: { id: data.applicationId } }" class="hover:underline text-sm">
                            Auto-registro
                        </router-link>
                        <span v-else class="text-sm">App / re-aceptación</span>
                    </template>
                </Column>
                <Column header="" style="width: 7rem">
                    <template #body="{ data }">
                        <Button label="PDF" icon="pi pi-download" size="small" text :loading="downloading === data.id" @click="download(data)" />
                    </template>
                </Column>
            </DataTable>
        </template>
    </Card>
</template>
