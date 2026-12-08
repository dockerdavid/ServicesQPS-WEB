<script lang="ts" setup>
import { isAdminLikeRole } from '../../router/role-routes';
import { computed, ref, onMounted, watch } from 'vue';
import moment from 'moment-timezone';
import { DatePicker, MultiSelect, useToast } from 'primevue';
import CreateLayout from '../../layouts/CreateLayout.vue';
import MyInputGroup from '../shared/components/MyInputGroup.vue';
import LoadingButton from '../shared/components/LoadingButton.vue';
import { CleanersServices } from './services.services';
import { showToast } from '../../utils/show-toast';
import { CommunitiesServices } from '../communities/communities.services';
import { TypesServices } from '../types/types.services';
import { StatusesServices } from '../statuses/statuses.services';
import { ExtrasServices } from '../extras/extras.services';
import { UsersServices } from '../users/users.services';
import { useEligibleAssignees } from '../users/composables/useEligibleAssignees';
import type { TypeByCommunity } from '../../interfaces/services/services.interface';
import type CreateService from '../../interfaces/services/services.interface';
import type { Community } from '../../../src/interfaces/communities/communities.interface';
import type { Statuses } from '../../../src/interfaces/statuses/statuses.interface';
import type { Extras } from '../../../src/interfaces/extras/extras.interface';
import type { Users } from '../../../src/interfaces/users/users.interface';
import genericNullObject from '../../../src/utils/null-data-meta';
import router from '../../../src/router';
import { useUserStore } from '../../../src/store/user.store';
import { useAuthStore } from '../../../src/store/auth.store';

const toast = useToast();

const userStore = useUserStore();
const authStore = useAuthStore();

const breadcrumbRoutes = [
    { label: 'Services', to: { name: 'services-default' } },
    { label: 'Create', to: { name: 'services-create' } },
];

const unitSizeOptions = [
    { label: 'N/A', value: 'N/A' },
    { label: '1 Bedroom', value: '1 Bedroom' },
    { label: '2 Bedroom', value: '2 Bedroom' },
    { label: '3 Bedroom', value: '3 Bedroom' },
    { label: '4 Bedroom', value: '4 Bedroom' },
    { label: '5 Bedroom', value: '5 Bedroom' },
];


const newService = ref<CreateService>({
    date: moment().format('YYYY-MM-DD'),
    schedule: '00:00',
    comment: '',
    communityId: '',
    extraId: [],
    statusId: '',
    typeId: '',
    unitNumber: '',
    unitySize: '',
    userComment: '',
    userId: '',
    buildingCode: '',
    apartmentCode: '',
});

const scheduleDate = ref<Date>(moment().startOf('day').toDate());

const isFormSubmitted = ref(false);

const communities = ref<Community[]>([]);
const typesByCommunity = ref<TypeByCommunity[]>([]);
const statuses = ref<Statuses>({ data: [], meta: genericNullObject.meta });
const extras = ref<Extras>({ data: [], meta: genericNullObject.meta });
const cleaners = ref<Users>({ data: [], meta: genericNullObject.meta });
const hasLoadedOptions = ref(false);


const loadOptions = async () => {
    if (!authStore.token) {
        return;
    }
    // Fetch all data with pagination handling
    const [allCommunities, allStatuses, allExtras, allUsers] = await Promise.all([
        getAllCommunities(),
        getAllStatuses(),
        getAllExtras(),
        getAllUsers(),
    ]);
    
    communities.value = allCommunities.data.sort((a, b) => a.communityName.localeCompare(b.communityName));
    statuses.value = allStatuses;
    extras.value = allExtras;
    cleaners.value = allUsers;
    hasLoadedOptions.value = true;
};

const getAllCommunities = async () => {
    let allCommunities: any[] = [];
    let currentPage = 1;
    let hasNextPage = true;
    
    while (hasNextPage) {
        const response = await CommunitiesServices.getCommunities(currentPage, 50);
        allCommunities = [...allCommunities, ...response.data];
        hasNextPage = response.meta.hasNextPage;
        currentPage++;
    }
    
    return {
        data: allCommunities,
        meta: {
            page: 1,
            take: allCommunities.length,
            totalCount: allCommunities.length,
            pageCount: 1,
            hasPreviousPage: false,
            hasNextPage: false
        }
    };
};

const getAllStatuses = async () => {
    let allStatuses: any[] = [];
    let currentPage = 1;
    let hasNextPage = true;
    
    while (hasNextPage) {
        const response = await StatusesServices.getStatuses(currentPage, 50);
        allStatuses = [...allStatuses, ...response.data];
        hasNextPage = response.meta.hasNextPage;
        currentPage++;
    }
    
    return {
        data: allStatuses,
        meta: {
            page: 1,
            take: allStatuses.length,
            totalCount: allStatuses.length,
            pageCount: 1,
            hasPreviousPage: false,
            hasNextPage: false
        }
    };
};

