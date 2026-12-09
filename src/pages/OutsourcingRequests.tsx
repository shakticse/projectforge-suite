import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Search,
  Plus,
  Eye,
  Edit,
  Trash2,
  ArrowUpDown,
  Package,
  Hammer,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { purchaseRequestSimpleFormSchema } from "@/lib/validations";
import { outsourcingRequestService } from "@/services/outsourcingRequestService";
import { itemService } from "@/services/itemService";
import { useToast } from "@/hooks/use-toast";
import { vendorService, type Vendor } from "@/services/vendorService";
import { storeService } from "@/services/storeService";
import { workOrderGenerationService } from "@/services/workOrderGenerationService";
import { projectService } from "@/services/projectService";
import { bomService } from "@/services/bomService";
import { amountInWords } from "@/lib/purchaseOrderPdf";

/** Normalized row for the list table */
export interface OutsourcingRequestRow {
  id: string;
  osNo: string;
  name: string;
  bomId?: number | null;
  projectId?: number | null;
  projectName: string;
  createdBy: string;
  createdDate: string;
  status: string;
}

/** Catalog item from inventory API */
interface CatalogItem {
  id: string;
  name: string;
  unit?: string;
}

/** Line in create/edit form */
interface LineRow {
  key: string;
  itemId: string;
  itemName: string;
  unit?: string;
  quantity: number;
}

interface WorkOrderLine {
  id: number;
  itemId: number;
  itemName: string;
  unit?: string;
  requestedQty: number;
  pendingQty: number;
  allottedQty: number;
  unitPrice: string;
  discountPercent: string;
}

interface WorkOrderStoreOption {
  id: number;
  name: string;
  address: string;
}

interface ProjectOption {
  id: string;
  projectName: string;
}

interface BomOption {
  id: string;
  name: string;
}

/** Line item shown in View dialog (matches API line + status) */
export interface ViewLineItem {
  name: string;
  uom: string;
  qty: number;
  status: string;
}

function mapDetailItemsToViewLines(items: any): ViewLineItem[] {
  const arr = Array.isArray(items) ? items : [];
  return arr.map((it: any, i: number) => ({
    name: it.name ?? `Item ${i + 1}`,
    uom: it.uom ?? "",
    qty: Number(it.qty ?? 0) || 0,
    status: String(it.status ?? "Pending"),
  }));
}

function mapListResponse(data: any): OutsourcingRequestRow[] {
  const raw = Array.isArray(data) ? data : data?.data ?? [];
  return (raw as any[]).map((r) => ({
    id: String(r.id),
    osNo: String(r.osNo ?? r.osNumber ?? r.OSNumber ?? r.id ?? ""),
    name: r.name ?? "",
    bomId: Number(r.bomId ?? r.BomId) || null,
    projectId: Number(r.projectId ?? r.ProjectId) || null,
    projectName: r.projectName ?? r.ProjectName ?? "",
    createdBy: r.createdByUser ?? r.createdBy ?? "",
    createdDate: r.createdDate ?? "",
    status: r.status ?? "Pending",
  }));
}

function mapCatalogItem(raw: any): CatalogItem | null {
  const id = raw?.id ?? raw?.itemId ?? raw?.ItemId;
  if (id == null) return null;
  const name =
    raw.name ?? raw.itemName ?? raw.Name ?? raw.ItemName ?? String(id);
  return {
    id: String(id),
    name,
    unit: raw.unit ?? raw.uom ?? raw.Unit ?? raw.UOM,
  };
}

const itemsPerPage = 100;

