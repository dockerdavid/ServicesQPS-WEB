<script setup lang="ts">
import { isAdminLikeRole } from '../../router/role-routes';
import { useRoute, useRouter } from 'vue-router';
import { CommunitiesServices } from '../communities/communities.services';
import { TypesServices } from '../types/types.services';
import { StatusesServices } from '../statuses/statuses.services';
import { ExtrasServices } from '../extras/extras.services';
import { UsersServices } from '../users/users.services';
import { useEligibleAssignees } from '../users/composables/useEligibleAssignees';
import { CleanersServices } from './services.services';
import moment from 'moment-timezone';
import MyInputGroup from '../shared/components/MyInputGroup.vue';
import LoadingButton from '../shared/components/LoadingButton.vue';
import { Breadcrumb, useToast, DatePicker, MultiSelect, InputText } from 'primevue';
import { computed, onMounted, ref, watch } from 'vue';
import { showToast } from '../../utils/show-toast';
import type { Communities } from '../../interfaces/communities/communities.interface';
import type { EditService, Service, TypeByCommunity } from '../../interfaces/services/services.interface';
import type { Statuses } from '../../interfaces/statuses/statuses.interface';
import type { Extras } from '../../interfaces/extras/extras.interface';
import type { Users } from '../../interfaces/users/users.interface';
import genericNullObject from '../../utils/null-data-meta';
import { useUserStore } from '../../../src/store/user.store';
import { useAuthStore } from '../../../src/store/auth.store';

const toast = useToast();
const route = useRoute();
const router = useRouter();
const entityId = route.params.id as string;

const userStore = useUserStore();
const authStore = useAuthStore();

const breadcrumbRoutes = [
  { label: 'Services', to: { name: 'services-default' } },
  { label: 'Edit', to: { name: 'services-edit' } },
];

const isFormSubmitted = ref(false);


const scheduleDate = ref<Date>(moment('00:00:00', 'HH:mm:ss').toDate());

const fillInitialData = (service: Service) => {
  updatedService.value = {
    date: service.date,
    schedule: service.schedule || '00:00:00',
    comment: service.comment || '',
    communityId: service.communityId,
    extraId: service.extrasByServices.map(extra => extra.extraId),
    statusId: service.statusId,
    typeId: service.typeId,
    unitNumber: service.unitNumber,
    unitySize: service.unitySize,
    userComment: service.userComment || '',
    userId: service.userId || '',
    buildingCode: service.buildingCode || '',
    apartmentCode: service.apartmentCode || '',
  };
  originalUserId.value = service.userId || '';

  scheduleDate.value = moment(service.schedule || '00:00:00', 'HH:mm:ss').toDate();
};

const updatedService = ref<EditService>({
  date: moment().format('YYYY-MM-DD'),
  schedule: '00:00:00',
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

const communities = ref<Communities>(genericNullObject);
const typesByCommunity = ref<TypeByCommunity[]>([]);
const statuses = ref<Statuses>(genericNullObject);
const extras = ref<Extras>(genericNullObject);
const cleaners = ref<Users>(genericNullObject);
const hasLoadedOptions = ref(false);
const isLoadingOptions = ref(false);

const communityOptions = computed(() => {
  return communities.value.data.map((community) => {
    return {
      label: community.communityName,
      value: community.id,
    };
  });
});

const typeOptions = computed(() => {
  return typesByCommunity.value.map((type: TypeByCommunity) => {
    return {
      label: `${type.cleaningType} (${type.description})`,
      value: type.id,
    };
  });
});

const statusOptions = computed(() => {
  return statuses.value.data.map((status) => {
    return {
      label: status.statusName,
      value: status.id,
    };
  });
});

const extrasOptions = computed(() => {
  return extras.value.data.map((extra) => {
    return {
      label: extra.item,
      value: extra.id,
    };
  });
});

// Zona de trabajo: solo cleaners elegibles para la comunidad (desde
// CLEANER_ZONE_ENFORCE_FROM). El ya asignado se mantiene visible.
const originalUserId = ref<string>('');
const zoneFilter = useEligibleAssignees(computed(() => updatedService.value.communityId), originalUserId);

const cleanerOptions = computed(() =>
  zoneFilter.filterAssignees([...cleaners.value.data])
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cleaner) => ({ label: cleaner.name, value: cleaner.id })),
);

const unitSizeOptions = [
  { label: 'N/A', value: 'N/A' },
  { label: '1 Bedroom', value: '1 Bedroom' },
  { label: '2 Bedroom', value: '2 Bedroom' },
  { label: '3 Bedroom', value: '3 Bedroom' },
  { label: '4 Bedroom', value: '4 Bedroom' },
  { label: '5 Bedroom', value: '5 Bedroom' },
];

const isLoadingTypes = ref(false);

