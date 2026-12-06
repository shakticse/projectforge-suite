import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { Plus, Search, Trash2, ChevronLeft, ChevronRight, ArrowUpDown, Check, ChevronsUpDown, Edit, Hammer, X } from "lucide-react";
import { toast } from "sonner";
import * as yup from "yup";
import { serviceListService } from "@/services/serviceListService";
import { workOrderService } from "@/services/workOrderService";
import { workOrderGenerationService } from "@/services/workOrderGenerationService";
import { projectService } from "@/services/projectService";
import { vendorService, type Vendor } from "@/services/vendorService";
import { storeService } from "@/services/storeService";
import { formatDateTime } from "@/lib/utils";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";

interface WorkOrderRequestItem {
  id: string;
  serviceId: string;
  serviceName: string;
  category?: string;
  uom?: string;
  qty: number;
}

interface WorkOrderStoreOption {
  id: number;
  name: string;
  address: string;
}

interface WorkOrderRequest {
  id: string;
  requestNumber: string;
  createddBy: string;
  projectName: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'In Progress' | 'Completed';
  createdBy: string;
  updatedBy: string;
  createdDate: string;
  updatedDate: string;
  items: WorkOrderRequestItem[];
  totalItems: number;
}

interface ServiceOption {
  id: string;
  name: string;
  category?: string;
  uom?: string;
}

interface WorkOrderGenerationLine {
  key: string;
  workOrderItemId: number;
  itemId: number;
  itemName: string;
  category?: string;
  uom?: string;
  referencePrice?: number;
  requestedQty: number;
  pendingQty: number;
  allottedQty: number;
  unitPrice: string;
  discountPercent: string;
}

const workOrderRequestSchema = yup.object({
  project: yup.string().required("Project is required"),
  description: yup.string().nullable(),
  items: yup.array().nullable(),
});



