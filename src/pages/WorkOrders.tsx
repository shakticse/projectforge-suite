import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDownToLine, ArrowUpDown, ChevronDown, ChevronUp, Eye, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createWorkOrderPdf } from "@/lib/workOrderPdf";
import { workOrderGenerationService, type GeneratedWorkOrderRecord } from "@/services/workOrderGenerationService";

type SortField =
  | "id"
  | "sourceRequestId"
  | "projectName"
  | "vendorName"
  | "netAmount"
  | "orderDate"
  | "fulfilmentDate";

const itemsPerPage = 10;

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString();
};

const formatAmount = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getApiErrorMessage = (error: unknown) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null &&
    "data" in error.response
  ) {
    const data = error.response.data;
    if (typeof data === "string") return data;
    if (typeof data === "object" && data !== null && "message" in data) return String(data.message);
    if (typeof data === "object" && data !== null && "title" in data) return String(data.title);
  }
  return error instanceof Error ? error.message : "Unable to complete the request.";
};

const getSortValue = (workOrder: GeneratedWorkOrderRecord, field: SortField): string | number => {
  switch (field) {
    case "id":
      return workOrder.id;
    case "sourceRequestId":
      return workOrder.sourceRequestId;
    case "projectName":
      return workOrder.projectName ?? "";
    case "vendorName":
      return workOrder.vendorName ?? "";
    case "netAmount":
      return workOrder.netAmount;
    case "orderDate":
      return workOrder.orderDate ? new Date(workOrder.orderDate).getTime() : 0;
    case "fulfilmentDate":
      return workOrder.fulfilmentDate ? new Date(workOrder.fulfilmentDate).getTime() : 0;
  }
};

