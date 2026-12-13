<script setup lang="ts">
import { computed, ref } from "vue";
import moment from 'moment-timezone';
import { Calendar, FloatLabel, IconField, InputGroup, InputGroupAddon, InputIcon, InputText } from "primevue";
import GenericDataView from "../shared/views/GenericDataView.vue";
import { CommunitiesServices } from "./communities.services";
import ActiveStatusSelect from "../shared/components/ActiveStatusSelect.vue";
import { useStatusFilter } from "../shared/composables/useStatusFilter";

const { selectedStatus, statusParam } = useStatusFilter();

const fetchCommunities = async (page: number, rows: number) => {
    // true = incluir las desactivadas: en administracion hay que verlas para
    // poder reactivarlas.
    return await CommunitiesServices.getCommunities(page, rows, true, statusParam());
};

const deleteCommunity = async (id: string) => {
    return await CommunitiesServices.deleteCommunity(id);
};


const searchCommunity = async (searchWord: any, page: number, rows: number) => {
    return await CommunitiesServices.searchCommunity(searchWord, page, rows, statusParam())
};

const startDate = ref(moment().startOf('year').toDate());
const endDate = ref(moment().endOf('year').toDate());

const formattedStartDate = computed(() =>
    startDate.value ? moment(startDate.value).format('MM-DD-YYYY') : ''
);

const formattedEndDate = computed(() =>
    endDate.value ? moment(endDate.value).format('MM-DD-YYYY') : ''
);

const headers = [
    { field: 'communityName', name: 'Community name', style: 'width: 20%' },
    { 
        field: 'managerUser', 
        name: 'Manager/Supervisor', 
        style: 'width: 18%',
        format: (value: any, row: any) => {
            const manager = row.managerUser;
            const supervisor = row.supervisorUser;
            
            return [
                manager ? `<div class="text-blue-600 mb-1">👨‍💼 Manager: ${manager.name}</div>` : '<div class="text-gray-400">👨‍💼 Sin manager</div>',
                supervisor ? `<div class="text-green-600">👨‍💼 Supervisor: ${supervisor.name}</div>` : '<div class="text-gray-400">👨‍💼 Sin supervisor</div>'
            ].join('');
        }
    },
    { field: 'company.companyName', name: 'Company', style: 'width: 12%' },
    {
        field: 'vendorUser',
        name: 'Vendedor',
        style: 'width: 12%',
        // El nombre de la cuenta trae "(Vendedor)" al final; en una columna que
        // ya se llama Vendedor sobra, y ocupa ancho que hace falta.
        format: (_value: any, row: any) => (row.vendors ?? []).length
            ? row.vendors
                .map((v: any) => `<div class="text-blue-600">💼 ${v.name.replace(/\s*\(Vendedor\)\s*$/i, '')} ${Math.round(v.rate * 1000) / 10}%</div>`)
                .join('')
            : '<span class="text-gray-400">—</span>'
    },
    {
        field: 'isActive',
        name: 'Estado',
        style: 'width: 10%',
        format: (_value: any, row: any) => row.isActive === false
            ? '<span class="text-gray-400">⏸️ Inactiva</span>'
            : '<span class="text-green-600">✅ Activa</span>'
    },
    {
        field: 'latitude',
        name: 'Ubicación',
        style: 'width: 15%',
        // Se ve de un vistazo a que complex les falta coordenada: sin ella el
        // SMS que recibe el cleaner al aceptar sale sin mapa.
        format: (_value: any, row: any) => {
            const lat = Number(row.latitude);
            const lng = Number(row.longitude);
            const tiene = Number.isFinite(lat) && Number.isFinite(lng)
                && row.latitude !== null && row.longitude !== null
                && !(lat === 0 && lng === 0);

            if (!tiene) {
                return '<span class="text-gray-400">📍 Sin cargar</span>';
            }

            const link = `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
            return `<a href="${link}" target="_blank" rel="noopener noreferrer" class="text-blue-600">📍 Ver mapa</a>`;
        }
    }
];

</script>

<template>
    <GenericDataView 
        view-title="Communities" 
        :headers="headers" 
        :fetch-data="fetchCommunities" 
        :delete-data="deleteCommunity"
        :search-data="searchCommunity"
        :show-export-button="true"
        :export-start-date="formattedStartDate"
        :export-end-date="formattedEndDate"
        :reload-key="selectedStatus"
    >
        <template #header-search="{ searchWord, onSearch, clearSearch, setSearchWord }">
            <div class="flex flex-wrap items-center justify-between gap-3 w-full">
                <div class="flex flex-wrap items-center gap-3">
                <ActiveStatusSelect v-model="selectedStatus" />
                <IconField>
                    <InputIcon class="pi pi-search" />
                    <InputText
                        :modelValue="searchWord"
                        @update:modelValue="(value) => setSearchWord(value ?? '')"
                        placeholder="Search"
                    />
                    <InputIcon v-if="searchWord" class="pi pi-times cursor-pointer text-gray-500 hover:text-black"
                        @click="clearSearch" />
                </IconField>
                </div>
                <div class="flex flex-wrap items-center gap-3">
                    <div class="min-w-[12rem]">
                        <InputGroup>
                            <InputGroupAddon>
                                <i class="pi pi-calendar"></i>
                            </InputGroupAddon>
                            <FloatLabel variant="on">
                                <Calendar v-model="startDate" dateFormat="mm-dd-yy" />
                                <label>Start date</label>
                            </FloatLabel>
                        </InputGroup>
                    </div>
                    <div class="min-w-[12rem]">
                        <InputGroup>
                            <InputGroupAddon>
                                <i class="pi pi-calendar"></i>
                            </InputGroupAddon>
                            <FloatLabel variant="on">
                                <Calendar v-model="endDate" dateFormat="mm-dd-yy" />
                                <label>End date</label>
                            </FloatLabel>
                        </InputGroup>
                    </div>
                </div>
            </div>
        </template>
    </GenericDataView>
</template>

<style scoped>
:deep(.p-datatable .p-datatable-tbody > tr > td) {
    padding: 1rem;
}
</style>
