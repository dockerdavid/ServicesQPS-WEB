import type { MetaPagination } from "../meta-pagination.interface";


export interface Communities {
    data: Community[];
    meta: MetaPagination;
}

export interface Community {
    id: string;
    communityName: string;
    showInReports: boolean;
    /** El complex exige usar cera (wax) en sus servicios. */
    useWax?: boolean;
    /** Las comunidades inactivas no aparecen al crear servicios. */
    isActive: boolean;
    /** Vendedor asociado que consiguió el complex (null si no lo trajo nadie). */
    vendorUserId: string | null;
    vendorUser: { id: string; name: string } | null;
    vendorCommissionRate: string | null;
    /** Vendedores vigentes con su porcentaje (solo lo recibe la oficina). */
    vendors?: CommunityVendor[];
    /** TypeORM devuelve las columnas decimal como string. */
    latitude: string | null;
    longitude: string | null;
    // Contactos del complex que el cleaner puede llamar desde la app.
    maintenanceSupervisorName?: string | null;
    maintenanceSupervisorPhone?: string | null;
    technicianName?: string | null;
    technicianPhone?: string | null;
    managerContactName?: string | null;
    managerContactPhone?: string | null;
    showContactsInApp?: boolean;
    gateCode?: string | null;
    buildingCode?: string | null;
    wifiName?: string | null;
    wifiPassword?: string | null;
    /** Managers y supervisores no pueden elegir hora en los servicios (quedan a las 00:00). */
    lockScheduleForStaff?: boolean;
    createdAt: Date;
    updatedAt: Date;
    managerUser: User | null;
    supervisorUser: User | null;
    company: Company;
}

export interface CommunityVendor {
    vendorUserId: string;
    /** 0.2 = 20% de lo facturado. */
    rate: number;
    /** Desde qué fecha rige (YYYY-MM-DD). */
    from: string;
    name?: string;
}

/** Lo que se envía al API; avisa si quedó una fila sin vendedor. */
export const pickCommunityVendors = (vendors: CommunityVendor[]): CommunityVendor[] => {
    if (vendors.some((v) => !v.vendorUserId)) {
        const message = 'Elige el vendedor o quita la fila vacía.';
        throw Object.assign(new Error(message), { userMessage: message });
    }
    return vendors.map(({ vendorUserId, rate, from }) => ({ vendorUserId: String(vendorUserId), rate, from }));
};

export interface NewCommunity {
    communityName: string;
    showInReports: boolean;
    useWax?: boolean;
    isActive?: boolean;
    vendors?: CommunityVendor[];
    latitude?: number | null;
    longitude?: number | null;
    maintenanceSupervisorName?: string | null;
    maintenanceSupervisorPhone?: string | null;
    technicianName?: string | null;
    technicianPhone?: string | null;
    managerContactName?: string | null;
    managerContactPhone?: string | null;
    showContactsInApp?: boolean;
    gateCode?: string | null;
    buildingCode?: string | null;
    wifiName?: string | null;
    wifiPassword?: string | null;
    lockScheduleForStaff?: boolean;
    managerUserId: string | null;
    supervisorUserId: string | null;
    companyId: string;
    id: string;
}

/** Contactos del complex (datos libres, no usuarios del sistema). */
export interface CommunityContacts {
    maintenanceSupervisorName: string | null;
    maintenanceSupervisorPhone: string | null;
    technicianName: string | null;
    technicianPhone: string | null;
    managerContactName: string | null;
    managerContactPhone: string | null;
    showContactsInApp: boolean;
    /** Claves de acceso: solo las ven staff, la cleaner asignada (servicio aceptado) y la QA. */
    gateCode: string | null;
    buildingCode: string | null;
    /** Wi-Fi del complex: la cleaner lo ve en la app al iniciar el servicio. */
    wifiName: string | null;
    wifiPassword: string | null;
}

export const emptyCommunityContacts = (): CommunityContacts => ({
    maintenanceSupervisorName: null,
    maintenanceSupervisorPhone: null,
    technicianName: null,
    technicianPhone: null,
    managerContactName: null,
    managerContactPhone: null,
    showContactsInApp: false,
    gateCode: null,
    buildingCode: null,
    wifiName: null,
    wifiPassword: null,
});

export const pickCommunityContacts = (source: Partial<CommunityContacts>): CommunityContacts => ({
    maintenanceSupervisorName: source.maintenanceSupervisorName ?? null,
    maintenanceSupervisorPhone: source.maintenanceSupervisorPhone ?? null,
    technicianName: source.technicianName ?? null,
    technicianPhone: source.technicianPhone ?? null,
    managerContactName: source.managerContactName ?? null,
    managerContactPhone: source.managerContactPhone ?? null,
    showContactsInApp: source.showContactsInApp ?? false,
    gateCode: source.gateCode?.trim() || null,
    buildingCode: source.buildingCode?.trim() || null,
    wifiName: source.wifiName?.trim() || null,
    wifiPassword: source.wifiPassword?.trim() || null,
});

export interface Company {
    id: string;
    companyName: string;
}

export interface User {
    id: string;
    name: string;
    email: string;
    phoneNumber: string;
    role: Role;
}

export interface Role {
    id: string;
    name: Name;
}

export enum Name {
    Manager = "Manager",
    SuperAdmin = "super_admin",
}
