import type { GeneratedWorkOrderRecord } from "@/services/workOrderGenerationService";

const escapePdfText = (value: string) =>
  value.replace(/[^\x20-\x7E]/g, "?").replace(/[\\()]/g, "\\$&");

const wrap = (value: string, width: number) => {
  const words = String(value || "-").trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  words.forEach((word) => {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  });
  return lines.length ? lines : ["-"];
};

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const formatAmount = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const createWorkOrderPdf = (workOrder: GeneratedWorkOrderRecord): Blob => {
  const commands: string[] = [];
  const left = 32;
  const right = 580;

  const addText = (
    value: string,
    x: number,
    y: number,
    options: { size?: number; bold?: boolean; align?: "left" | "right" } = {},
  ) => {
    const text = escapePdfText(value);
    const size = options.size ?? 9;
    const alignedX = options.align === "right" ? x - text.length * size * 0.52 : x;
    commands.push(
      `0.1 0.1 0.1 rg BT /${options.bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${alignedX} ${y} Tm (${text}) Tj ET`,
    );
  };

  const line = (x1: number, y1: number, x2: number, y2: number) => {
    commands.push(`0.1 0.1 0.1 RG 0.55 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  addText("WORK ORDER", left, 754, { size: 18, bold: true });
  addText(`Work Order No.: WO-${workOrder.id}`, right, 754, { size: 11, bold: true, align: "right" });
  line(left, 742, right, 742);
  const sourcePrefix = workOrder.sourceType === "Outsourcing Request" ? "OS" : "WR";
  addText(`Request No.: ${sourcePrefix}-${workOrder.sourceRequestId}`, left, 724);
  addText(`Order Date: ${formatDate(workOrder.orderDate)}`, 310, 724);
  addText(`Fulfilment Date: ${formatDate(workOrder.fulfilmentDate)}`, right, 724, { align: "right" });
  addText(`Project: ${workOrder.projectName || `Project ${workOrder.projectId}`}`, left, 706);
  addText(`Vendor: ${workOrder.vendorName || `Vendor ${workOrder.vendorId}`}`, left, 688, { bold: true });
  addText(`Contact: ${workOrder.vendorContactPerson || "-"}`, left, 672);
  addText(`Email: ${workOrder.vendorEmail || "-"}`, left, 656);
  addText(`Phone: ${workOrder.vendorPhone || "-"}`, left, 640);
  addText(`Delivery: ${workOrder.deliveryAddress || "-"}`, 310, 688, { bold: true });
  addText(`Location: ${workOrder.deliveryLocationType || "-"}`, 310, 672);
  wrap(workOrder.description || "-", 48).slice(0, 2).forEach((text, index) =>
    addText(index === 0 ? `Description: ${text}` : text, 310, 656 - index * 12),
  );

  const columns = [
    { x: left, label: "Item" },
    { x: 350, label: "Qty" },
    { x: 390, label: "Unit" },
    { x: 460, label: "Unit Price" },
    { x: 515, label: "Discount" },
    { x: right, label: "Amount", align: "right" as const },
  ];
  const headerY = 616;
  columns.forEach((column) =>
    addText(column.label, column.x, headerY, { size: 8, bold: true, align: column.align }),
  );
  line(left, headerY - 5, right, headerY - 5);

  const items = workOrder.items || [];
  const visibleItems = items.slice(0, 20);
  const rowHeight = 17;
  visibleItems.forEach((item, index) => {
    const y = headerY - 22 - index * rowHeight;
    addText(wrap(item.itemName || `Item ${item.itemId}`, 42)[0], left, y, { size: 8 });
    addText(String(item.allottedQty), 350, y, { size: 8 });
    addText(item.unit || "-", 390, y, { size: 8 });
    addText(formatAmount(item.vendorPrice), 460, y, { size: 8, align: "right" });
    addText(`${item.discountPercent || 0}%`, 515, y, { size: 8 });
    addText(formatAmount(item.totalPrice), right, y, { size: 8, align: "right" });
  });

  const tableBottom = headerY - 22 - visibleItems.length * rowHeight;
  if (items.length > visibleItems.length)
    addText(`And ${items.length - visibleItems.length} more item(s)`, left, tableBottom + 4, { size: 8 });
  line(left, tableBottom - 6, right, tableBottom - 6);

  const summaryY = tableBottom - 24;
  addText(`Total Amount: ${formatAmount(workOrder.totalAmount)}`, right, summaryY, { align: "right" });
  addText(`CGST (${workOrder.cgstRate}%): ${formatAmount(workOrder.cgstAmount)}`, right, summaryY - 18, { align: "right" });
  addText(`SGST (${workOrder.sgstRate}%): ${formatAmount(workOrder.sgstAmount)}`, right, summaryY - 36, { align: "right" });
  addText(`GST (${workOrder.gstRate}%): ${formatAmount(workOrder.gstAmount)}`, right, summaryY - 54, { align: "right" });
  addText(`Net Amount: ${formatAmount(workOrder.netAmount)}`, right, summaryY - 72, { bold: true, align: "right" });
  addText(`Advance Paid: ${formatAmount(workOrder.advancePaidAmount)}`, right, summaryY - 90, { align: "right" });
  addText(
    `Balance Due: ${formatAmount(workOrder.netAmount - workOrder.advancePaidAmount)}`,
    right,
    summaryY - 108,
    { bold: true, align: "right" },
  );

  addText(`Payment Terms: ${wrap(workOrder.paymentTerms || "-", 85)[0]}`, left, 72);
  addText(`Prepared By: ${workOrder.createdBy || "-"}`, left, 52);

  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [5 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];

  let document = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(document.length);
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = document.length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    document += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([document], { type: "application/pdf" });
};
