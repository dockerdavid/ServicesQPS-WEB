<template>
    <fieldset>
        <label :for="props.inputId" @click="focusSelectFromLabel">{{ props.label }} <span
                class="text-red-500">{{ props.required ? '*' : '' }}</span>
        </label>
        <IconField>
            <InputText :aria-required="true" :placeholder="props.placeholder" v-if="props.inputType === 'input'"
                v-model="modelValue" :maxlength="props.maxLength" :required="props.required" :id="props.inputId" />

            <Password :placeholder="props.placeholder" v-if="props.inputType === 'password'"
                v-model="modelValue" :required="props.required" :id="props.inputId" :feedback="false" toggleMask
                class="w-full" />

            <DatePicker :placeholder="props.placeholder" v-if="props.inputType === 'datepicker'" v-model="dateValue"
                :required="props.required" :aria-required="props.required" :inputId="props.inputId"
                :hourFormat="props.hourFormat ? '12' : '24'" :timeOnly="props.timeOnly" />

            <Select :placeholder="props.placeholder" v-if="props.inputType === 'select'" v-model="selectValue"
                :required="props.required" :aria-required="props.required" :inputId="props.inputId"
                :options="props.options ?? []" option-label="label" option-value="value"
                :empty-message="emptyOptionsMessage" />

            <InputNumber :required="props.required" :aria-required="props.required" :useGrouping="false"
                :placeholder="props.placeholder" :mode="props.inputNumericMode" currency="USD"
                v-if="props.inputType === 'numeric'" v-model="numericValue" :inputId="props.inputId"
                locale="en-US" @keypress.capture="acceptCommaAsDecimal" />

            <Textarea :placeholder="props.placeholder" v-if="props.inputType === 'textarea'"
                v-model="modelValue" :required="props.required" :aria-required="props.required" :id="props.inputId"
                :rows="props.rows" :auto-resize="props.autoResize" :max-height="props.maxHeight" class="w-full"
                :maxlength="props.maxLength" />

            <MultiSelect v-if="props.inputType === 'multiselect'" v-model="selectValue" :options="props.options ?? []"
                optionLabel="label" optionValue="value" :placeholder="props.placeholder" :filter="true"
                :maxSelectedLabels="3" class="w-full md:w-80"
                :empty-message="emptyOptionsMessage" />

            <div v-if="props.inputType === 'switch'" class="switch-control">
                <InputSwitch v-model="switchValue" :inputId="props.inputId" />
                <span class="switch-value">{{ switchValue ? 'Sí' : 'No' }}</span>
            </div>

            <InputIcon :placeholder="props.placeholder" v-if="props.inputType !== 'select' && props.icon"
                :class="`pi pi-${props.icon}`" />
        </IconField>
        <small v-if="props.maxLength && (props.inputType === 'input' || props.inputType === 'textarea')"
            class="block text-right text-gray-500">{{ String(modelValue ?? '').length }} / {{ props.maxLength }}</small>
        <small v-if="props.required && props.isFormSubmitted && !hasValue" class="text-red-500">Field required</small>
    </fieldset>
</template>

<script lang="ts" setup>
import { DatePicker, IconField, InputIcon, InputText, Select, InputNumber, Password, Textarea, InputSwitch, MultiSelect } from 'primevue';
import moment from 'moment-timezone';
import { computed } from 'vue';
import type { InputNumericMode, InputType } from '../../../interfaces/input-config.interface';


interface InputGroupProps {
    label: string;
    inputType: InputType;
    inputId: string;
    placeholder?: string;
    hourFormat?: boolean;
    icon?: string;
    timeOnly?: boolean;
    options?: Array<{ label: string; value: string | boolean | number }>;
    inputNumericMode?: InputNumericMode;
    required?: boolean;
    isFormSubmitted: boolean;
    rows?: number;
    maxLength?: number;
    autoResize?: boolean;
    maxHeight?: string;
    /** While true the dropdown still opens, but shows "Cargando..." instead of a blank panel.
     *  NOTE: never forward this to PrimeVue's own `loading` prop - that one makes the
     *  Select refuse to open at all, which is the exact bug we are fixing. */
    loading?: boolean;
    /** Message shown when the option list is empty (and not loading). */
    emptyMessage?: string;
}


const props = withDefaults(defineProps<InputGroupProps>(), {
    inputNumericMode: 'currency',
    required: true,
    rows: 3,
    autoResize: true,
    maxHeight: '200px',
    loading: false,
    emptyMessage: 'Sin opciones disponibles',
});

const emptyOptionsMessage = computed(() =>
    props.loading ? 'Cargando...' : props.emptyMessage,
);

/**
 * PrimeVue renders the Select trigger as a <span role="combobox">, which is not a
 * labelable element, so a native <label for> does nothing. Focus it by hand.
 */
const focusSelectFromLabel = () => {
    if (props.inputType !== 'select' && props.inputType !== 'multiselect') {
        return;
    }
    const el = document.getElementById(props.inputId) as HTMLElement | null;
    el?.focus();
};


const model = defineModel<string | number | boolean | null | undefined>();

const modelValue = computed({
    get() {
        return typeof model.value === 'string' ? model.value : '';
    },
    set(value: string) {
        model.value = value;
    },
});

const selectValue = computed({
    get() {
        return model.value ?? '';
    },
    set(value: string | number | boolean) {
        model.value = value;
    },
});

const dateValue = computed({
    get() {
        return model.value && moment(String(model.value), 'YYYY-MM-DD', true).isValid()
            ? moment.tz(String(model.value), 'YYYY-MM-DD', 'America/New_York').toDate()
            : null;
    },
    set(value: Date | null) {
        model.value = value ? moment.tz(value, 'America/New_York').format('YYYY-MM-DD') : '';
    },
});

/**
 * Los montos se escriben siempre en formato de EE. UU. ($2.48), sin depender del
 * idioma del navegador. PrimeVue solo acepta el separador decimal del locale, asi
 * que una coma se reenvia como punto para que tambien sirva en teclados en español.
 */
const acceptCommaAsDecimal = (event: KeyboardEvent) => {
    if (event.key !== ',' || !event.isTrusted) {
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.target?.dispatchEvent(new KeyboardEvent('keypress', { key: '.', bubbles: true, cancelable: true }));
};

const numericValue = computed({
    get() {
        if (typeof model.value === 'number') {
            return model.value;
        }
        return model.value && !isNaN(Number(model.value)) ? Number(model.value) : null;
    },
    set(value: number | null) {

        model.value = value !== null ? value : undefined;
    },
});

const switchValue = computed({
    get() {
        return model.value === true || model.value === 1 || model.value === '1';
    },
    set(value: boolean) {
        model.value = value;
    },
});

const hasValue = computed(() => {
    const value = model.value;

    if (props.inputType === 'multiselect') {
        return Array.isArray(value) && value.length > 0;
    }

    if (props.inputType === 'numeric') {
        return value !== null && value !== undefined && value !== '';
    }

    if (props.inputType === 'select') {
        return value !== null && value !== undefined && value !== '';
    }

    if (props.inputType === 'datepicker') {
        return value !== null && value !== undefined && value !== '';
    }

    if (props.inputType === 'switch') {
        return value !== null && value !== undefined;
    }

    if (typeof value === 'string') {
        return value.trim().length > 0;
    }

    return value !== null && value !== undefined;
});
</script>

<style scoped>
.switch-control {
    align-items: center;
    display: flex;
    gap: 0.75rem;
}

.switch-value {
    color: var(--p-surface-700);
    font-weight: 700;
}
</style>
