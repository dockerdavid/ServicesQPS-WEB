<script setup lang="ts">

import { CommunitiesServices } from './communities.services';
import { CompaniesServices } from '../companies/companies.services';
import { UsersServices } from '../users/users.services';
import { emptyCommunityContacts, pickCommunityContacts, pickCommunityVendors } from '../../interfaces/communities/communities.interface';
import type { CommunityVendor, NewCommunity } from '../../interfaces/communities/communities.interface';
import type { InputConfig } from 'src/interfaces/input-config.interface';
import GenericCreateForm from '../shared/views/GenericCreateForm.vue';
import MyMapPicker from '../shared/components/MyMapPicker.vue';
import CommunityContactsFields from './components/CommunityContactsFields.vue';
import CommunityVendorsFields from './components/CommunityVendorsFields.vue';
import type { User } from '../../interfaces/users/users.interface';
import { ref } from 'vue';

const breadcrumbRoutes = [
  { label: 'Comunidades', to: { name: 'communities-default' } },
  { label: 'Crear', to: { name: 'communities-create' } },
];

const inputs:InputConfig[] = [
  { inputId: 'communityName', label: 'Nombre de la comunidad', inputType: 'input',  },
  { inputId: 'managerUserId', label: 'Manager', inputType: 'select',  },
  { inputId: 'companyId', label: 'Compañía', inputType: 'select', },
  { inputId: 'isActive', label: 'Comunidad activa', inputType: 'switch', required: false, defaultValue: true },
  { inputId: 'useWax', label: 'Utiliza cera (wax)', inputType: 'switch', required: false, defaultValue: false },
  { inputId: 'lockScheduleForStaff', label: 'Bloquear hora para managers y supervisores', inputType: 'switch', required: false, defaultValue: false },
];

const vendorOptions = ref<User[]>([]);

const loadOptions = async () => {
  // Los vendedores se piden aparte y filtrados por el API: el tope de `take`
  // es 150, asi que al pasar de 150 usuarios los mas nuevos quedaban fuera de
  // la pagina y el desplegable salia vacio.
  const [companies, managers, supervisors, vendedores] = await Promise.all([
    CompaniesServices.getCompanies(),
    UsersServices.getUsers(undefined, 150, false, true, '3'),
    UsersServices.getUsers(undefined, 150, false, true, '6'),
    UsersServices.getUsers(undefined, 150, false, true, '8'),
  ]);

  // Rol 8 = Vendedor asociado. Cobra comisión por los complex que trae.
  vendorOptions.value = vendedores.data;

  return {
    managerUserId: [...managers.data, ...supervisors.data]
      .map((user) => ({ label: user.name, value: user.id })),
    companyId: companies.data.map((company) => ({ label: company.companyName, value: company.id })),
  };
};

// Contactos del complex: viven fuera del entityData generico para no
// depender de los inputs del formulario.
const contacts = ref(emptyCommunityContacts());
const vendors = ref<CommunityVendor[]>([]);

const createEntity = async (data: NewCommunity) => {
  await CommunitiesServices.createCommunity({ ...data, ...pickCommunityContacts(contacts.value), vendors: pickCommunityVendors(vendors.value) });
  vendors.value = [];
  contacts.value = emptyCommunityContacts();
};
</script>

<template>
  <GenericCreateForm
    :breadcrumb-routes="breadcrumbRoutes"
    view-title="Crear Comunidad"
    :inputs="inputs"
    :create-entity="createEntity"
    :load-options="loadOptions"
  >
    <template #additional-fields="{ entityData }">
      <MyMapPicker
        v-model:latitude="entityData.latitude"
        v-model:longitude="entityData.longitude"
      />
      <CommunityContactsFields v-model="contacts" />
      <CommunityVendorsFields v-model="vendors" :options="vendorOptions" />
    </template>
  </GenericCreateForm>
</template>