const getAllExtras = async () => {
    let allExtras: any[] = [];
    let currentPage = 1;
    let hasNextPage = true;
    
    while (hasNextPage) {
        const response = await ExtrasServices.getExtras(currentPage, 50);
        allExtras = [...allExtras, ...response.data];
        hasNextPage = response.meta.hasNextPage;
        currentPage++;
    }
    
    return {
        data: allExtras,
        meta: {
            page: 1,
            take: allExtras.length,
            totalCount: allExtras.length,
            pageCount: 1,
            hasPreviousPage: false,
            hasNextPage: false
        }
    };
};

const getAllUsers = async () => {
    let allUsers: any[] = [];
    let currentPage = 1;
    let hasNextPage = true;
    
    while (hasNextPage) {
        const response = await UsersServices.getUsers(currentPage, 50, false, true);
        allUsers = [...allUsers, ...response.data];
        hasNextPage = response.meta.hasNextPage;
        currentPage++;
    }
    
    // Filter only users with roleId "4" (Cleaners) or "7" (QA)
    const cleanersOnly = allUsers.filter(user => user.roleId === "4" || user.roleId === "7");
    
    return {
        data: cleanersOnly,
        meta: {
            page: 1,
            take: cleanersOnly.length,
            totalCount: cleanersOnly.length,
            pageCount: 1,
            hasPreviousPage: false,
            hasNextPage: false
        }
    };
};

const isLoadingTypes = ref(false);

const getTypesByCommunity = async (communityId: string) => {
    if (!communityId) {
        typesByCommunity.value = [];
        return;
    }
    isLoadingTypes.value = true;
    try {
        typesByCommunity.value = await TypesServices.getAllTypesByCommunity(communityId);
    } catch (error) {
        typesByCommunity.value = [];
        showToast(toast, {
            severity: 'error',
            summary: 'No se pudieron cargar los tipos de servicio',
            detail: 'Revisa tu conexion e intenta de nuevo.',
        });
    } finally {
        isLoadingTypes.value = false;
    }
};

// Zona de trabajo: con la comunidad elegida solo se ofrecen las cleaners
// elegibles (desde CLEANER_ZONE_ENFORCE_FROM; antes salen todas).
const zoneFilter = useEligibleAssignees(computed(() => newService.value.communityId));

const assigneeOptions = computed<{ label: string; value: string }[]>(() =>
    zoneFilter.filterAssignees([...cleaners.value.data])
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((cleaner) => ({ label: cleaner.name, value: cleaner.id })),
);

// Si al cambiar de comunidad el cleaner elegido queda fuera de zona, se limpia.
watch(zoneFilter.eligibleIds, () => {
    if (newService.value.userId && !zoneFilter.isAllowed(newService.value.userId)) {
        newService.value.userId = '';
    }
});


watch(
    () => newService.value.communityId,
    (newCommunityId) => {
        if (newCommunityId) {
            getTypesByCommunity(newCommunityId);
        }
    }
);

watch(
    () => scheduleDate.value,
    (newScheduleDate) => {
        if (newScheduleDate) {
            newService.value.schedule = moment(newScheduleDate).format('HH:mm:ss');
        }
    }
);

// Comunidades con lockScheduleForStaff: managers (3) y supervisores (6) no
// eligen hora, el servicio queda a las 00:00 (el API lo fuerza igual).
const isScheduleLocked = computed(() => {
    const roleId = userStore.userData?.roleId;
    if (roleId !== '3' && roleId !== '6') {
        return false;
    }
    const community = communities.value.find((c) => c.id === newService.value.communityId);
    return Boolean(community?.lockScheduleForStaff);
});

watch(isScheduleLocked, (locked) => {
    if (locked) {
        scheduleDate.value = moment().startOf('day').toDate();
        newService.value.schedule = '00:00:00';
    }
});

const createService = async (leave: boolean) => {
    isFormSubmitted.value = true;

    const requiredFields = [
        { field: newService.value.communityId, label: 'Community' },
        { field: newService.value.typeId, label: 'Type' },
        { field: newService.value.statusId, label: 'Status' },
        { field: newService.value.date, label: 'Date' },
        { field: newService.value.unitNumber, label: 'Unit number' },
    ];

    const missingFields = requiredFields.filter((field) => !field.field).map((field) => field.label);

    if (missingFields.length > 0) {
        showToast(toast, {
            severity: 'error',
            summary: 'Missing required fields',
            detail: `The following fields are required: ${missingFields.join(', ')}`,
        });
        return;
    }

    try {
        const payload = {
            ...newService.value,
            unitNumber: newService.value.unitNumber.toString(),
            buildingCode: newService.value.buildingCode?.trim() || null,
            apartmentCode: newService.value.apartmentCode?.trim() || null,
        };

        if(payload.userId === "" || payload.userId === undefined){
            delete payload.userId
        }

        if(payload.userId && payload.statusId === '1'){
            payload.statusId = '2'
        }

        await CleanersServices.createService(payload);
        showToast(toast, { severity: 'success', detail: 'Service was created' });
        leave ? router.back() : clearForm();
    } catch (error: any) {
        showToast(toast, { severity: 'error', summary: "Service wasn't created", detail: error?.message, life: 6000 });
    }
};

