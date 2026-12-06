import api from "@/lib/api";

export interface WorkOrderGenerationItem {
  workOrderItemId?: number;
  outsourceRequestItemId?: number;
  itemId: number;
  allottedQty: number;
  unitPrice: number;
  discountPercent: number;
}

export interface WorkOrderGenerationPayload {
  workOrderId?: number;
  outsourceRequestId?: number;
  vendorId: number;
  deliveryLocationType: "Project" | "Store";
  storeId?: number;
  fulfilmentDate: string;
  gstRate: number;
  cgstRate: number;
  sgstRate: number;
  advancePaidAmount: number;
  paymentTerms?: string;
  description?: string;
  items: WorkOrderGenerationItem[];
}

export interface GeneratedWorkOrderItemRecord {
  id: number;
  workOrderItemId: number;
  outsourceRequestItemId?: number | null;
  itemId: number;
  itemName: string;
  unit?: string | null;
  quantity: number;
  allottedQty: number;
  vendorPrice: number;
  discountPercent: number;
  totalPrice: number;
}

export interface GeneratedWorkOrderRecord {
  id: number;
  workOrderId?: number | null;
  outsourceRequestId?: number | null;
  sourceRequestId: number;
  sourceType: string;
  projectId?: number | null;
  projectName?: string | null;
  vendorId: number;
  vendorName?: string | null;
  vendorContactPerson?: string | null;
  vendorEmail?: string | null;
  vendorPhone?: string | null;
  description?: string | null;
  orderDate?: string | null;
  fulfilmentDate?: string | null;
  deliveryLocationType?: string | null;
  deliveryStoreId?: number | null;
  deliveryAddress?: string | null;
  totalAmount: number;
  gstRate: number;
  cgstRate: number;
  sgstRate: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  netAmount: number;
  advancePaidAmount: number;
  paymentTerms?: string | null;
  createdBy?: string | null;
  itemCount: number;
  items: GeneratedWorkOrderItemRecord[];
}

export const workOrderGenerationService = {
  async getAll(): Promise<GeneratedWorkOrderRecord[]> {
    const response = await api.get<GeneratedWorkOrderRecord[]>("/api/WorkOrderGeneration");
    return response.data;
  },

  async getById(id: number): Promise<GeneratedWorkOrderRecord> {
    const response = await api.get<GeneratedWorkOrderRecord>(`/api/WorkOrderGeneration/${id}`);
    return response.data;
  },

  async create(data: WorkOrderGenerationPayload) {
    const response = await api.post("/api/WorkOrderGeneration", data);
    return response.data;
  },

  async createFromOutsourceRequest(data: WorkOrderGenerationPayload) {
    const response = await api.post("/api/WorkOrderGeneration/from-outsourcing-request", data);
    return response.data;
  },
};