const getTypesByCommunity = async () => {
  const communityId = updatedService.value.communityId;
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

watch(() => updatedService.value.communityId, (newCommunityId) => {
  if (newCommunityId) {
    getTypesByCommunity();
  }
});

watch(
  () => scheduleDate.value,
  (newScheduleDate) => {
    if (newScheduleDate) {
      updatedService.value.schedule = moment(newScheduleDate).format('HH:mm:ss');
    }
  }
);

// Managers (3) y supervisores (6) no pueden mover la fecha (el API lo rechaza).
const isStaffEditor = computed(() => ['3', '6'].includes(String(userStore.userData?.roleId ?? '')));
const staffDateLabel = computed(() => {
  const d: any = updatedService.value.date;
  if (!d) return '';
  return d instanceof Date ? moment(d).format('MM/DD/YYYY') : moment(String(d).slice(0, 10)).format('MM/DD/YYYY');
});

// Comunidades con lockScheduleForStaff: managers (3) y supervisores (6) no
// eligen hora, el servicio queda a las 00:00 (el API lo fuerza igual).
const isScheduleLocked = computed(() => {
  const roleId = userStore.userData?.roleId;
  if (roleId !== '3' && roleId !== '6') {
    return false;
  }
  const community = communities.value.data.find((c) => c.id === updatedService.value.communityId);
  return Boolean(community?.lockScheduleForStaff);
});

watch(isScheduleLocked, (locked) => {
  if (locked) {
    scheduleDate.value = moment('00:00:00', 'HH:mm:ss').toDate();
    updatedService.value.schedule = '00:00:00';
  }
});

const updateService = async () => {

  isFormSubmitted.value = true;

  const requiredFields = [
    { field: updatedService.value.communityId, label: 'Community' },
    { field: updatedService.value.typeId, label: 'Type' },
    { field: updatedService.value.statusId, label: 'Status' },
    { field: updatedService.value.date, label: 'Date' },
    { field: updatedService.value.unitNumber, label: 'Unit number' },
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
      ...updatedService.value,
      unitNumber: updatedService.value.unitNumber.toString(),
      buildingCode: updatedService.value.buildingCode?.trim() || null,
      apartmentCode: updatedService.value.apartmentCode?.trim() || null,
    };

    if (payload.userId === "" || payload.userId === undefined) {
      delete payload.userId
    }

    if(userStore.userData?.roleId === "3"){
      delete payload.userId
    }

    await CleanersServices.updateService(entityId, payload);
    showToast(toast, { severity: 'success', detail: 'Service was updated' });
  } catch (error: any) {
    showToast(toast, { severity: 'error', summary: "Service wasn't updated", detail: error?.message, life: 6000 });
  } finally {
    isFormSubmitted.value = false;
  }
};

const loadInitialData = async () => {
  if (!authStore.token) {
    return;
  }

  isLoadingOptions.value = true;
  try {
    const [allCommunities, allStatuses, allExtras, allUsers, initialData] = await Promise.all([
      getAllCommunities(),
      getAllStatuses(),
      getAllExtras(),
      getAllUsers(),
      CleanersServices.getServiceById(entityId),
    ]);

    communities.value = allCommunities;
    statuses.value = allStatuses;
    extras.value = allExtras;
    cleaners.value = allUsers;
    fillInitialData(initialData);

    // Load the type list up front so the "Type" dropdown is never empty
    // on first open just because its request had not started yet.
    await getTypesByCommunity();

    hasLoadedOptions.value = true;

    if (!communities.value.data.length || !statuses.value.data.length) {
      showToast(toast, {
        severity: 'warn',
        summary: 'Algunas listas no cargaron',
        detail: 'Recarga la pagina para volver a intentarlo.',
      });
    }
  } catch (error) {
    showToast(toast, {
      severity: 'error',
      summary: 'No se pudo cargar el formulario',
      detail: 'Revisa tu conexion y recarga la pagina.',
    });
  } finally {
    isLoadingOptions.value = false;
  }
};