const clearForm = () => {

    isFormSubmitted.value = false

    newService.value = {
        date: moment().format('YYYY-MM-DD'),
        schedule: '00:00',
        comment: '',
        communityId: '',
        extraId: [],
        statusId: '',
        typeId: '',
        unitNumber: '',
        unitySize: '',
        userComment: '',
        userId: '',
        buildingCode: '',
        apartmentCode: '',
    };

    scheduleDate.value = moment().startOf('day').toDate();



}

onMounted(async () => {
    await loadOptions();
});

watch(
    () => authStore.token,
    async (token) => {
        if (!token || hasLoadedOptions.value) {
            return;
        }
        await loadOptions();
    },
);
</script>

<template>
    <CreateLayout :breadcrumb-routes="breadcrumbRoutes">
        <template #view-title>Create service</template>

        <template #inputs>
            <!-- Campo: Fecha -->
            <MyInputGroup v-model="newService.date" label="Date" inputId="date" inputType="datepicker" icon="calendar"
                :is-form-submitted="isFormSubmitted" />

            <fieldset>
                <label for="schedule">Schedule</label>
                <DatePicker v-model="scheduleDate" :time-only="true" hour-format="24" id="schedule" :disabled="isScheduleLocked" />
                <small v-if="isScheduleLocked" class="text-gray-400">Esta comunidad no permite seleccionar hora</small>
            </fieldset>

            <!-- Campo: Tamaño de la unidad -->
            <MyInputGroup v-model="newService.unitySize" label="Unit size" inputId="unitySize" inputType="select"
                :options="unitSizeOptions" :is-form-submitted="isFormSubmitted" />

            <!-- Campo: Número de unidad -->
            <MyInputGroup v-model="newService.unitNumber" label="Unit number" inputId="unitNumber" inputType="input"
                icon="address-book" :is-form-submitted="isFormSubmitted" input-numeric-mode="decimal" />

            <!-- Campo: Comunidad -->
            <MyInputGroup v-model="newService.communityId" label="Community" inputId="communityId" inputType="select"
                :options="communities.map((c) => ({ label: c.communityName, value: c.id }))" :required="true"
                :is-form-submitted="isFormSubmitted" />

            <!-- Campo: Tipo de servicio -->
            <MyInputGroup v-model="newService.typeId" label="Type" inputId="typeId" inputType="select"
                :options="typesByCommunity.map((t) => ({ label: `${t.cleaningType} (${t.description})`, value: t.id }))"
                :loading="isLoadingTypes" empty-message="Esta comunidad no tiene tipos configurados"
                :required="true" :is-form-submitted="isFormSubmitted" />

            <!-- Campo: Estado -->
            <MyInputGroup v-model="newService.statusId" label="Status" inputId="statusId" inputType="select"
                :options="statuses.data.map((s) => ({ label: s.statusName, value: s.id }))" :required="true"
                :is-form-submitted="isFormSubmitted" />

            <!-- Campo: Extras (Multiselect) -->
            <fieldset>
                <label for="extras">Extras</label>
                <MultiSelect v-model="newService.extraId"
                    :options="extras.data.map((e) => ({ label: e.item, value: e.id }))" optionLabel="label"
                    optionValue="value" placeholder="Select extras" class="w-full md:w-80" />
            </fieldset>

            <!-- Campo: Limpiador / QA -->
            <MyInputGroup v-if="isAdminLikeRole(userStore.userData?.roleId)" :required="false" v-model="newService.userId" label="Cleaner / QA" inputId="userId"
                inputType="select" :options="assigneeOptions"
                :is-form-submitted="isFormSubmitted" />


            <!-- Claves de acceso (solo las ve la cleaner asignada al aceptar y la QA) -->
            <MyInputGroup :required="false" v-model="newService.buildingCode" label="Clave del edificio (si es distinta a la del complex)" inputId="buildingCode"
                inputType="input" :is-form-submitted="isFormSubmitted" :max-length="120" />
            <MyInputGroup :required="false" v-model="newService.apartmentCode" label="Clave del apartamento" inputId="apartmentCode"
                inputType="input" :is-form-submitted="isFormSubmitted" :max-length="120" />

            <!-- Campo: Comentario -->
            <MyInputGroup :required="false" v-model="newService.comment" label="Comment" inputId="comment"
                inputType="textarea" :is-form-submitted="isFormSubmitted" :max-height="'150px'" :auto-resize="false" />

            <!-- Botón de creación -->

            <div v-if="!isAdminLikeRole(userStore.userData?.roleId)" />

            <div class="flex">
                <LoadingButton label="Create" @click="createService(false)" />
                <div class="px-4">
                    <LoadingButton :outlined="true" label="Create and leave" @click="createService(true)" />
                </div>
                <LoadingButton severity="danger" :outlined="true" label="Clear form" @click="clearForm" />
            </div>
        </template>
    </CreateLayout>
</template>