export default function OutsourcingRequests() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rows, setRows] = useState<OutsourcingRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [projectBoms, setProjectBoms] = useState<BomOption[]>([]);
  const [bomsLoading, setBomsLoading] = useState(false);
  const [selectedBomId, setSelectedBomId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortColumn, setSortColumn] = useState<keyof OutsourcingRequestRow>("createdDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lineItems, setLineItems] = useState<LineRow[]>([]);
  const [itemQuery, setItemQuery] = useState("");
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [viewOpen, setViewOpen] = useState(false);
  const [viewRow, setViewRow] = useState<OutsourcingRequestRow | null>(null);
  const [viewLineItems, setViewLineItems] = useState<ViewLineItem[]>([]);
  const [viewDetailLoading, setViewDetailLoading] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<OutsourcingRequestRow | null>(null);
  const [editLineItems, setEditLineItems] = useState<LineRow[]>([]);
  const [editItemQuery, setEditItemQuery] = useState("");
  const [editCatalogOpen, setEditCatalogOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState<OutsourcingRequestRow | null>(null);
  const [deletingInProgress, setDeletingInProgress] = useState(false);

  const [workOrderOpen, setWorkOrderOpen] = useState(false);
  const [workOrderRequest, setWorkOrderRequest] = useState<OutsourcingRequestRow | null>(null);
  const [workOrderLines, setWorkOrderLines] = useState<WorkOrderLine[]>([]);
  const [workOrderLoading, setWorkOrderLoading] = useState(false);
  const [workOrderLoadError, setWorkOrderLoadError] = useState(false);
  const [workOrderSaving, setWorkOrderSaving] = useState(false);
  const [workOrderVendors, setWorkOrderVendors] = useState<Vendor[]>([]);
  const [workOrderStores, setWorkOrderStores] = useState<WorkOrderStoreOption[]>([]);
  const [workOrderVendorId, setWorkOrderVendorId] = useState("");
  const [workOrderDeliveryType, setWorkOrderDeliveryType] = useState<"Project" | "Store">("Project");
  const [workOrderProjectAddress, setWorkOrderProjectAddress] = useState("");
  const [workOrderStoreId, setWorkOrderStoreId] = useState("");
  const [workOrderFulfilmentDate, setWorkOrderFulfilmentDate] = useState("");
  const [workOrderGstRate, setWorkOrderGstRate] = useState("0");
  const [workOrderAdvancePaid, setWorkOrderAdvancePaid] = useState("0");
  const [workOrderPaymentTerms, setWorkOrderPaymentTerms] = useState("");

  const createSearchRef = useRef<HTMLDivElement>(null);
  const editSearchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (createSearchRef.current && !createSearchRef.current.contains(t)) setCatalogOpen(false);
      if (editSearchRef.current && !editSearchRef.current.contains(t)) setEditCatalogOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const form = useForm({
    resolver: yupResolver(purchaseRequestSimpleFormSchema),
    defaultValues: { requestName: "", description: "" },
  });

  const editForm = useForm({
    resolver: yupResolver(purchaseRequestSimpleFormSchema),
    defaultValues: { requestName: "", description: "" },
  });

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await outsourcingRequestService.getAll();
      setRows(mapListResponse(res));
    } catch (err: any) {
      toast({
        title: "Error",
        description: err?.response?.data?.message || err?.message || "Failed to load outsourcing requests",
        variant: "destructive",
      });
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  useEffect(() => {
    let active = true;
    projectService
      .getAllProjects()
      .then((response: any) => {
        const list = Array.isArray(response) ? response : response?.data ?? [];
        const options = (list as any[]).flatMap((project) => {
          const id = String(project.id ?? project.projectId ?? project.ProjectId ?? "");
          const projectName = project.projectName ?? project.ProjectName ?? project.name ?? project.Name;
          return id && projectName ? [{ id, projectName: String(projectName) }] : [];
        });
        if (active) setProjects(options);
      })
      .catch((error) => {
        console.error("Failed to load projects for outsourcing requests", error);
        toast({
          title: "Unable to load projects",
          description: "Projects could not be loaded. Please retry before creating an outsourcing request.",
          variant: "destructive",
        });
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    let active = true;
    setSelectedBomId("");
    setProjectBoms([]);
    if (!selectedProjectId) {
      setBomsLoading(false);
      return () => {
        active = false;
      };
    }

    setBomsLoading(true);
    bomService
      .getProjectBom(selectedProjectId)
      .then((response: any) => {
        const list = Array.isArray(response) ? response : response?.data ?? [];
        const options = (list as any[]).flatMap((bom) => {
          const id = String(bom.bomId ?? bom.BomId ?? bom.id ?? bom.Id ?? "");
          const name =
            bom.bomName ?? bom.BomName ?? bom.name ?? bom.Name ?? bom.description ?? bom.Description;
          return id ? [{ id, name: String(name || `BOM ${id}`) }] : [];
        });
        if (active) setProjectBoms(options);
      })
      .catch((error) => {
        console.error("Failed to load BOMs for selected project", error);
        if (active) {
          toast({
            title: "Unable to load BOMs",
            description: "BOMs for the selected project could not be loaded.",
            variant: "destructive",
          });
        }
      })
      .finally(() => {
        if (active) setBomsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedProjectId, toast]);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const res = await itemService.getAllItems();
      const list = Array.isArray(res) ? res : res?.data ?? [];
      const mapped = (list as any[])
        .map(mapCatalogItem)
        .filter(Boolean) as CatalogItem[];
      setCatalog(mapped);
    } catch {
      toast({
        title: "Warning",
        description: "Could not load items for search. You can still manage other fields.",
        variant: "destructive",
      });
      setCatalog([]);
    } finally {
      setLoadingCatalog(false);
    }
  }, [toast]);

  useEffect(() => {
    if (showCreatePanel || editOpen) {
      loadCatalog();
    }
  }, [showCreatePanel, editOpen, loadCatalog]);

  const filteredCatalog = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    if (!q) return catalog.slice(0, 50);
    return catalog
      .filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 50);
  }, [catalog, itemQuery]);

  const filteredEditCatalog = useMemo(() => {
    const q = editItemQuery.trim().toLowerCase();
    if (!q) return catalog.slice(0, 50);
    return catalog
      .filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 50);
  }, [catalog, editItemQuery]);

  const addLineItem = (item: CatalogItem, target: "create" | "edit") => {
    const add = (prev: LineRow[]) => {
      if (prev.some((l) => l.itemId === item.id)) return prev;
      return [
        ...prev,
        {
          key: `${item.id}-${Date.now()}`,
          itemId: item.id,
          itemName: item.name,
          unit: item.unit,
          quantity: 0,
        },
      ];
    };
    if (target === "create") {
      setLineItems(add);
      setItemQuery("");
      setCatalogOpen(false);
    } else {
      setEditLineItems(add);
      setEditItemQuery("");
      setEditCatalogOpen(false);
    }
  };

  const removeLine = (key: string, target: "create" | "edit") => {
    if (target === "create") {
      setLineItems((prev) => prev.filter((l) => l.key !== key));
    } else {
      setEditLineItems((prev) => prev.filter((l) => l.key !== key));
    }
  };

  const updateQty = (key: string, qty: number, target: "create" | "edit") => {
    const clamp = Math.max(0, Number.isFinite(qty) ? qty : 0);
    if (target === "create") {
      setLineItems((prev) =>
        prev.map((l) => (l.key === key ? { ...l, quantity: clamp } : l))
      );
    } else {
      setEditLineItems((prev) =>
        prev.map((l) => (l.key === key ? { ...l, quantity: clamp } : l))
      );
    }
  };

  const handleSort = (column: keyof OutsourcingRequestRow) => {
    if (sortColumn === column) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return rows.filter(
      (r) =>
        r.osNo.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
          r.projectName.toLowerCase().includes(q) ||
        r.createdBy.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      let av: any = a[sortColumn];
      let bv: any = b[sortColumn];
      if (sortColumn === "createdDate") {
        av = new Date(av).getTime() || 0;
        bv = new Date(bv).getTime() || 0;
      } else {
        av = String(av ?? "").toLowerCase();
        bv = String(bv ?? "").toLowerCase();
      }
      if (av < bv) return sortDirection === "asc" ? -1 : 1;
      if (av > bv) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
    return copy;
  }, [filteredRows, sortColumn, sortDirection]);

  const totalPages = Math.ceil(sortedRows.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedRows = sortedRows.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const onCreateSubmit = form.handleSubmit(async (data) => {
    if (!selectedProjectId || !selectedBomId) {
      toast({
        title: "Validation",
        description: "Select both a project and a BOM for this outsourcing request.",
        variant: "destructive",
      });
      return;
    }
    const validLines = lineItems.filter((l) => l.quantity > 0);
    if (lineItems.length === 0) {
      toast({
        title: "Validation",
        description: "Add at least one item to the outsourcing request.",
        variant: "destructive",
      });
      return;
    }
    if (validLines.length === 0) {
      toast({
        title: "Validation",
        description: "Set quantity greater than 0 for at least one item.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      await outsourcingRequestService.create({
        name: data.requestName,
        bomId: Number(selectedBomId),
        description: data.description || undefined,
        items: validLines.map((l) => ({
          itemId: l.itemId,
          quantity: l.quantity,
        })),
      });
      toast({ title: "Success", description: "Outsourcing request created successfully." });
      form.reset();
      setSelectedProjectId("");
      setSelectedBomId("");
      setLineItems([]);
      setShowCreatePanel(false);
      fetchList();
    } catch (err: any) {
      toast({
        title: "Error",
        description: err?.response?.data?.message || err?.message || "Failed to create outsourcing request",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  });

  const openView = async (row: OutsourcingRequestRow) => {
    setViewRow(row);
    setViewOpen(true);
    setViewDetailLoading(true);
    setViewLineItems([]);
    try {
      const detail: any = await outsourcingRequestService.getById(row.id);
      const raw = detail?.data ?? detail;
      setViewLineItems(mapDetailItemsToViewLines(raw));
    } catch (err: any) {
      toast({
        title: "Error",
        description:
          err?.response?.data?.message || err?.message || "Failed to load outsourcing request details",
        variant: "destructive",
      });
      setViewLineItems([]);
    } finally {
      setViewDetailLoading(false);
    }
  };

  const openWorkOrderForm = async (row: OutsourcingRequestRow) => {
    setWorkOrderRequest(row);
    setWorkOrderOpen(true);
    setWorkOrderLoading(true);
    setWorkOrderLines([]);
    setWorkOrderLoadError(false);
    setWorkOrderVendorId("");
    setWorkOrderDeliveryType("Project");
    setWorkOrderProjectAddress("");
    setWorkOrderStoreId("");
    setWorkOrderFulfilmentDate("");
    setWorkOrderGstRate("0");
    setWorkOrderAdvancePaid("0");
    setWorkOrderPaymentTerms("");

    try {
      const [detailResponse, vendorsResponse, storesResponse] = await Promise.all([
        outsourcingRequestService.getById(row.id),
        vendorService.getAll(),
        storeService.getAllStores(),
      ]);
      const detail = (detailResponse as any)?.data ?? detailResponse;
      const detailRows = Array.isArray(detail) ? detail : detail?.items ?? detail?.Items ?? [];
      const vendors = Array.isArray(vendorsResponse) ? vendorsResponse : [];
      const storeRows = Array.isArray(storesResponse)
        ? storesResponse
        : (storesResponse as any)?.data ?? (storesResponse as any)?.items ?? [];

      setWorkOrderVendors(vendors.filter((vendor) => vendor.status?.toLowerCase() === "active"));
      setWorkOrderStores(
        (storeRows as any[]).flatMap((store) => {
          const id = Number(store.id ?? store.Id ?? store.storeId ?? store.StoreId);
          if (!Number.isSafeInteger(id) || id <= 0) return [];
          const name = store.storeName ?? store.StoreName ?? store.name ?? store.Name ?? `Store ${id}`;
          const address = [
            store.storeAddress ?? store.StoreAddress,
            store.storeCity ?? store.StoreCity,
            store.storeState ?? store.StoreState,
            store.pincode ?? store.Pincode,
          ]
            .filter((part) => part != null && String(part).trim())
            .map(String)
            .join(", ");
          return [{ id, name: String(name), address }];
        }),
      );

      const firstDetail = detailRows[0];
      setWorkOrderProjectAddress(
        firstDetail?.projectAddress ??
          firstDetail?.ProjectAddress ??
          "",
      );
      setWorkOrderLines(
        (detailRows as any[]).map((item, index) => {
          const requestedQty = Number(item.qty ?? item.Qty ?? 0);
          return {
            id: Number(item.id ?? item.Id ?? index),
            itemId: Number(item.itemId ?? item.ItemId),
            itemName: item.name ?? item.Name ?? `Item ${item.itemId ?? item.ItemId ?? index + 1}`,
            unit: item.uom ?? item.UOM ?? item.unit ?? item.Unit,
            requestedQty,
            pendingQty: Number(item.pendingQty ?? item.PendingQty ?? requestedQty),
            allottedQty: Number(item.pendingQty ?? item.PendingQty ?? requestedQty),
            unitPrice: "",
            discountPercent: "0",
          };
        }),
      );
    } catch (error: any) {
      console.error("Failed to load work order form data", error);
      setWorkOrderLoadError(true);
      toast({
        title: "Unable to start work order",
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Could not load the outsourcing request, vendor, or delivery location details.",
        variant: "destructive",
      });
    } finally {
      setWorkOrderLoading(false);
    }
  };

  const updateWorkOrderLine = (id: number, field: "allottedQty" | "unitPrice" | "discountPercent", value: string) => {
    setWorkOrderLines((lines) =>
      lines.map((line) =>
        line.id === id
          ? {
              ...line,
              [field]: field === "allottedQty"               ? Math.max(0, Math.trunc(Number(value) || 0)) : value,
            }
          : line,
      ),
    );
  };

  const workOrderSubtotal = workOrderLines.reduce((total, line) => {
    const quantity = Number(line.allottedQty) || 0;
    const price = Number(line.unitPrice) || 0;
    const discount = Number(line.discountPercent) || 0;
    return total + Math.round((price * quantity * (1 - discount / 100) + Number.EPSILON) * 100) / 100;
  }, 0);
  const workOrderComponentRate = (Number(workOrderGstRate) || 0) / 2;
  const workOrderCgst = Math.round((workOrderSubtotal * workOrderComponentRate / 100 + Number.EPSILON) * 100) / 100;
  const workOrderSgst = workOrderCgst;
  const workOrderTotal = workOrderSubtotal + workOrderCgst + workOrderSgst;

  const submitWorkOrder = async () => {
    if (!workOrderRequest || workOrderLoading || workOrderSaving) return;
    if (!workOrderVendorId || !workOrderFulfilmentDate) {
      toast({
        title: "Missing information",
        description: "Select a vendor and fulfilment date.",
        variant: "destructive",
      });
      return;
    }
    if (workOrderDeliveryType === "Store" && !workOrderStoreId) {
      toast({
        title: "Missing delivery location",
        description: "Select a store for delivery.",
        variant: "destructive",
      });
      return;
    }
    const items = workOrderLines
      .filter((line) => line.allottedQty > 0)
      .map((line) => ({
        outsourceRequestItemId: line.id,
        itemId: line.itemId,
        allottedQty: Number(line.allottedQty),
        unitPrice: Number(line.unitPrice),
        discountPercent: Number(line.discountPercent),
      }));
    if (items.length === 0) {
      toast({
        title: "No items selected",
        description: "Allocate a quantity for at least one item.",
        variant: "destructive",
      });
      return;
    }
    if (workOrderLines.some((line) =>
      line.allottedQty > line.pendingQty ||
      (line.allottedQty > 0 &&
        (!Number.isFinite(Number(line.unitPrice)) ||
          Number(line.unitPrice) <= 0 ||
          !Number.isFinite(Number(line.discountPercent)) ||
          Number(line.discountPercent) < 0 ||
          Number(line.discountPercent) > 100))
    )) {
      toast({
        title: "Check item quantities and pricing",
        description: "Order quantities must not exceed pending quantities, unit prices must be positive, and discounts must be 0–100%.",
        variant: "destructive",
      });
      return;
    }
    const advancePaidAmount = Number(workOrderAdvancePaid);
    if (!Number.isFinite(advancePaidAmount) || advancePaidAmount < 0 || advancePaidAmount > workOrderTotal) {
      toast({
        title: "Invalid advance amount",
        description: "Advance paid must be between zero and the order total including GST.",
        variant: "destructive",
      });
      return;
    }

    setWorkOrderSaving(true);
    try {
      await workOrderGenerationService.createFromOutsourceRequest({
        outsourceRequestId: Number(workOrderRequest.id),
        vendorId: Number(workOrderVendorId),
        deliveryLocationType: workOrderDeliveryType,
        storeId: workOrderDeliveryType === "Store" ? Number(workOrderStoreId) : undefined,
        fulfilmentDate: workOrderFulfilmentDate,
        gstRate: Number(workOrderGstRate) || 0,
        cgstRate: workOrderComponentRate,
        sgstRate: workOrderComponentRate,
        advancePaidAmount,
        paymentTerms: workOrderPaymentTerms.trim() || undefined,
        description: workOrderRequest.name,
        items,
      });
      toast({ title: "Work order created", description: "The work order is now available on the Work Orders page." });
      setWorkOrderOpen(false);
      navigate("/work-orders");
    } catch (error: any) {
      console.error("Failed to create work order from outsourcing request", error);
      toast({
        title: "Unable to create work order",
        description:
          error?.response?.data?.message ||
          error?.response?.data ||
          error?.message ||
          "Please review the request and try again.",
        variant: "destructive",
      });
    } finally {
      setWorkOrderSaving(false);
    }
  };

  const openEdit = async (row: OutsourcingRequestRow) => {
    setEditing(row);
    setEditOpen(true);
    setSavingEdit(false);
    editForm.reset({ requestName: row.name, description: "" });
    setEditLineItems([]);
    setEditItemQuery("");
    try {
      const detail: any = await outsourcingRequestService.getById(row.id);
      const raw = detail?.data ?? detail;
      editForm.reset({
        requestName: raw?.name ?? raw?.requestName ?? row.name,
        description: raw?.description ?? raw?.Description ?? "",
      });
      const items = raw?.items ?? raw?.Items ?? raw?.lines ?? [];
      const arr = Array.isArray(items) ? items : [];
      setEditLineItems(
        arr.map((it: any, i: number) => ({
          key: String(it.itemId ?? it.id ?? i),
          itemId: String(it.itemId ?? it.id ?? i),
          itemName:
            it.itemName ?? it.name ?? it.ItemName ?? `Item ${it.itemId ?? i}`,
          unit: it.unit ?? it.uom,
          quantity: Number(it.quantity ?? it.qty ?? 0) || 0,
        }))
      );
    } catch {
      editForm.reset({ requestName: row.name, description: "" });
      toast({
        title: "Warning",
        description: "Could not load full details; edit name and add items.",
        variant: "destructive",
      });
    }
  };

  const onEditSubmit = editForm.handleSubmit(async (data) => {
    if (!editing) return;
    const validLines = editLineItems.filter((l) => l.quantity > 0);
    if (editLineItems.length === 0) {
      toast({
        title: "Validation",
        description: "Add at least one item.",
        variant: "destructive",
      });
      return;
    }
    if (validLines.length === 0) {
      toast({
        title: "Validation",
        description: "Set quantity greater than 0 for at least one item.",
        variant: "destructive",
      });
      return;
    }
    setSavingEdit(true);
    try {
      await outsourcingRequestService.update(editing.id, {
        name: data.requestName,
        description: data.description || undefined,
        items: validLines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
      });
      toast({ title: "Success", description: "Outsourcing request updated." });
      setEditOpen(false);
      setEditing(null);
      fetchList();
    } catch (err: any) {
      toast({
        title: "Error",
        description: err?.response?.data?.message || err?.message || "Failed to update",
        variant: "destructive",
      });
    } finally {
      setSavingEdit(false);
    }
  });

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingInProgress(true);
    try {
      await outsourcingRequestService.delete(deleting.id);
      toast({ title: "Deleted", description: "Outsourcing request removed." });
      setDeleteOpen(false);
      setDeleting(null);
      fetchList();
    } catch (err: any) {
      toast({
        title: "Error",
        description: err?.response?.data?.message || err?.message || "Failed to delete",
        variant: "destructive",
      });
    } finally {
      setDeletingInProgress(false);
    }
  };

  const getStatusVariant = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes("complete") || s.includes("approved")) return "default";
    if (s.includes("reject")) return "destructive";
    if (s.includes("progress")) return "secondary";
    return "outline";
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Outsourcing Request</h1>
          <p className="text-muted-foreground mt-1">
            Create and manage outsourcing requests and line items
          </p>
        </div>
        <Button
          size="lg"
          className="gap-2 shrink-0"
          onClick={() => {
            setShowCreatePanel((v) => !v);
            if (!showCreatePanel) {
              form.reset();
              setLineItems([]);
              setItemQuery("");
              setSelectedProjectId("");
            }
          }}
        >
          <Plus className="h-4 w-4" />
          Create Outsourcing Request
        </Button>
      </div>

      {/* Inline create form (panel in a Card / div) */}
      {showCreatePanel && (
        <Card className="glass-card border-primary/20">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">New Outsourcing Request</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setShowCreatePanel(false)} aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={onCreateSubmit} className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="requestName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Request Name *</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Q1 Materials" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="space-y-2">
                    <FormLabel>Project *</FormLabel>
                    <Select
                      value={selectedProjectId}
                      onValueChange={setSelectedProjectId}
                      disabled={projectsLoading || saving}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={projectsLoading ? "Loading projects..." : "Select project"} />
                      </SelectTrigger>
                      <SelectContent>
                        {projects.map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            {project.projectName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <FormLabel>BOM *</FormLabel>
                    <Select
                      value={selectedBomId}
                      onValueChange={setSelectedBomId}
                      disabled={!selectedProjectId || bomsLoading || saving}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            !selectedProjectId
                              ? "Select a project first"
                              : bomsLoading
                                ? "Loading BOMs..."
                                : projectBoms.length
                                  ? "Select BOM"
                                  : "No BOMs for this project"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {projectBoms.map((bom) => (
                          <SelectItem key={bom.id} value={bom.id}>
                            {bom.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea rows={3} placeholder="Optional notes" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-2">
                  <FormLabel>Add items</FormLabel>
                  <div ref={createSearchRef} className="relative max-w-md">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      className="pl-9"
                      placeholder="Search items by name..."
                      value={itemQuery}
                      onChange={(e) => {
                        setItemQuery(e.target.value);
                        setCatalogOpen(true);
                      }}
                      onFocus={() => setCatalogOpen(true)}
                      autoComplete="off"
                    />
                    {catalogOpen && (itemQuery || filteredCatalog.length > 0) && (
                      <div className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
                        {loadingCatalog ? (
                          <div className="p-3 text-sm text-muted-foreground">Loading items...</div>
                        ) : filteredCatalog.length === 0 ? (
                          <div className="p-3 text-sm text-muted-foreground">No matching items</div>
                        ) : (
                          filteredCatalog.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-muted"
                              onClick={() => addLineItem(item, "create")}
                            >
                              <span className="font-medium">{item.name}</span>
                              {item.unit && (
                                <span className="text-xs text-muted-foreground">UOM: {item.unit}</span>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Select an item to add it to the table. Quantity starts at 0; set amounts before submit.
                  </p>
                </div>

                {lineItems.length > 0 && (
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead className="w-24">UOM</TableHead>
                          <TableHead className="w-32 text-right">Quantity</TableHead>
                          <TableHead className="w-16 text-center"> </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lineItems.map((line) => (
                          <TableRow key={line.key}>
                            <TableCell className="font-medium">{line.itemName}</TableCell>
                            <TableCell className="text-muted-foreground">{line.unit ?? "—"}</TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                min={0}
                                className="ml-auto w-24 text-right"
                                value={line.quantity}
                                onChange={(e) =>
                                  updateQty(line.key, parseFloat(e.target.value) || 0, "create")
                                }
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => removeLine(line.key, "create")}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreatePanel(false)} disabled={saving}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Submit"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}

      <Card className="order-2 glass-card">
        <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border bg-muted/40 px-5 py-4">
          <CardTitle>Outsourcing Requests</CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by OS no, project, name, creator, status..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="h-9 pl-9" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 text-center text-sm text-muted-foreground">Loading outsourcing requests...</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border/50">
                    <TableHead className="h-12">
                      <Button
                        variant="ghost"
                        className="h-auto p-0 font-semibold hover:bg-transparent"
                        onClick={() => handleSort("osNo")}
                      >
                        OS No
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="h-12">Project</TableHead>
                    <TableHead className="h-12">
                      <Button
                        variant="ghost"
                        className="h-auto p-0 font-semibold hover:bg-transparent"
                        onClick={() => handleSort("name")}
                      >
                        Name
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="h-12">
                      <Button
                        variant="ghost"
                        className="h-auto p-0 font-semibold hover:bg-transparent"
                        onClick={() => handleSort("createdBy")}
                      >
                        Created By
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="h-12">
                      <Button
                        variant="ghost"
                        className="h-auto p-0 font-semibold hover:bg-transparent"
                        onClick={() => handleSort("createdDate")}
                      >
                        Created Date
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="h-12">
                      <Button
                        variant="ghost"
                        className="h-auto p-0 font-semibold hover:bg-transparent"
                        onClick={() => handleSort("status")}
                      >
                        Status
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="h-12 text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedRows.map((row) => (
                    <TableRow key={row.id} className="border-b border-border/50 hover:bg-muted/50">
                      <TableCell className="font-medium">{row.osNo}</TableCell>
                      <TableCell>{row.projectName || (row.projectId ? `Project ${row.projectId}` : "—")}</TableCell>
                      <TableCell>{row.name}</TableCell>
                      <TableCell>{row.createdBy}</TableCell>
                      <TableCell>
                        {row.createdDate
                          ? new Date(row.createdDate).toLocaleDateString()
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(row.status)}>{row.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => void openWorkOrderForm(row)}
                            aria-label="Create work order"
                            title="Create work order"
                          >
                            <Hammer className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openView(row)}
                            aria-label="View"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEdit(row)}
                            aria-label="Edit"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => {
                              setDeleting(row);
                              setDeleteOpen(true);
                            }}
                            aria-label="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="!hidden flex items-center justify-between border-t border-border/50 px-6 py-4">
              <div className="text-sm text-muted-foreground">
                Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, sortedRows.length)} of{" "}
                {sortedRows.length}
              </div>
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const pageNum = i + 1;
                    return (
                      <PaginationItem key={pageNum}>
                        <PaginationLink
                          onClick={() => setCurrentPage(pageNum)}
                          isActive={currentPage === pageNum}
                          className="cursor-pointer"
                        >
                          {pageNum}
                        </PaginationLink>
                      </PaginationItem>
                    );
                  })}
                  <PaginationItem>
                    <PaginationNext
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className={
                        currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </CardContent>
      </Card>

      {!loading && sortedRows.length === 0 && (
        <Card className="glass-card">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Package className="mb-4 h-12 w-12 text-muted-foreground" />
            <h3 className="mb-2 text-lg font-medium">No outsourcing requests</h3>
            <p className="mb-6 text-center text-muted-foreground">
              {searchTerm ? "Try a different search" : "Create your first outsourcing request using the button above"}
            </p>
          </CardContent>
        </Card>
      )}

      {/* View */}
      <Dialog
        open={viewOpen}
        onOpenChange={(open) => {
          setViewOpen(open);
          if (!open) {
            setViewRow(null);
            setViewLineItems([]);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Outsourcing Request Details</DialogTitle>
          </DialogHeader>
          {viewRow && (
            <div className="space-y-4 text-sm">
              <div className="grid gap-1 rounded-lg border bg-muted/30 p-3">
                <p>
                  <span className="text-muted-foreground">OS No:</span> {viewRow.osNo}
                </p>
                <p>
                  <span className="text-muted-foreground">Name:</span> {viewRow.name}
                </p>
                <p>
                  <span className="text-muted-foreground">Created By:</span> {viewRow.createdBy}
                </p>
                <p>
                  <span className="text-muted-foreground">Created:</span>{" "}
                  {viewRow.createdDate ? new Date(viewRow.createdDate).toLocaleString() : "—"}
                </p>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge variant={getStatusVariant(viewRow.status)}>{viewRow.status}</Badge>
                </p>
              </div>

              <div>
                <h4 className="mb-2 font-semibold text-foreground">Items</h4>
                {viewDetailLoading ? (
                  <div className="flex items-center justify-center py-10 text-muted-foreground">
                    <span className="animate-spin border-2 border-primary border-t-transparent rounded-full h-8 w-8" />
                    <span className="ml-3">Loading items…</span>
                  </div>
                ) : viewLineItems.length === 0 ? (
                  <p className="py-6 text-center text-muted-foreground">No line items for this request.</p>
                ) : (
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item name</TableHead>
                          <TableHead className="text-right w-28">Qty</TableHead>
                          <TableHead className="text-right w-28">Uom</TableHead>
                          <TableHead className="w-36">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {viewLineItems.map((line, idx) => (
                          <TableRow key={`${line.name}-${idx}`}>
                            <TableCell className="font-medium">{line.name}</TableCell>
                            <TableCell className="text-right tabular-nums">{line.qty}</TableCell>
                            <TableCell className="text-right tabular-nums">{line.uom}</TableCell>
                            <TableCell>
                              <Badge variant={getStatusVariant(line.status)}>{line.status}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit */}
      <Dialog open={editOpen} onOpenChange={(open) => { if (!savingEdit) setEditOpen(open); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Outsourcing Request</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={onEditSubmit} className="space-y-4">
              <FormField
                control={editForm.control}
                name="requestName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Request Name *</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea rows={3} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="space-y-2">
                <FormLabel>Add items</FormLabel>
                <div ref={editSearchRef} className="relative max-w-md">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Search items..."
                    value={editItemQuery}
                    onChange={(e) => {
                      setEditItemQuery(e.target.value);
                      setEditCatalogOpen(true);
                    }}
                    onFocus={() => setEditCatalogOpen(true)}
                  />
                  {editCatalogOpen && (editItemQuery || filteredEditCatalog.length > 0) && (
                    <div className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover shadow-md">
                      {filteredEditCatalog.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-muted"
                          onClick={() => addLineItem(item, "edit")}
                        >
                          <span className="font-medium">{item.name}</span>
                          {item.unit && (
                            <span className="text-xs text-muted-foreground">UOM: {item.unit}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {editLineItems.length > 0 && (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead>UOM</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {editLineItems.map((line) => (
                        <TableRow key={line.key}>
                          <TableCell>{line.itemName}</TableCell>
                          <TableCell>{line.unit ?? "—"}</TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min={0}
                              className="ml-auto w-24"
                              value={line.quantity}
                              onChange={(e) =>
                                updateQty(line.key, parseFloat(e.target.value) || 0, "edit")
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeLine(line.key, "edit")}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={savingEdit}>
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {workOrderOpen && workOrderRequest && (
        <Card className="order-1 glass-card border-primary/20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg">
                  Generate Work Order
                </CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  Create a vendor order from outsourcing request {workOrderRequest.osNo}.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setWorkOrderOpen(false)}
                disabled={workOrderSaving}
                aria-label="Close work order form"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-muted-foreground">Request</p>
                <p className="font-medium">{workOrderRequest.osNo}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Request Name</p>
                <p className="font-medium">{workOrderRequest.name || "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Project</p>
                <p className="font-medium">{workOrderRequest.projectName || "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">BOM</p>
                <p className="font-medium">
                  {workOrderRequest.bomId ? `BOM #${workOrderRequest.bomId}` : "—"}
                </p>
              </div>
            </div>

            {workOrderLoading ? (
              <div className="rounded-md border py-10 text-center text-sm text-muted-foreground">
                Loading request items, vendors, and delivery locations...
              </div>
            ) : workOrderLoadError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-6 text-center">
                <p className="font-medium">Unable to load work order details.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Check the request and API connection, then try again.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4"
                  onClick={() => void openWorkOrderForm(workOrderRequest)}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <section className="space-y-3">
                  <h3 className="font-semibold">Order Details</h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-2">
                      <Label>Vendor *</Label>
                      <Select
                        value={workOrderVendorId}
                        onValueChange={setWorkOrderVendorId}
                        disabled={workOrderSaving}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select vendor" />
                        </SelectTrigger>
                        <SelectContent>
                          {workOrderVendors.map((vendor) => (
                            <SelectItem key={vendor.id} value={String(vendor.id)}>
                              {vendor.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Fulfilment Date *</Label>
                      <Input
                        type="date"
                        value={workOrderFulfilmentDate}
                        onChange={(event) => setWorkOrderFulfilmentDate(event.target.value)}
                        disabled={workOrderSaving}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Delivery Location</Label>
                      <Select
                        value={workOrderDeliveryType}
                        onValueChange={(value: "Project" | "Store") => {
                          setWorkOrderDeliveryType(value);
                          setWorkOrderStoreId("");
                        }}
                        disabled={workOrderSaving}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Project">Project</SelectItem>
                          <SelectItem value="Store">Store</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {workOrderDeliveryType === "Project" ? (
                      <div className="space-y-2 sm:col-span-2">
                        <Label>Project Delivery Address</Label>
                        <p className="min-h-10 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                          {workOrderProjectAddress || "No project address is available. Select a store instead."}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 sm:col-span-2">
                        <Label>Store *</Label>
                        <Select
                          value={workOrderStoreId}
                          onValueChange={setWorkOrderStoreId}
                          disabled={workOrderSaving}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select delivery store" />
                          </SelectTrigger>
                          <SelectContent>
                            {workOrderStores.map((store) => (
                              <SelectItem key={store.id} value={String(store.id)}>
                                {store.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {workOrderStores.find((store) => String(store.id) === workOrderStoreId)?.address && (
                          <p className="text-xs text-muted-foreground">
                            {workOrderStores.find((store) => String(store.id) === workOrderStoreId)?.address}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                      <Label>Payment Terms</Label>
                      <Textarea
                        rows={2}
                        placeholder="Enter payment terms"
                        value={workOrderPaymentTerms}
                        onChange={(event) => setWorkOrderPaymentTerms(event.target.value)}
                        disabled={workOrderSaving}
                      />
                    </div>
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="font-semibold">Work Order Items</h3>
                  <div className="overflow-hidden rounded-md border">
                    <div className="overflow-x-auto">
                      <Table className="min-w-[1100px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Item</TableHead>
                            <TableHead>UOM</TableHead>
                            <TableHead className="text-right">Requested Qty</TableHead>
                            <TableHead className="text-right">Pending Qty</TableHead>
                            <TableHead className="w-28 text-right">Order Qty</TableHead>
                            <TableHead className="w-32 text-right">Vendor Price</TableHead>
                            <TableHead className="w-28 text-right">Discount %</TableHead>
                            <TableHead className="text-right">Row Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {workOrderLines.map((line) => {
                            const lineTotal =
                              Math.round(
                                (Number(line.unitPrice || 0) *
                                  line.allottedQty *
                                  (1 - Number(line.discountPercent || 0) / 100) +
                                  Number.EPSILON) *
                                  100,
                              ) / 100;
                            return (
                              <TableRow key={line.id}>
                                <TableCell className="font-medium">{line.itemName}</TableCell>
                                <TableCell>{line.unit || "—"}</TableCell>
                                <TableCell className="text-right">{line.requestedQty}</TableCell>
                                <TableCell className="text-right">{line.pendingQty}</TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    min={0}
                                    max={line.pendingQty}
                                    step={1}
                                    className="ml-auto w-24 text-right"
                                    value={line.allottedQty}
                                    onChange={(event) =>
                                      updateWorkOrderLine(line.id, "allottedQty", event.target.value)
                                    }
                                    disabled={workOrderSaving || line.pendingQty <= 0}
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    min={0.01}
                                    step="0.01"
                                    className="ml-auto w-28 text-right"
                                    value={line.unitPrice}
                                    onChange={(event) =>
                                      updateWorkOrderLine(line.id, "unitPrice", event.target.value)
                                    }
                                    disabled={workOrderSaving || line.allottedQty <= 0}
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.01"
                                    className="ml-auto w-24 text-right"
                                    value={line.discountPercent}
                                    onChange={(event) =>
                                      updateWorkOrderLine(line.id, "discountPercent", event.target.value)
                                    }
                                    disabled={workOrderSaving || line.allottedQty <= 0}
                                  />
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{lineTotal.toFixed(2)}</TableCell>
                              </TableRow>
                            );
                          })}
                          {workOrderLines.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                                No outsourcing request items are available.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="border-t bg-muted/20 px-4 py-4">
                      <div className="ml-auto w-full space-y-2 text-sm sm:max-w-sm">
                        <div className="flex justify-between gap-4">
                          <span>Total Amount</span>
                          <span className="tabular-nums">{workOrderSubtotal.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <Label htmlFor="work-order-advance-paid">Advance Paid</Label>
                          <Input
                            id="work-order-advance-paid"
                            type="number"
                            min={0}
                            step="0.01"
                            className="w-28 text-right"
                            value={workOrderAdvancePaid}
                            onChange={(event) => setWorkOrderAdvancePaid(event.target.value)}
                            disabled={workOrderSaving}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <Label htmlFor="work-order-gst-rate">GST Rate (%)</Label>
                          <Input
                            id="work-order-gst-rate"
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            className="w-28 text-right"
                            value={workOrderGstRate}
                            onChange={(event) => setWorkOrderGstRate(event.target.value)}
                            disabled={workOrderSaving}
                          />
                        </div>
                        <div className="flex justify-between gap-4">
                          <span>CGST ({workOrderComponentRate}%)</span>
                          <span className="tabular-nums">{workOrderCgst.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span>SGST ({workOrderComponentRate}%)</span>
                          <span className="tabular-nums">{workOrderSgst.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
                          <span>Net Amount</span>
                          <span className="tabular-nums">{workOrderTotal.toFixed(2)}</span>
                        </div>
                        <p className="text-right text-xs text-muted-foreground">
                          {amountInWords(workOrderTotal)}
                        </p>
                        <div className="flex justify-between gap-4 font-medium">
                          <span>Balance Due</span>
                          <span className="tabular-nums">
                            {(workOrderTotal - (Number(workOrderAdvancePaid) || 0)).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                  <Button
                    variant="outline"
                    onClick={() => setWorkOrderOpen(false)}
                    disabled={workOrderSaving}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => void submitWorkOrder()}
                    disabled={workOrderLoading || workOrderSaving || workOrderLines.length === 0}
                  >
                    {workOrderSaving ? "Creating..." : "Create Work Order"}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Delete */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete outsourcing request?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete <strong>{deleting?.name}</strong> ({deleting?.osNo}).
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deletingInProgress}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deletingInProgress}>
              {deletingInProgress ? "Deleting..." : "Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