export default function WorkOrders() {
  const navigate = useNavigate();
  const [workOrders, setWorkOrders] = useState<GeneratedWorkOrderRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<GeneratedWorkOrderRecord | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [sortField, setSortField] = useState<SortField>("orderDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  const loadWorkOrders = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      setWorkOrders(await workOrderGenerationService.getAll());
    } catch (error) {
      console.error("Failed to load work orders", error);
      setLoadError(getApiErrorMessage(error));
      toast.error("Unable to load work orders.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkOrders();
  }, [loadWorkOrders]);

  const filteredAndSortedWorkOrders = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return workOrders
      .filter((workOrder) =>
        !search ||
        [
          `wo-${workOrder.id}`,
          `${workOrder.sourceType === "Outsourcing Request" ? "os" : "wr"}-${workOrder.sourceRequestId}`,
          String(workOrder.id),
          String(workOrder.sourceRequestId),
          workOrder.projectName,
          workOrder.vendorName,
          workOrder.description,
        ].some((value) => value?.toLowerCase().includes(search)),
      )
      .sort((first, second) => {
        const firstValue = getSortValue(first, sortField);
        const secondValue = getSortValue(second, sortField);
        const comparison =
          typeof firstValue === "number" && typeof secondValue === "number"
            ? firstValue - secondValue
            : String(firstValue).localeCompare(String(secondValue));
        return sortDirection === "asc" ? comparison : -comparison;
      });
  }, [workOrders, searchTerm, sortField, sortDirection]);

  const totalPages = Math.ceil(filteredAndSortedWorkOrders.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedWorkOrders = filteredAndSortedWorkOrders.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(totalPages, 1)));
  }, [totalPages]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const sortButton = (label: string, field: SortField) => (
    <Button
      variant="ghost"
      size="sm"
      className="h-auto p-0 font-medium text-white hover:bg-white/10 hover:text-white"
      onClick={() => handleSort(field)}
    >
      {label}
      {sortField !== field ? (
        <ArrowUpDown className="ml-1 h-3.5 w-3.5" />
      ) : sortDirection === "asc" ? (
        <ChevronUp className="ml-1 h-3.5 w-3.5" />
      ) : (
        <ChevronDown className="ml-1 h-3.5 w-3.5" />
      )}
    </Button>
  );

  const openDetails = async (workOrder: GeneratedWorkOrderRecord) => {
    setSelectedWorkOrder(workOrder);
    setIsLoadingDetails(true);
    try {
      setSelectedWorkOrder(await workOrderGenerationService.getById(workOrder.id));
    } catch (error) {
      console.error("Failed to load work order details", error);
      toast.error("Unable to load work order details.");
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const downloadPdf = async (workOrder: GeneratedWorkOrderRecord) => {
    try {
      const details = await workOrderGenerationService.getById(workOrder.id);
      const pdf = createWorkOrderPdf(details);
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = `WO-${details.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Failed to generate work order PDF", error);
      toast.error("Unable to download the work order PDF.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Work Orders</h1>
          <p className="text-muted-foreground">Review and manage generated work orders.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search work orders..."
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                setCurrentPage(1);
              }}
              className="h-9 pl-9"
            />
          </div>
          <Button variant="outline" onClick={() => void loadWorkOrders()} disabled={isLoading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button onClick={() => navigate("/work-requests")}>
            <Plus className="mr-2 h-4 w-4" />
            Create Work Order
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-primary hover:bg-primary">
                <TableHead className="text-white">{sortButton("Work Order #", "id")}</TableHead>
                <TableHead className="text-white">{sortButton("Source Request #", "sourceRequestId")}</TableHead>
                <TableHead className="text-white">{sortButton("Project", "projectName")}</TableHead>
                <TableHead className="text-white">{sortButton("Vendor", "vendorName")}</TableHead>
                <TableHead className="text-right text-white">{sortButton("Net Amount", "netAmount")}</TableHead>
                <TableHead className="text-white">{sortButton("Order Date", "orderDate")}</TableHead>
                <TableHead className="text-white">{sortButton("Fulfilment Date", "fulfilmentDate")}</TableHead>
                <TableHead className="text-center text-white">Items</TableHead>
                <TableHead className="text-right text-white">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                    Loading work orders...
                  </TableCell>
                </TableRow>
              ) : loadError ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-24 text-center">
                    <p className="mb-2 text-destructive">Unable to load work orders: {loadError}</p>
                    <Button variant="outline" size="sm" onClick={() => void loadWorkOrders()}>
                      Try again
                    </Button>
                  </TableCell>
                </TableRow>
              ) : paginatedWorkOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                    {searchTerm ? "No work orders match your search." : "No work orders have been generated yet."}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedWorkOrders.map((workOrder) => (
                  <TableRow key={workOrder.id}>
                    <TableCell className="font-medium">WO-{workOrder.id}</TableCell>
                    <TableCell>
                      {workOrder.sourceType === "Outsourcing Request" ? "OS" : "WR"}-{workOrder.sourceRequestId}
                    </TableCell>
                    <TableCell>
                      {workOrder.projectName || (workOrder.projectId ? `Project ${workOrder.projectId}` : "-")}
                    </TableCell>
                    <TableCell>{workOrder.vendorName || `Vendor ${workOrder.vendorId}`}</TableCell>
                    <TableCell className="text-right">{formatAmount(workOrder.netAmount)}</TableCell>
                    <TableCell>{formatDate(workOrder.orderDate)}</TableCell>
                    <TableCell>{formatDate(workOrder.fulfilmentDate)}</TableCell>
                    <TableCell className="text-center">{workOrder.itemCount}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`View work order ${workOrder.id}`}
                          title="View"
                          onClick={() => void openDetails(workOrder)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Download work order ${workOrder.id}`}
                          title="Download PDF"
                          onClick={() => void downloadPdf(workOrder)}
                        >
                          <ArrowDownToLine className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {!isLoading && !loadError && filteredAndSortedWorkOrders.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {startIndex + 1}-{Math.min(startIndex + itemsPerPage, filteredAndSortedWorkOrders.length)} of{" "}
            {filteredAndSortedWorkOrders.length} work orders
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage <= 1}
            >
              Previous
            </Button>
            <span className="text-sm">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              disabled={currentPage >= totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={selectedWorkOrder !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedWorkOrder(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedWorkOrder ? `Work Order WO-${selectedWorkOrder.id}` : "Work Order"}
            </DialogTitle>
          </DialogHeader>
          {selectedWorkOrder && (
            <div className="space-y-6">
              {isLoadingDetails && <p className="text-sm text-muted-foreground">Loading order details...</p>}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Detail
                  label="Source Request"
                  value={`${selectedWorkOrder.sourceType === "Outsourcing Request" ? "OS" : "WR"}-${selectedWorkOrder.sourceRequestId}`}
                />
                <Detail
                  label="Project"
                  value={
                    selectedWorkOrder.projectName ||
                    (selectedWorkOrder.projectId ? `Project ${selectedWorkOrder.projectId}` : "-")
                  }
                />
                <Detail label="Status" value={<Badge variant="secondary">Generated</Badge>} />
                <Detail label="Vendor" value={selectedWorkOrder.vendorName || `Vendor ${selectedWorkOrder.vendorId}`} />
                <Detail label="Vendor Contact" value={selectedWorkOrder.vendorContactPerson || "-"} />
                <Detail label="Vendor Email" value={selectedWorkOrder.vendorEmail || "-"} />
                <Detail label="Order Date" value={formatDate(selectedWorkOrder.orderDate)} />
                <Detail label="Fulfilment Date" value={formatDate(selectedWorkOrder.fulfilmentDate)} />
                <Detail label="Delivery Location" value={selectedWorkOrder.deliveryLocationType || "-"} />
                <Detail label="Delivery Address" value={selectedWorkOrder.deliveryAddress || "-"} />
                <Detail label="Description" value={selectedWorkOrder.description || "-"} />
              </div>

              <div>
                <h3 className="mb-2 font-semibold">Items</h3>
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead>Request Line</TableHead>
                        <TableHead className="text-right">Requested Qty</TableHead>
                        <TableHead className="text-right">Allocated Qty</TableHead>
                        <TableHead>Unit</TableHead>
                        <TableHead className="text-right">Vendor Price</TableHead>
                        <TableHead className="text-right">Discount</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedWorkOrder.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>{item.itemName || `Item ${item.itemId}`}</TableCell>
                          <TableCell>{item.workOrderItemId}</TableCell>
                          <TableCell className="text-right">{item.quantity}</TableCell>
                          <TableCell className="text-right">{item.allottedQty}</TableCell>
                          <TableCell>{item.unit || "-"}</TableCell>
                          <TableCell className="text-right">{formatAmount(item.vendorPrice)}</TableCell>
                          <TableCell className="text-right">{item.discountPercent}%</TableCell>
                          <TableCell className="text-right">{formatAmount(item.totalPrice)}</TableCell>
                        </TableRow>
                      ))}
                      {selectedWorkOrder.items.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center text-muted-foreground">
                            No item details are available for this work order.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <Detail label="Payment Terms" value={selectedWorkOrder.paymentTerms || "-"} />
                </div>
                <div className="ml-auto w-full space-y-2 md:max-w-sm">
                  <Amount label="Total Amount" value={selectedWorkOrder.totalAmount} />
                  <Amount label={`CGST (${selectedWorkOrder.cgstRate}%)`} value={selectedWorkOrder.cgstAmount} />
                  <Amount label={`SGST (${selectedWorkOrder.sgstRate}%)`} value={selectedWorkOrder.sgstAmount} />
                  <Amount label={`GST (${selectedWorkOrder.gstRate}%)`} value={selectedWorkOrder.gstAmount} />
                  <Amount label="Net Amount" value={selectedWorkOrder.netAmount} strong />
                  <Amount label="Advance Paid" value={selectedWorkOrder.advancePaidAmount} />
                  <Amount
                    label="Balance Due"
                    value={selectedWorkOrder.netAmount - selectedWorkOrder.advancePaidAmount}
                    strong
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={() => void downloadPdf(selectedWorkOrder)}>
                  <ArrowDownToLine className="mr-2 h-4 w-4" />
                  Download PDF
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="break-words font-medium">{value}</div>
    </div>
  );
}

function Amount({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span>{formatAmount(value)}</span>
    </div>
  );
}
