<script setup lang="ts">
import { computed } from 'vue';
import { Button, DatePicker, Select } from 'primevue';
import type { CommunityVendor } from '../../../interfaces/communities/communities.interface';

/**
 * Vendedores del complex y cuánto cobra cada uno: 20% si lo consiguió uno solo,
 * 10% y 10% si fue en conjunto. Cada uno cobra su % sobre todo lo facturado.
 */
const props = defineProps<{ options: { id: string; name: string }[] }>();
const vendors = defineModel<CommunityVendor[]>({ required: true });

const toParam = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = (value?: string | null) => (value ? new Date(`${value.slice(0, 10)}T00:00:00`) : null);
/** Los reportes van de lunes a domingo: por defecto un cambio rige la semana completa. */
const thisMonday = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toParam(d);
};

const rateOptions = (current: number) =>
  [...new Set([0.1, 0.2, current])].sort((a, b) => a - b)
    .map((value) => ({ value, label: `${Math.round(value * 1000) / 10}%` }));

/** Un vendedor no se puede repetir; el asignado sale aunque ya esté inactivo. */
const optionsFor = (row: CommunityVendor) => {
  const taken = new Set(vendors.value.filter((v) => v !== row).map((v) => String(v.vendorUserId)));
  const list = props.options.filter((o) => !taken.has(String(o.id))).map((o) => ({ id: String(o.id), name: o.name }));
  if (row.vendorUserId && !list.some((o) => o.id === String(row.vendorUserId))) {
    list.push({ id: String(row.vendorUserId), name: row.name ?? `Vendedor #${row.vendorUserId}` });
  }
  return list;
};

const canAdd = computed(() => vendors.value.length < props.options.length);
const total = computed(() => Math.round(vendors.value.reduce((sum, v) => sum + v.rate, 0) * 1000) / 10);

const patch = (index: number, change: Partial<CommunityVendor>) => {
  vendors.value = vendors.value.map((v, i) => (i === index ? { ...v, ...change } : v));
};
const add = () => {
  // El primero suele ir solo (20%); al sumar otro, van en conjunto (10% cada uno).
  vendors.value = [...vendors.value, { vendorUserId: '', rate: vendors.value.length ? 0.1 : 0.2, from: thisMonday() }];
};
const remove = (index: number) => {
  vendors.value = vendors.value.filter((_, i) => i !== index);
};
</script>

<template>
  <fieldset class="community-vendors">
    <label>Vendedores del complex
      <small class="text-gray-400">(cada uno cobra su porcentaje sobre todo lo facturado: servicios + extras)</small>
    </label>

    <p v-if="!vendors.length" class="community-vendors__empty">Sin vendedor asociado.</p>

    <div v-for="(vendor, index) in vendors" :key="index" class="community-vendors__row">
      <div class="community-vendors__field">
        <label :for="`vendor-${index}`">Vendedor</label>
        <Select
          :inputId="`vendor-${index}`"
          :modelValue="vendor.vendorUserId ? String(vendor.vendorUserId) : null"
          :options="optionsFor(vendor)"
          optionLabel="name"
          optionValue="id"
          placeholder="Elige un vendedor"
          class="w-full"
          @update:modelValue="patch(index, { vendorUserId: $event })"
        />
      </div>
      <div class="community-vendors__field">
        <label :for="`vendor-rate-${index}`">Porcentaje</label>
        <Select
          :inputId="`vendor-rate-${index}`"
          :modelValue="vendor.rate"
          :options="rateOptions(vendor.rate)"
          optionLabel="label"
          optionValue="value"
          class="w-full"
          @update:modelValue="patch(index, { rate: $event, from: thisMonday() })"
        />
      </div>
      <div class="community-vendors__field">
        <label :for="`vendor-from-${index}`">Desde</label>
        <DatePicker
          :inputId="`vendor-from-${index}`"
          :modelValue="toDate(vendor.from)"
          dateFormat="mm/dd/yy"
          :manualInput="false"
          showIcon
          class="w-full"
          @update:modelValue="$event instanceof Date && patch(index, { from: toParam($event) })"
        />
      </div>
      <Button type="button" icon="pi pi-trash" severity="danger" variant="text" aria-label="Quitar vendedor" @click="remove(index)" />
    </div>

    <div class="community-vendors__footer">
      <Button type="button" icon="pi pi-plus" label="Agregar vendedor" severity="secondary" :disabled="!canAdd" @click="add" />
      <span v-if="vendors.length > 1">Total en comisiones: <strong>{{ total }}%</strong></span>
    </div>
    <small class="text-gray-400">
      El porcentaje cuenta desde la fecha que pongas; lo anterior no cambia. Si quitas a un vendedor, cobra hasta ayer.
    </small>
  </fieldset>
</template>

<style scoped>
.community-vendors {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.community-vendors__empty {
  color: var(--p-surface-500);
  margin: 0;
}

.community-vendors__row {
  display: grid;
  grid-template-columns: minmax(12rem, 1fr) 8rem 12rem auto;
  gap: 0.75rem;
  align-items: start;
}

.community-vendors__row > button {
  align-self: end;
}

.community-vendors__field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
}

.community-vendors__footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}

@media (max-width: 700px) {
  .community-vendors__row {
    grid-template-columns: 1fr 1fr;
  }

  .community-vendors__field:first-child {
    grid-column: 1 / -1;
  }
}
</style>