const getAllCommunities = async () => {
  let allCommunities: any[] = [];
  let currentPage = 1;
  let hasNextPage = true;
  
  while (hasNextPage) {
    // includeInactive: si el servicio apunta a una comunidad ya desactivada,
    // igual tiene que aparecer en el selector para no perder el valor.
    const response = await CommunitiesServices.getCommunities(currentPage, 50, true);
    allCommunities = [...allCommunities, ...response.data];
    hasNextPage = response.meta.hasNextPage;
    currentPage++;
  }
  
  return {
    data: allCommunities.sort((a, b) => a.communityName.localeCompare(b.communityName)),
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

const deleteCurrentService = async () => {
  try {
    await CleanersServices.deleteService(entityId);
    showToast(toast, { severity: 'success', detail: 'Service was deleted' });
    router.push({ name: 'services-default' });
  } catch (error) {
    showToast(toast, { severity: 'error', summary: "Service wasn't deleted" });
  }
};

onMounted(async () => {
  await loadInitialData();
});

watch(
  () => authStore.token,
  async (token) => {
    if (!token || hasLoadedOptions.value) {
      return;
    }
    await loadInitialData();
  },
);
</script>

<template>
  <div class="py-6">
    <Breadcrumb :model="breadcrumbRoutes">
      <template #item="{ item, props }">
        <router-link v-if="item.to" v-slot="{ href, navigate }" :to="item.to" custom>
          <a :href="href" v-bind="props.action" @click="navigate">
            <span :class="[item.icon, 'text-color']" />
            <span class="text-primary font-semibold">{{ item.label }}</span>
          </a>
        </router-link>
        <a v-else :href="item.url" :target="item.target" v-bind="props.action">
          <span class="text-surface-700 dark:text-surface-0">{{ item.label }}</span>
        </a>
      </template>
    </Breadcrumb>

    <h1 class="text-3xl">Edit service</h1>
  </div>

  <form class="form-grid">
    <!-- Campo: Fecha -->
    <MyInputGroup v-if="!isStaffEditor" v-model="updatedService.date" label="Date" inputType="datepicker" inputId="date"
      :is-form-submitted="isFormSubmitted" />
    <div v-else class="flex flex-col gap-1">
      <label for="date-readonly">Date</label>
      <InputText id="date-readonly" :model-value="staffDateLabel" disabled />
      <small class="text-gray-400">Los supervisores y managers no pueden cambiar la fecha.</small>
    </div>

    <!-- Campo: Horario -->
    <fieldset>
      <label for="schedule">Schedule</label>
      <DatePicker v-model="scheduleDate" :time-only="true" hour-format="24" id="schedule" :disabled="isScheduleLocked" />
      <small v-if="isScheduleLocked" class="text-gray-400">Esta comunidad no permite seleccionar hora</small>
    </fieldset>

    <!-- Campo: Tamaño de la unidad -->
    <MyInputGroup v-model="updatedService.unitySize" label="Unit size" inputType="select" inputId="unit-size"
      :options="unitSizeOptions" :is-form-submitted="isFormSubmitted" />

    <!-- Campo: Número de unidad -->
    <MyInputGroup v-model="updatedService.unitNumber" label="Unit number" inputType="input" inputId="unit-number"
      :is-form-submitted="isFormSubmitted" input-numeric-mode="decimal" />

    <!-- Campo: Comunidad -->
    <MyInputGroup v-model="updatedService.communityId" label="Community" inputType="select" inputId="community"
      :loading="isLoadingOptions" :options="communityOptions" :is-form-submitted="isFormSubmitted" />

    <!-- Campo: Tipo de servicio -->
    <MyInputGroup v-model="updatedService.typeId" label="Type" inputType="select" inputId="type" :options="typeOptions"
      :loading="isLoadingTypes" empty-message="Esta comunidad no tiene tipos configurados"
      :is-form-submitted="isFormSubmitted" />

    <!-- Campo: Estado -->
    <MyInputGroup v-model="updatedService.statusId" label="Status" inputType="select" inputId="status"
      :loading="isLoadingOptions" :options="statusOptions" :is-form-submitted="isFormSubmitted" />

    <!-- Campo: Extras -->
    <fieldset>
      <label for="extras">Extras</label>
      <MultiSelect v-model="updatedService.extraId" :options="extras.data.map((e) => ({ label: e.item, value: e.id }))" optionLabel="label" optionValue="value"
        placeholder="Select Extras" class="w-full md:w-80" />
    </fieldset>

    <!-- Campo: Limpiador / QA -->
    <MyInputGroup v-if="isAdminLikeRole(userStore.userData?.roleId)" v-model="updatedService.userId" label="Cleaner / QA"
      inputType="select" inputId="cleaner" :required="false" :loading="isLoadingOptions" :options="cleanerOptions"
      :is-form-submitted="isFormSubmitted" />

    <!-- Claves de acceso (solo las ve la cleaner asignada al aceptar y la QA) -->
    <MyInputGroup :required="false" v-model="updatedService.buildingCode" label="Clave del edificio (si es distinta a la del complex)" inputType="input"
      inputId="building-code" :is-form-submitted="isFormSubmitted" :max-length="120" />
    <MyInputGroup :required="false" v-model="updatedService.apartmentCode" label="Clave del apartamento" inputType="input"
      inputId="apartment-code" :is-form-submitted="isFormSubmitted" :max-length="120" />

    <!-- Campo: Comentario -->
    <MyInputGroup :required="false" v-model="updatedService.comment" label="Comment" inputType="textarea" inputId="comment"
      :is-form-submitted="isFormSubmitted" :max-height="'150px'" :auto-resize="false" />
  </form>

  <!-- Botón de actualización y eliminación -->
  <div style="display: flex; gap: 1rem; align-items: flex-start; flex-direction: row; max-width: 300px;">
    <LoadingButton label="Edit" @click="updateService" class="edit-btn" />
    <LoadingButton label="Delete" @click="deleteCurrentService" class="delete-btn" />
  </div>
</template>


<style scoped lang="scss">
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

.delete-btn {
  background: #e53935 !important;
  color: #fff !important;
  border: none !important;
  font-weight: 600;
}
.delete-btn:hover {
  background: #b71c1c !important;
}

@media (max-width: 768px) {
  .form-grid {
    grid-template-columns: 1fr;
    grid-auto-flow: dense;
  }
}
</style>
