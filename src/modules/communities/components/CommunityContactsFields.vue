<script setup lang="ts">
import { InputSwitch, InputText } from 'primevue';
import type { CommunityContacts } from '../../../interfaces/communities/communities.interface';

/** Contactos del complex (supervisor de mantenimiento, técnico y manager).
 *  El cleaner los ve en el servicio de la app, con tap para llamar, solo si
 *  `showContactsInApp` está activo. */
const contacts = defineModel<CommunityContacts>({ required: true });

type ContactTextField = Exclude<keyof CommunityContacts, 'showContactsInApp' | 'gateCode' | 'buildingCode' | 'wifiName' | 'wifiPassword'>;

const rows: { label: string; name: ContactTextField; phone: ContactTextField }[] = [
  { label: 'Supervisor de mantenimiento', name: 'maintenanceSupervisorName', phone: 'maintenanceSupervisorPhone' },
  { label: 'Técnico', name: 'technicianName', phone: 'technicianPhone' },
  { label: 'Manager', name: 'managerContactName', phone: 'managerContactPhone' },
];
</script>

<template>
  <fieldset class="community-contacts">
    <label>Contactos del complex
      <small class="text-gray-400">(el cleaner puede llamarlos desde el servicio en la app)</small>
    </label>

    <div v-for="row in rows" :key="row.name" class="community-contacts__row">
      <span class="community-contacts__role">{{ row.label }}</span>
      <InputText
        :id="row.name"
        v-model="contacts[row.name]"
        placeholder="Nombre"
        maxlength="120"
      />
      <InputText
        :id="row.phone"
        v-model="contacts[row.phone]"
        placeholder="Teléfono"
        type="tel"
        maxlength="30"
      />
    </div>

    <div class="community-contacts__toggle">
      <InputSwitch inputId="showContactsInApp" v-model="contacts.showContactsInApp" />
      <label for="showContactsInApp">Mostrar contactos en la app
        <strong>{{ contacts.showContactsInApp ? 'Sí' : 'No' }}</strong>
      </label>
    </div>
  </fieldset>

  <fieldset class="community-contacts">
    <label>Claves de acceso
      <small class="text-gray-400">(las ve la cleaner cuando acepta el servicio y la QA; nunca van por SMS)</small>
    </label>
    <div class="community-contacts__codes">
      <span class="community-contacts__role">Portón del complex</span>
      <InputText id="gateCode" v-model="contacts.gateCode" placeholder="Ej. #1234" maxlength="120" />
      <span class="community-contacts__role">Edificio (general)</span>
      <InputText id="buildingCode" v-model="contacts.buildingCode" placeholder="Si cada edificio es distinto, ponla en el servicio" maxlength="120" />
    </div>
  </fieldset>

  <fieldset class="community-contacts">
    <label>Wi-Fi del complex
      <small class="text-gray-400">(la cleaner lo ve en la app cuando llega e inicia el servicio, o si se queda sin internet al iniciarlo)</small>
    </label>
    <div class="community-contacts__codes">
      <span class="community-contacts__role">Nombre de la red</span>
      <InputText id="wifiName" v-model="contacts.wifiName" placeholder="Ej. Oakwood Guest" maxlength="120" autocomplete="off" />
      <span class="community-contacts__role">Contraseña</span>
      <InputText id="wifiPassword" v-model="contacts.wifiPassword" placeholder="Tal cual, con mayúsculas. Vacía si la red es abierta" maxlength="120" autocomplete="off" />
    </div>
  </fieldset>
</template>

<style scoped>
.community-contacts {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.community-contacts__row {
  display: grid;
  grid-template-columns: 14rem minmax(10rem, 1fr) minmax(9rem, 14rem);
  gap: 0.5rem;
  align-items: center;
}

.community-contacts__role {
  font-weight: 600;
  color: var(--p-surface-700);
}

.community-contacts__codes {
  display: grid;
  grid-template-columns: 14rem minmax(10rem, 1fr);
  gap: 0.5rem;
  align-items: center;
}

.community-contacts__toggle {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.25rem;
}

@media (max-width: 700px) {
  .community-contacts__row,
  .community-contacts__codes {
    grid-template-columns: 1fr;
  }
}
</style>