export default function WorkOrderRequests() {
  const { user } = useAuth();
  const [workOrderRequests, setWorkOrderRequests] = useState<WorkOrderRequest[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<string>("requestDate");
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<{ id: string; projectName: string }[]>([]);
  const [openPopovers, setOpenPopovers] = useState<Record<number, boolean>>({});
  const [popoverSearchQueries, setPopoverSearchQueries] = useState<Record<number, string>>({});
  const [servicesOptions, setServicesOptions] = useState<ServiceOption[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [editingRequest, setEditingRequest] = useState<WorkOrderRequest | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRequest, setDeletingRequest] = useState<WorkOrderRequest | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [popupMessage, setPopupMessage] = useState<{ type: 'success' | 'error' | null; text: string }>({ type: null, text: '' });
  const [deletePopupMessage, setDeletePopupMessage] = useState<{ type: 'error' | null; text: string }>({ type: null, text: '' });
  const [generationOpen, setGenerationOpen] = useState(false);
  const [generationRequest, setGenerationRequest] = useState<WorkOrderRequest | null>(null);
  const [generationLines, setGenerationLines] = useState<WorkOrderGenerationLine[]>([]);
  const [generationLoading, setGenerationLoading] = useState(false);
  const [generationSaving, setGenerationSaving] = useState(false);
  const [generationError, setGenerationError] = useState(false);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(true);
  const [stores, setStores] = useState<WorkOrderStoreOption[]>([]);
  const [storesLoading, setStoresLoading] = useState(true);
  const [generationVendorId, setGenerationVendorId] = useState("");
  const [generationDeliveryLocationType, setGenerationDeliveryLocationType] = useState<"Project" | "Store">("Project");
  const [generationProjectAddress, setGenerationProjectAddress] = useState("");
  const [generationStoreId, setGenerationStoreId] = useState("");
  const [generationFulfilmentDate, setGenerationFulfilmentDate] = useState("");
  const [generationGstRate, setGenerationGstRate] = useState("0");
  const [generationAdvancePaid, setGenerationAdvancePaid] = useState("0");
  const [generationPaymentTerms, setGenerationPaymentTerms] = useState("");

  const form = useForm({
    resolver: yupResolver(workOrderRequestSchema),
    defaultValues: {
      project: "",
      description: "",
      items: [],
    },
  });

  const [formItems, setFormItems] = useState<Array<{
    id: number;
    serviceId: string;
    serviceName: string;
    category: string;
    uom: string;
    qty: number;
  }>>([]);

  const fetchWorkOrderRequests = async () => {
    setLoadingRequests(true);
    try {
      const list: any = await workOrderService.getAll();
      setWorkOrderRequests(list || []);
    } catch (err) {
      console.error('Failed to fetch work orders', err);
      toast.error('Failed to load work orders');
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    const fetchAll = async () => {
       try {
        const projRes: any = await projectService.getAllProjects();
        setProjects(projRes || []);
      } catch (err) {
        console.error("Failed to fetch projects", err);
      }
      try {
        const services: any = await serviceListService.getAllServices();
        setServicesOptions(services || []);
      } catch (err) {
        console.error('Failed to fetch services', err);
      }
      try {
        const availableVendors = await vendorService.getAll();
        setVendors(availableVendors.filter(vendor => vendor.status.toLowerCase() === "active"));
      } catch (err) {
        console.error("Failed to fetch vendors for work order generation", err);
        toast.error("Failed to load vendors");
      } finally {
        setVendorsLoading(false);
      }
      try {
        const response: any = await storeService.getAllStores();
        const rows = Array.isArray(response)
          ? response
          : response?.data ?? response?.items ?? [];
        setStores(rows.flatMap((store: any) => {
          const id = Number(store.id ?? store.Id ?? store.storeId ?? store.StoreId);
          if (!Number.isSafeInteger(id) || id <= 0) return [];
          const name = store.storeName ?? store.StoreName ?? store.name ?? store.Name ?? `Store ${id}`;
          const address = [
            store.storeAddress ?? store.StoreAddress,
            store.storeCity ?? store.StoreCity,
            store.storeState ?? store.StoreState,
            store.pincode ?? store.Pincode,
          ].filter((part) => part != null && String(part).trim()).map(String).join(", ");
          return [{ id, name: String(name), address }];
        }));
      } catch (err) {
        console.error("Failed to fetch stores for work order delivery", err);
        toast.error("Failed to load stores");
      } finally {
        setStoresLoading(false);
      }

      await fetchWorkOrderRequests();
    };

    fetchAll();
  }, []);

  useEffect(() => {
    form.setValue("items", formItems);
  }, [formItems, form]);

  const addNewRow = () => {
    const newId = formItems.length > 0 ? Math.max(...formItems.map(item => item.id)) + 1 : 1;
    setFormItems([...formItems, { 
      id: newId, 
      serviceId: "", 
      serviceName: "",
      category: "", 
      uom: "", 
      qty: 1
    }]);
  };

  const removeRow = (id: number) => {
    setFormItems(formItems.filter(item => item.id !== id));
  };

  const updateFormItem = (id: number, field: string, value: any) => {
    setFormItems(currentItems => {
      const updatedItems = [...currentItems];
      const itemIndex = updatedItems.findIndex(item => item.id === id);

      if (itemIndex === -1) return currentItems;

      const updated = { ...updatedItems[itemIndex], [field]: value } as any;

      if (field === 'serviceId') {
        const selected = servicesOptions.find(s => s.id === value);
        if (selected) {
          updated.serviceName = selected.name;
          updated.category = selected.category || '';
          updated.uom = selected.uom || '';
        }

        // Close the popover
        setOpenPopovers(prev => ({ ...prev, [id]: false }));
      }

      if (field === 'qty') {
        updated.qty = value;
      }

      updatedItems[itemIndex] = updated;
      return updatedItems;
    });
  };

  const onSubmit = async (data: any) => {
    console.log("Form submitted with data:", data);
    console.log("FormItems state:", formItems);
    
    if (formItems.length === 0) {
      toast.error("Please add at least one item");
      return;
    }

    const itemsWithService = formItems.filter(item => item.serviceId);
    if (itemsWithService.length === 0) {
      toast.error("Please select a service for all items");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        createdBy: user?.email,
        projectId: data.project,
        description: data.description,
        items: itemsWithService.map((item) => ({
          itemId: item.serviceId,
          qty: item.qty,
        })),
      };

      console.log("Submitting payload:", payload);
      
      if (editingRequest) {
        const updated = await workOrderService.update(editingRequest.id, payload);
        console.log("Update response:", updated);
        toast.success("Work request updated successfully!");
        setEditingRequest(null);
        setPopupMessage({ type: null, text: '' });
      } else {
        const created = await workOrderService.create(payload);
        console.log("Create response:", created);
        toast.success("Work request created successfully!");
        setPopupMessage({ type: null, text: '' });
      }

      // refresh list
      await fetchWorkOrderRequests();
      setOpen(false);
      form.reset();
      setFormItems([]);
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || 'Failed to save work request';
      setPopupMessage({ type: 'error', text: String(msg) });
      toast.error(String(msg));
      console.error("Error saving work request:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = async (request: WorkOrderRequest) => {
    try {
      const woDetails: any = await workOrderService.getById(request.id);

      // 1. Project Lookup (Optimized)
      let projectId: string | number = woDetails.projectId;
      if (!projectId && woDetails.projectName) {
        const targetName = woDetails.projectName.toLowerCase();
        projectId = projects.find(p => p.projectName.toLowerCase() == targetName)?.id || '';
      }

      // Ensure projectId is a string for form value
      const projectIdStr = projectId?.toString() || '';
      
      // 2. Populate form items from work order items
      const newFormItems: typeof formItems = [];
      if (woDetails.items && Array.isArray(woDetails.items)) {
        woDetails.items.forEach((item: any, index: number) => {
          // Find the service by itemId
          const service = servicesOptions.find(s => s.id == item.itemId);
          
          newFormItems.push({
            id: index + 1,
            serviceId: item.itemId,
            serviceName: service?.name || '',
            category: service?.category || '',
            uom: service?.uom || '',
            qty: item.qty || 1,
          });
        });
      }

      // Reset form with project data
      form.reset({
        project: projectIdStr,
        description: woDetails.description || '',
        items: [],
      });

      // Set form items
      setFormItems(newFormItems);
      
      setEditingRequest(woDetails);
      setPopupMessage({ type: null, text: '' });
      setOpen(true);
    } catch (error) {
      console.error("Error fetching work request details:", error);
      toast.error("Failed to load work request details");
    }
  };

  const handleDelete = (request: WorkOrderRequest) => {
    setDeletingRequest(request);
    setIsDeleteOpen(true);
  };

  const handleGenerateWorkOrder = async (request: WorkOrderRequest) => {
    setGenerationRequest(request);
    setGenerationOpen(true);
    setGenerationVendorId("");
    setGenerationFulfilmentDate("");
    setGenerationGstRate("0");
    setGenerationAdvancePaid("0");
    setGenerationPaymentTerms("");
    setGenerationLoading(true);
    setGenerationError(false);
    setGenerationLines([]);
    setGenerationDeliveryLocationType("Project");
    setGenerationProjectAddress("");
    setGenerationStoreId("");
    try {
      const details: any = await workOrderService.getById(request.id);
      const projectId = Number(details?.projectId ?? details?.ProjectId);
      if (Number.isSafeInteger(projectId) && projectId > 0) {
        try {
          const projectResponse: any = await projectService.getProjectById(projectId);
          const project = projectResponse?.data ?? projectResponse?.project ?? projectResponse?.Project ?? projectResponse;
          setGenerationProjectAddress([
            project?.address ?? project?.Address,
            project?.state ?? project?.State,
            project?.pincode ?? project?.Pincode,
          ].filter((part: unknown) => part != null && String(part).trim()).map(String).join(", "));
        } catch (error) {
          console.error("Failed to load work order project delivery address", error);
          toast.error("Could not load the project delivery address");
        }
      } else {
        throw new Error("Work request is missing a valid project ID.");
      }
      const rawItems = Array.isArray(details?.items) ? details.items : [];
      const lines = rawItems.map((item: any, index: number) => {
        const workOrderItemId = Number(item.id ?? item.Id);
        const itemId = Number(item.itemId ?? item.ItemId);
        const requestedQty = Number(item.qty ?? item.Qty);
        const pendingQty = Number(item.pendingQty ?? item.PendingQty ?? requestedQty);
        const service = servicesOptions.find(
          (option) => String(option.id) === String(itemId)
        );
        return {
          key: String(workOrderItemId || index),
          workOrderItemId,
          itemId,
          itemName: item.itemName ?? item.ItemName ?? service?.name ?? `Item ${itemId}`,
          category: item.category ?? item.Category ?? service?.category ?? "",
          uom: item.uom ?? item.Uom ?? item.UOM ?? service?.uom ?? "",
          referencePrice: Number(item.price ?? item.Price ?? item.itemPrice ?? item.ItemPrice) || undefined,
          requestedQty,
          pendingQty,
          allottedQty: pendingQty,
          unitPrice: "",
          discountPercent: "0",
        };
      });
      if (
        lines.some(
          (line) =>
            !Number.isSafeInteger(line.workOrderItemId) ||
            line.workOrderItemId <= 0 ||
            !Number.isSafeInteger(line.itemId) ||
            line.itemId <= 0 ||
            !Number.isSafeInteger(line.requestedQty) ||
            line.requestedQty < 0 ||
            !Number.isSafeInteger(line.pendingQty) ||
            line.pendingQty < 0 ||
            line.pendingQty > line.requestedQty
        )
      ) {
        throw new Error("Work request items are missing valid row IDs or requested quantities.");
      }
      setGenerationLines(lines.filter((line) => line.pendingQty > 0));
    } catch (error: any) {
      setGenerationError(true);
      toast.error(
        error?.response?.data?.message ||
        error?.message ||
        "Failed to load work request items."
      );
    } finally {
      setGenerationLoading(false);
    }
  };

  const updateGenerationQty = (key: string, value: string) => {
    setGenerationLines((lines) =>
      lines.map((line) => {
        if (line.key !== key) return line;
        const qty = Number.parseInt(value, 10);
        return {
          ...line,
          allottedQty: Math.min(
            line.pendingQty,
            Math.max(0, Number.isFinite(qty) ? qty : 0)
          ),
        };
      })
    );
  };

  const updateGenerationPrice = (key: string, value: string) => {
    setGenerationLines((lines) =>
      lines.map((line) => line.key === key ? { ...line, unitPrice: value } : line)
    );
  };

  const updateGenerationDiscount = (key: string, value: string) => {
    setGenerationLines((lines) =>
      lines.map((line) => line.key === key ? { ...line, discountPercent: value } : line)
    );
  };

  const getGenerationAmount = (value: string) => {
    const amount = value.trim() === "" ? 0 : Number(value);
    return Number.isFinite(amount)
      ? Math.round((amount + Number.EPSILON) * 100) / 100
      : 0;
  };

  const getGenerationDiscount = (line: WorkOrderGenerationLine) => {
    const discount = Number(line.discountPercent);
    return Number.isFinite(discount) ? discount : 0;
  };

  const calculateGenerationLineTotal = (line: WorkOrderGenerationLine) =>
    Math.round((
      getGenerationAmount(line.unitPrice) *
      line.allottedQty *
      (1 - getGenerationDiscount(line) / 100) +
      Number.EPSILON
    ) * 100) / 100;

  const generationSubtotal = generationLines.reduce(
    (total, line) => total + calculateGenerationLineTotal(line),
    0
  );
  const generationComponentRate = Math.round(
    ((Number(generationGstRate) || 0) / 2 + Number.EPSILON) * 100
  ) / 100;
  const generationCgst = Math.round(
    (generationSubtotal * generationComponentRate / 100 + Number.EPSILON) * 100
  ) / 100;
  const generationSgst = generationCgst;
  const generationGst = generationCgst + generationSgst;
  const generationTotal = Math.round((generationSubtotal + generationGst + Number.EPSILON) * 100) / 100;

  const submitGeneration = async () => {
    if (!generationRequest || generationLoading || generationError) return;
    if (!generationVendorId || !generationFulfilmentDate) {
      toast.error("Select a vendor and fulfilment date.");
      return;
    }
    if (generationDeliveryLocationType === "Store" && !generationStoreId) {
      toast.error("Select a store for delivery.");
      return;
    }

    const items = generationLines
      .filter((line) => line.allottedQty >= 1)
      .map((line) => ({
        workOrderItemId: line.workOrderItemId,
        itemId: line.itemId,
        allottedQty: line.allottedQty,
        unitPrice: getGenerationAmount(line.unitPrice),
        discountPercent: getGenerationDiscount(line),
      }));

    if (items.length === 0) {
      toast.error("Allocate at least 1 unit to one item to generate a work order.");
      return;
    }

    if (items.some((item) => item.unitPrice <= 0)) {
      toast.error("Enter a unit price greater than zero for each allocated item.");
      return;
    }

    if (generationLines.some((line) => {
      const discount = Number(line.discountPercent);
      return !Number.isFinite(discount) || discount < 0 || discount > 100;
    })) {
      toast.error("Discount percentages must be between 0 and 100.");
      return;
    }

    const gstRate = Number(generationGstRate);
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) {
      toast.error("GST rate must be between 0 and 100.");
      return;
    }

    const advancePaidAmount = getGenerationAmount(generationAdvancePaid);
    if (advancePaidAmount < 0 || advancePaidAmount > generationTotal) {
      toast.error("Advance paid amount must be between zero and the total amount including GST.");
      return;
    }

    setGenerationSaving(true);
    try {
      await workOrderGenerationService.create({
        workOrderId: Number(generationRequest.id),
        vendorId: Number(generationVendorId),
        deliveryLocationType: generationDeliveryLocationType,
        storeId: generationDeliveryLocationType === "Store" ? Number(generationStoreId) : undefined,
        fulfilmentDate: generationFulfilmentDate,
        gstRate,
        cgstRate: generationComponentRate,
        sgstRate: generationComponentRate,
        advancePaidAmount,
        paymentTerms: generationPaymentTerms.trim() || undefined,
        items,
      });
      toast.success("Work order generated successfully.");
      closeGenerationForm();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
        error?.message ||
        "Failed to generate work order."
      );
    } finally {
      setGenerationSaving(false);
    }
  };

  const closeGenerationForm = () => {
    setGenerationOpen(false);
    setGenerationRequest(null);
    setGenerationLines([]);
    setGenerationError(false);
    setGenerationDeliveryLocationType("Project");
    setGenerationProjectAddress("");
    setGenerationStoreId("");
    setGenerationVendorId("");
    setGenerationFulfilmentDate("");
    setGenerationGstRate("0");
    setGenerationAdvancePaid("0");
    setGenerationPaymentTerms("");
  };

  const confirmDelete = async () => {
    if (!deletingRequest) return;
    setIsDeleting(true);
    try {
      await workOrderService.delete(deletingRequest.id);
      toast.success("Work request deleted successfully.");
      setIsDeleteOpen(false);
      setDeletingRequest(null);
      await fetchWorkOrderRequests();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete work request';
      setDeletePopupMessage({ type: 'error', text: String(msg) });
      toast.error(String(msg));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredAndSortedRequests = workOrderRequests
    .filter(request => {
      const lower = searchTerm.toLowerCase();
      const matchesSearch = request.projectName?.toLowerCase().includes(lower) ||
                          request.createdBy?.toLowerCase().includes(lower)
      const matchesStatus = statusFilter === "all" || request.status === statusFilter;
      const matchesProject = projectFilter === "all" || request.projectName === projectFilter;
      return matchesSearch && matchesStatus && matchesProject;
    })
    .sort((a, b) => {
      let aValue = a[sortField as keyof WorkOrderRequest];
      let bValue = b[sortField as keyof WorkOrderRequest];
      
      if (sortField === 'requestDate') {
        aValue = new Date(aValue as string).getTime();
        bValue = new Date(bValue as string).getTime();
      }
      
      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

  const totalPages = Math.ceil(filteredAndSortedRequests.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedRequests = filteredAndSortedRequests.slice(startIndex, startIndex + itemsPerPage);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Completed': return 'default';
      case 'Approved': return 'default';
      case 'In Progress': return 'default';
      case 'Pending': return 'secondary';
      case 'Rejected': return 'destructive';
      default: return 'secondary';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Work Requests</h1>
          <p className="text-muted-foreground">Request items for work orders and track approvals</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditingRequest(null); form.reset(); setPopupMessage({ type: null, text: '' }); setFormItems([]); }}>
              <Plus className="h-4 w-4 mr-2" />
              Create Work Request
            </Button>
          </DialogTrigger>
                     <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto mx-4">
            <DialogHeader>
              <DialogTitle>{editingRequest ? 'Edit Work Request' : 'New Work Request'}</DialogTitle>
            </DialogHeader>
            
            {popupMessage.type && (
              <div className="px-4">
                <Alert variant={popupMessage.type === 'error' ? 'destructive' : 'default'}>
                  <AlertTitle>{popupMessage.type === 'error' ? 'Error' : 'Success'}</AlertTitle>
                  <AlertDescription>{popupMessage.text}</AlertDescription>
                </Alert>
              </div>
            )}
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="project"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Project</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select project" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {projects.map((project) => (
                              <SelectItem key={project.id.toString()} value={project.id.toString()}>
                                {project.projectName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Input placeholder="Enter description" className="mt-2" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-medium">Request Items</h3>
                    <div className="flex gap-2">
                      <Button type="button" onClick={addNewRow} size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        Add Row
                      </Button>
                    </div>
                  </div>

                  {formItems.length > 0 && (
                    <div className="border rounded-lg overflow-hidden">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-16">Row #</TableHead>
                              <TableHead>Item</TableHead>
                              <TableHead>Category</TableHead>
                              <TableHead className="hidden md:table-cell">UOM</TableHead>
                              <TableHead className="w-32">Quantity</TableHead>
                              <TableHead className="w-16">Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {formItems.map((formItem, index) => (
                              <TableRow key={formItem.id}>
                                <TableCell>{index + 1}</TableCell>
                                <TableCell>
                                  <Popover 
                                    open={openPopovers[formItem.id] || false}
                                    onOpenChange={(open) => setOpenPopovers(prev => ({ ...prev, [formItem.id]: open }))}
                                  >
                                    <PopoverTrigger asChild>
                                      <Button
                                        variant="outline"
                                        role="combobox"
                                        aria-expanded={openPopovers[formItem.id] || false}
                                        className="w-full justify-between"
                                      >
                                        {formItem.serviceId ? 
                                          servicesOptions.find(s => s.id === formItem.serviceId)?.name || "Select Service..." 
                                          : "Select Service..."
                                        }
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[300px] p-0" align="start">
                                      <Command>
                                        <CommandInput
                                          placeholder="Search Services..."
                                          value={popoverSearchQueries[formItem.id] || ''}
                                          onValueChange={(value) => setPopoverSearchQueries(prev => ({ ...prev, [formItem.id]: value }))}
                                        />
                                        <CommandList>
                                          <CommandEmpty>No service found.</CommandEmpty>
                                          <CommandGroup>
                                            {servicesOptions
                                              .filter((service) => {
                                                const query = (popoverSearchQueries[formItem.id] || '').toLowerCase().trim();
                                                if (!query) return true;
                                                return service.name.toLowerCase().includes(query);
                                              })
                                              .map((service) => (
                                                <CommandItem
                                                  key={service.id}
                                                  value={service.name}
                                                  onSelect={() => {
                                                    updateFormItem(formItem.id, 'serviceId', service.id);
                                                    setPopoverSearchQueries(prev => ({ ...prev, [formItem.id]: '' }));
                                                  }}
                                                >
                                                  <Check
                                                    className={`mr-2 h-4 w-4 ${
                                                      formItem.serviceId === service.id ? "opacity-100" : "opacity-0"
                                                    }`}
                                                  />
                                                  <div className="flex flex-col">
                                                    <span>{service.name}</span>
                                                  </div>
                                                </CommandItem>
                                              ))}
                                          </CommandGroup>
                                        </CommandList>
                                      </Command>
                                    </PopoverContent>
                                  </Popover>
                                  {/* Mobile view: Show category and UOM below item */}
                                  <div className="md:hidden mt-2 space-y-1">
                                    <div className="text-xs text-muted-foreground">
                                      <span className="font-medium">Category:</span> {formItem.category || 'Not selected'}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      <span className="font-medium">UOM:</span> {formItem.uom || 'Not selected'}
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell className="hidden md:table-cell">
                                  <Input
                                    value={formItem.category}
                                    disabled
                                    className="bg-muted"
                                  />
                                </TableCell>
                                <TableCell className="hidden md:table-cell">
                                  <Input
                                    value={formItem.uom}
                                    disabled
                                    className="bg-muted"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    min="1"
                                    value={formItem.qty}
                                    onChange={(e) => updateFormItem(formItem.id, 'qty', parseInt(e.target.value) || 1)}
                                    placeholder="0"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => removeRow(formItem.id)}
                                  >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}

                  {formItems.length === 0 && (
                    <div className="border border-dashed rounded-lg p-8 text-center">
                      <div className="h-12 w-12 mx-auto text-muted-foreground mb-4 flex items-center justify-center">
                        <Plus className="h-6 w-6" />
                      </div>
                      <p className="text-muted-foreground">No items added yet</p>
                      <p className="text-sm text-muted-foreground">Click "Add Row" to get started</p>
                    </div>
                  )}

                  {formItems.length > 0 && (
                    <div className="flex justify-end space-x-6 pt-4 border-t bg-muted/50 p-4 rounded-lg">
                      <div className="text-sm">
                        <span className="font-medium">Total Items: </span>
                        <span>{formItems.filter(item => item.serviceId).length}</span>
                      </div>
                      <div className="text-sm">
                        <span className="font-medium">Total Quantity: </span>
                        <span>{formItems.reduce((sum, item) => sum + (item.qty || 0), 0)}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => { setOpen(false); setEditingRequest(null); }}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={formItems.length === 0 || isSubmitting}>
                    {isSubmitting ? (editingRequest ? 'Updating...' : 'Creating...') : (editingRequest ? 'Update Request' : 'Create Request')}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        <Dialog open={isDeleteOpen} onOpenChange={(open) => { setIsDeleteOpen(open); if (open) setDeletePopupMessage({ type: null, text: '' }); if (!open) setDeletingRequest(null); }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Confirm Deletion</DialogTitle>
            </DialogHeader>

            {deletePopupMessage.type && (
              <div className="px-4">
                <Alert variant="destructive">
                  <AlertTitle>Error</AlertTitle>
                  <AlertDescription>{deletePopupMessage.text}</AlertDescription>
                </Alert>
              </div>
            )}

            <div className="py-2">
              <p>Are you sure you want to delete work request <strong>{deletingRequest?.id}</strong>? This action cannot be undone.</p>
            </div>
            <div className="flex justify-end space-x-2 mt-4">
              <Button variant="outline" onClick={() => { setIsDeleteOpen(false); setDeletingRequest(null); setDeletePopupMessage({ type: null, text: '' }); }} disabled={isDeleting}>Cancel</Button>
              <Button className="text-destructive" onClick={confirmDelete} disabled={isDeleting}>{isDeleting ? 'Deleting...' : 'Delete'}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {generationOpen && generationRequest && (
        <Card className="glass-card border-primary/20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-lg">Generate Work Order</CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close work order form"
                disabled={generationSaving}
                onClick={closeGenerationForm}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p><span className="text-muted-foreground">Work Request:</span> {generationRequest.requestNumber || generationRequest.id}</p>
              <p><span className="text-muted-foreground">Project:</span> {generationRequest.projectName || "—"}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Vendor *</Label>
                <Select
                  value={generationVendorId}
                  onValueChange={setGenerationVendorId}
                  disabled={generationSaving || vendorsLoading}
                >
                  <SelectTrigger><SelectValue placeholder={vendorsLoading ? "Loading vendors..." : "Select vendor"} /></SelectTrigger>
                  <SelectContent>
                    {vendors.map((vendor) => (
                      <SelectItem key={vendor.id} value={String(vendor.id)}>{vendor.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!vendorsLoading && vendors.length === 0 && (
                  <p className="text-sm text-destructive">No active vendors are available.</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="work-order-fulfilment-date">Fulfilment Date *</Label>
                <Input
                  id="work-order-fulfilment-date"
                  type="date"
                  value={generationFulfilmentDate}
                  disabled={generationSaving}
                  onChange={(event) => setGenerationFulfilmentDate(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Delivery Location *</Label>
                <Select
                  value={generationDeliveryLocationType}
                  onValueChange={(value: "Project" | "Store") => {
                    setGenerationDeliveryLocationType(value);
                    setGenerationStoreId("");
                  }}
                  disabled={generationSaving}
                >
                  <SelectTrigger><SelectValue placeholder="Choose delivery location" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Project">Selected project address</SelectItem>
                    <SelectItem value="Store">Store</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {generationDeliveryLocationType === "Store" ? (
                <div className="space-y-2">
                  <Label>Store *</Label>
                  <Select
                    value={generationStoreId}
                    onValueChange={setGenerationStoreId}
                    disabled={generationSaving || storesLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={storesLoading ? "Loading stores..." : "Select store"} />
                    </SelectTrigger>
                    <SelectContent>
                      {stores.map((store) => (
                        <SelectItem key={store.id} value={String(store.id)}>{store.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!storesLoading && stores.length === 0 && (
                    <p className="text-sm text-destructive">No stores are available.</p>
                  )}
                  {generationStoreId && (
                    <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                      {stores.find((store) => String(store.id) === generationStoreId)?.address || "Store address unavailable"}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Delivery Address</Label>
                  <div className="flex min-h-10 items-center rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                    {generationProjectAddress || "Project address unavailable"}
                  </div>
                </div>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="work-order-payment-terms">Payment Terms</Label>
                <Textarea
                  id="work-order-payment-terms"
                  rows={2}
                  value={generationPaymentTerms}
                  disabled={generationSaving}
                  onChange={(event) => setGenerationPaymentTerms(event.target.value)}
                  placeholder="Enter payment terms"
                />
              </div>
            </div>

            {generationLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                <span className="animate-spin border-2 border-primary border-t-transparent rounded-full h-6 w-6" />
                <span className="ml-3">Loading requested items…</span>
              </div>
            ) : generationError ? (
              <p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                Work request items could not be loaded. Close this form and try again.
              </p>
            ) : generationLines.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No items are available for this work request.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <Table className="min-w-[1100px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>UOM</TableHead>
                      <TableHead className="text-right">Item Price</TableHead>
                      <TableHead className="text-right">Requested Qty</TableHead>
                      <TableHead className="text-right">Pending Qty</TableHead>
                      <TableHead className="w-32 text-right">Allocate Qty</TableHead>
                      <TableHead className="w-36 text-right">Vendor Price</TableHead>
                      <TableHead className="w-32 text-right">Discount %</TableHead>
                      <TableHead className="text-right">Row Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {generationLines.map((line) => (
                      <TableRow key={line.key}>
                        <TableCell className="font-medium">{line.itemName}</TableCell>
                        <TableCell>{line.uom ?? "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {line.referencePrice == null ? "—" : line.referencePrice.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{line.requestedQty}</TableCell>
                        <TableCell className="text-right tabular-nums">{line.pendingQty}</TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={0}
                            max={line.pendingQty}
                            step={1}
                            className="ml-auto w-24 text-right"
                            value={line.allottedQty}
                            disabled={generationSaving}
                            onChange={(event) => updateGenerationQty(line.key, event.target.value)}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            className="ml-auto w-28 text-right"
                            value={line.unitPrice}
                            placeholder="0.00"
                            disabled={generationSaving}
                            onChange={(event) => updateGenerationPrice(line.key, event.target.value)}
                            aria-label={`Vendor price for ${line.itemName}`}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            className="ml-auto w-24 text-right"
                            value={line.discountPercent}
                            disabled={generationSaving}
                            onChange={(event) => updateGenerationDiscount(line.key, event.target.value)}
                            aria-label={`Discount percentage for ${line.itemName}`}
                          />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {calculateGenerationLineTotal(line).toFixed(2)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="space-y-3 border-t bg-muted/30 px-4 py-4">
                  <div className="ml-auto w-full max-w-sm space-y-3">
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span>Total Amount</span>
                      <span className="min-w-28 text-right tabular-nums">{generationSubtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="work-order-gst-rate">GST Rate (%)</Label>
                      <Input
                        id="work-order-gst-rate"
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={generationGstRate}
                        disabled={generationSaving}
                        onChange={(event) => setGenerationGstRate(event.target.value)}
                        className="w-36 text-right tabular-nums"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span>CGST ({generationComponentRate.toFixed(2)}%)</span>
                      <span className="min-w-28 text-right tabular-nums">{generationCgst.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span>SGST ({generationComponentRate.toFixed(2)}%)</span>
                      <span className="min-w-28 text-right tabular-nums">{generationSgst.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 border-t pt-3 font-bold">
                      <span>Total Including GST</span>
                      <span className="min-w-28 text-right tabular-nums">{generationTotal.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="work-order-advance-paid">Advance Paid</Label>
                      <Input
                        id="work-order-advance-paid"
                        type="number"
                        min={0}
                        max={generationTotal}
                        step="0.01"
                        value={generationAdvancePaid}
                        disabled={generationSaving}
                        onChange={(event) => setGenerationAdvancePaid(event.target.value)}
                        className="w-36 text-right tabular-nums"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span>Balance Due</span>
                      <span className="min-w-28 text-right tabular-nums">
                        {Math.max(0, generationTotal - getGenerationAmount(generationAdvancePaid)).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={closeGenerationForm}
                disabled={generationSaving}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={submitGeneration}
                disabled={generationSaving || generationLoading || generationError || vendorsLoading || vendors.length === 0}
              >
                {generationSaving ? "Generating..." : "Generate Work Order"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col items-stretch gap-4 border-b border-border bg-muted/40 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle className="shrink-0">Work Requests</CardTitle>
          <div className="grid w-full min-w-0 gap-2 sm:grid-cols-2 lg:w-auto lg:grid-cols-3">
            <div className="relative min-w-0 lg:w-56">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search requests..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="h-9 w-full pl-9" />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="Filter by status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
                <SelectItem value="Rejected">Rejected</SelectItem>
                <SelectItem value="In Progress">In Progress</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger><SelectValue placeholder="Filter by project" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {projects.map((project) => <SelectItem key={project.id} value={project.id}>{project.projectName}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingRequests ? (
            <div className="mb-4 py-6 text-center text-sm text-muted-foreground">Loading work requests...</div>
          ) : workOrderRequests.length === 0 ? (
            <div className="mb-4 py-6 text-center text-sm text-muted-foreground">No work requests found.</div>
          ) : null}
                     <div className="overflow-x-auto">
             <Table>
               <TableHeader>
                 <TableRow>
                   <TableHead 
                     className="cursor-pointer" 
                     onClick={() => handleSort('id')}
                   >
                     Request # <ArrowUpDown className="ml-2 h-4 w-4 inline" />
                   </TableHead>
                   <TableHead 
                     className="hidden md:table-cell cursor-pointer"
                     onClick={() => handleSort('projectName')}
                   >
                     Project Name<ArrowUpDown className="ml-2 h-4 w-4 inline" />
                   </TableHead>
                   <TableHead>Status</TableHead>
                   <TableHead 
                     className="hidden md:table-cell cursor-pointer"
                     onClick={() => handleSort('createdDate')}
                   >
                     Created Date <ArrowUpDown className="ml-2 h-4 w-4 inline" />
                   </TableHead>
                   <TableHead 
                     className="cursor-pointer"
                     onClick={() => handleSort('createdBy')}
                   >
                     Created By <ArrowUpDown className="ml-2 h-4 w-4 inline" />
                   </TableHead>
                   <TableHead 
                     className="hidden md:table-cell cursor-pointer"
                     onClick={() => handleSort('updatedBy')}
                   >
                     Updated By <ArrowUpDown className="ml-2 h-4 w-4 inline" />
                   </TableHead>
                   <TableHead 
                     className="hidden md:table-cell cursor-pointer"
                     onClick={() => handleSort('updatedDate')}
                   >
                     Updated Date <ArrowUpDown className="ml-2 h-4 w-4 inline" />
                   </TableHead>
                   
                   <TableHead className="w-16">Action</TableHead>
                 </TableRow>
               </TableHeader>
                          <TableBody>
                {filteredAndSortedRequests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-medium">{request.id}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                          <div><span className="font-medium"></span> {request.projectName}</div>
                        {/* Mobile view: Show project and BOM below requested by */}
                        <div className="md:hidden text-xs text-muted-foreground space-y-1">
                          <div><span className="font-medium">Created By:</span> {formatDateTime(request.createdBy)}</div>
                          <div><span className="font-medium">Updated By:</span> {formatDateTime(request.updatedBy)}</div>
                        </div>
                      </div>
                    </TableCell>
                    {/* <TableCell className="hidden md:table-cell">{request.projectName}</TableCell> */}
                    <TableCell>
                      <Badge variant={getStatusColor(request.status) as any}>
                        {request.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {formatDateTime(request.createdDate)}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {request.createdBy?? "N/A"}
                    </TableCell>
                     <TableCell className="hidden md:table-cell">
                      {request.updatedBy?? "N/A"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {formatDateTime(request.updatedDate)}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(request)}
                          title="Edit Work Request"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleGenerateWorkOrder(request)}
                          title="Generate Work Order"
                          aria-label="Generate Work Order"
                        >
                          <Hammer className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(request)}
                          title="Delete Work Request"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="!hidden flex items-center justify-between mt-4">
            <div className="text-sm text-muted-foreground">
              Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredAndSortedRequests.length)} of {filteredAndSortedRequests.length} results
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="text-sm">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}