import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import api from "@/lib/api";

export type SiteItem = {
  itemId: string | number;
  name: string;
  category?: string;
  unit: string;
  onSite: number;
};

export type BomLine = {
  itemId: string | number;
  required: number;
  fromStore: number;
  onPR: number;
  otherPlans: number;
};

export type Bom = {
  id: string | number;
  name: string;
  lines: BomLine[];
};

export type Project = {
  id: string | number;
  name: string;
  startDate: string;
  boms: Bom[];
};

export type SourceProject = {
  id: string | number;
  projectName: string;
  storeName: string;
  endDate: string;
  itemCount?: number;
};

export type SavePayload = {
  sourceProjectId: string | number;
  damaged: Array<{ itemId: string | number; qty: number; reason: string }>;
  allocations: Array<{
    projectId: string | number;
    bomId: string | number;
    itemId: string | number;
    qty: number;
    plannedDate: string;
  }>;
  toStore: Array<{ itemId: string | number; qty: number }>;
};

export type CreateReturnScheduleProps = {
  sources?: SourceProject[];
  getItems?: (sourceProjectId: string | number) => SiteItem[] | Promise<SiteItem[]>;
  projects?: Project[];
  onSave?: (payload: SavePayload, confirm: boolean) => void | Promise<void>;
};

type DamageEntry = { qty: number; reason: string };
type Destination = {
  projectId: string | number;
  bomId: string | number;
  plannedDate: string;
  quantities: Record<string, number>;
};

const STEPS = ["Source project", "Allocate to projects", "Return to store", "Summary"];
const REASONS = ["Damaged", "Lost", "Consumed"];
const API_ROOT = "/api/return-schedules";
const keyOf = (id: string | number) => String(id);
const amount = (value: number) => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
const dateLabel = (value?: string) =>
  value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString() : "Date not set";
const errorMessage = (cause: unknown, fallback: string) => {
  if (axios.isAxiosError<{ detail?: string; message?: string }>(cause)) {
    return cause.response?.data?.detail ?? cause.response?.data?.message ?? cause.message;
  }
  return cause instanceof Error ? cause.message : fallback;
};

type VirtualListProps<T> = {
  rows: T[];
  rowHeight: number;
  columnCount: number;
  renderRow: (row: T, index: number) => React.ReactNode;
  label: string;
};

function VirtualList<T>({ rows, rowHeight, columnCount, renderRow, label }: VirtualListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewportHeight = 390;
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - 2);
  const end = Math.min(rows.length, start + Math.ceil(viewportHeight / rowHeight) + 4);

  useEffect(() => {
    setScrollTop(0);
    if (viewportRef.current) viewportRef.current.scrollTop = 0;
  }, [rows]);

  return (
    <div
      className="crs-virtual"
      ref={viewportRef}
      style={{ height: viewportHeight }}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="crs-table">
        <tbody>
          {start > 0 && <tr aria-hidden="true"><td style={{ height: start * rowHeight, padding: 0 }} colSpan={columnCount} /></tr>}
          {rows.slice(start, end).map((row, offset) => renderRow(row, start + offset))}
          {end < rows.length && <tr aria-hidden="true"><td style={{ height: (rows.length - end) * rowHeight, padding: 0 }} colSpan={columnCount} /></tr>}
        </tbody>
      </table>
      {rows.length === 0 && <div className="crs-empty">No items match these filters.</div>}
    </div>
  );
}

export default function CreateReturnSchedule({
  sources: sourcesProp,
  getItems: getItemsProp,
  projects: projectsProp,
  onSave,
}: CreateReturnScheduleProps = {}) {
  const [sources, setSources] = useState<SourceProject[]>(sourcesProp ?? []);
  const [projects, setProjects] = useState<Project[]>(projectsProp ?? []);
  const [sourceId, setSourceId] = useState("");
  const [siteItems, setSiteItems] = useState<SiteItem[]>([]);
  const [damaged, setDamaged] = useState<Record<string, DamageEntry>>({});
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [activeDestination, setActiveDestination] = useState("");
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [footerBounds, setFooterBounds] = useState<{ left: number; width: number } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [damagedOnly, setDamagedOnly] = useState(false);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [projectChoice, setProjectChoice] = useState("");
  const [bomChoice, setBomChoice] = useState("");
  const [storeSearch, setStoreSearch] = useState("");
  const [storeCategory, setStoreCategory] = useState("");
  const [summarySelection, setSummarySelection] = useState("store");
  const layoutRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const layout = layoutRef.current;
    const panel = layout?.querySelector<HTMLElement>(".crs-panel");
    if (!layout || !panel) return;

    const updateFooterBounds = () => {
      const { left, width } = panel.getBoundingClientRect();
      setFooterBounds((current) =>
        current && current.left === left && current.width === width ? current : { left, width },
      );
    };

    updateFooterBounds();
    const observer = new ResizeObserver(updateFooterBounds);
    observer.observe(panel);
    const content = layout.closest(".app-content");
    if (content) observer.observe(content);
    window.addEventListener("resize", updateFooterBounds);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateFooterBounds);
    };
  }, [loading]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      sourcesProp === undefined ? api.get<SourceProject[]>(`${API_ROOT}/sources`).then((response) => response.data) : Promise.resolve(sourcesProp),
      projectsProp === undefined ? api.get<Project[]>(`${API_ROOT}/projects`).then((response) => response.data) : Promise.resolve(projectsProp),
    ])
      .then(([sourceData, projectData]) => {
        if (!active) return;
        setSources(sourceData);
        setProjects(projectData);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(errorMessage(cause, "Could not load return schedule data."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [sourcesProp, projectsProp]);

  const selectedSource = useMemo(
    () => sources.find((source) => keyOf(source.id) === sourceId),
    [sources, sourceId],
  );

  useEffect(() => {
    if (!selectedSource) {
      setSiteItems([]);
      return;
    }

    let active = true;
    setItemsLoading(true);
    setError("");
    const request = getItemsProp
      ? Promise.resolve(getItemsProp(selectedSource.id))
      : api.get<SiteItem[]>(`${API_ROOT}/sources/${encodeURIComponent(keyOf(selectedSource.id))}/items`)
        .then((response) => response.data);

    request
      .then((items) => {
        if (active) setSiteItems(items);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSiteItems([]);
        setError(errorMessage(cause, "Could not load items at the source project."));
      })
      .finally(() => {
        if (active) setItemsLoading(false);
      });
    return () => { active = false; };
  }, [selectedSource, getItemsProp]);

  const itemById = useMemo(
    () => new Map(siteItems.map((item) => [keyOf(item.itemId), item])),
    [siteItems],
  );
  const categories = useMemo(
    () => [...new Set(siteItems.map((item) => item.category).filter((value): value is string => Boolean(value)))].sort(),
    [siteItems],
  );
  const allocatedByItem = useMemo(() => {
    const totals = new Map<string, number>();
    for (const destination of destinations) {
      for (const [itemId, qty] of Object.entries(destination.quantities)) {
        totals.set(itemId, (totals.get(itemId) ?? 0) + amount(qty));
      }
    }
    return totals;
  }, [destinations]);
  const damagedByItem = useMemo(
    () => new Map(Object.entries(damaged).map(([id, entry]) => [id, amount(entry.qty)])),
    [damaged],
  );
  const unassignedByItem = useMemo(() => {
    const remaining = new Map<string, number>();
    for (const item of siteItems) {
      const id = keyOf(item.itemId);
      remaining.set(id, Math.max(0, amount(item.onSite) - (damagedByItem.get(id) ?? 0) - (allocatedByItem.get(id) ?? 0)));
    }
    return remaining;
  }, [siteItems, damagedByItem, allocatedByItem]);
  const destinationByKey = useMemo(
    () => new Map(destinations.map((destination) => [`${keyOf(destination.projectId)}:${keyOf(destination.bomId)}`, destination])),
    [destinations],
  );
  const selectedDestination = destinations.find(
    (destination) => `${keyOf(destination.projectId)}:${keyOf(destination.bomId)}` === activeDestination,
  );
  const destinationProject = selectedDestination && projects.find(
    (project) => keyOf(project.id) === keyOf(selectedDestination.projectId),
  );
  const destinationBom = destinationProject?.boms.find(
    (bom) => keyOf(bom.id) === keyOf(selectedDestination?.bomId ?? ""),
  );
  const selectedProjectForPicker = projects.find((project) => keyOf(project.id) === projectChoice);

  const destinationUnits = useCallback((destination: Destination) =>
    Object.values(destination.quantities).reduce((sum, qty) => sum + amount(qty), 0), []);

  const getBomLineState = useCallback((line: BomLine, destination: Destination) => {
    const id = keyOf(line.itemId);
    const item = itemById.get(id);
    const assignedToThisBom = amount(destination.quantities[id] ?? 0);
    const totalNeed = Math.max(0, amount(line.required) - amount(line.fromStore) - amount(line.onPR) - amount(line.otherPlans));
    const remainingNeed = Math.max(0, totalNeed - assignedToThisBom);
    const available = unassignedByItem.get(id) ?? 0;
    return { item, remainingNeed, available, max: Math.min(totalNeed, assignedToThisBom + available) };
  }, [itemById, unassignedByItem]);

  const getBomReason = useCallback((bom: Bom) => {
    const hasMatch = bom.lines.some((line) => (itemById.get(keyOf(line.itemId))?.onSite ?? 0) > 0);
    if (!hasMatch) return "No matching items are on site";
    const alreadyCovered = bom.lines.every((line) =>
      amount(line.required) <= amount(line.fromStore) + amount(line.onPR) + amount(line.otherPlans),
    );
    if (alreadyCovered) return "All BOM lines are already covered";
    return "";
  }, [itemById]);

  const projectReason = useCallback((project: Project) => {
    return project.boms.length === 0 || project.boms.every((bom) => Boolean(getBomReason(bom)) || destinationByKey.has(`${keyOf(project.id)}:${keyOf(bom.id)}`))
      ? "No BOM lines with remaining need and matching items on site"
      : "";
  }, [destinationByKey, getBomReason]);

  const filteredItems = useMemo(() => siteItems.filter((item) => {
    const query = search.trim().toLowerCase();
    const id = keyOf(item.itemId);
    const hasDamage = (damagedByItem.get(id) ?? 0) > 0;
    return (!query || item.name.toLowerCase().includes(query) || id.toLowerCase().includes(query))
      && (!category || item.category === category)
      && (!damagedOnly || hasDamage);
  }), [siteItems, search, category, damagedOnly, damagedByItem]);

  const filteredDestinationLines = useMemo(() => (destinationBom?.lines ?? []).filter((line) => {
    const item = itemById.get(keyOf(line.itemId));
    const query = search.trim().toLowerCase();
    return (!query || item?.name.toLowerCase().includes(query) || keyOf(line.itemId).toLowerCase().includes(query))
      && (!category || item?.category === category)
      && (!onlyAvailable || Boolean(item?.onSite));
  }), [destinationBom, itemById, search, category, onlyAvailable]);

  const remainingTotal = useMemo(
    () => [...unassignedByItem.values()].reduce((sum, qty) => sum + qty, 0),
    [unassignedByItem],
  );
  const totals = useMemo(() => ({
    onSite: siteItems.reduce((sum, item) => sum + amount(item.onSite), 0),
    toProjects: [...allocatedByItem.values()].reduce((sum, qty) => sum + qty, 0),
    damaged: [...damagedByItem.values()].reduce((sum, qty) => sum + qty, 0),
    toStore: remainingTotal,
  }), [siteItems, allocatedByItem, damagedByItem, remainingTotal]);
  const hasInvalidDamage = useMemo(() =>
    Object.values(damaged).some((entry) => amount(entry.qty) > 0 && !entry.reason),
  [damaged]);
  const hasDateError = destinations.some((destination) => destinationUnits(destination) > 0 && !destination.plannedDate);

  const payload = useMemo<SavePayload | null>(() => {
    if (!selectedSource) return null;
    const damageRows = Object.entries(damaged)
      .filter(([, entry]) => amount(entry.qty) > 0)
      .map(([itemId, entry]) => ({ itemId: itemById.get(itemId)?.itemId ?? itemId, qty: amount(entry.qty), reason: entry.reason }));
    const allocations = destinations.flatMap((destination) => Object.entries(destination.quantities)
      .filter(([, qty]) => amount(qty) > 0)
      .map(([itemId, qty]) => ({
        projectId: destination.projectId,
        bomId: destination.bomId,
        itemId: itemById.get(itemId)?.itemId ?? itemId,
        qty: amount(qty),
        plannedDate: destination.plannedDate,
      })));
    return {
      sourceProjectId: selectedSource.id,
      damaged: damageRows,
      allocations,
      toStore: siteItems.flatMap((item) => {
        const qty = unassignedByItem.get(keyOf(item.itemId)) ?? 0;
        return qty > 0 ? [{ itemId: item.itemId, qty }] : [];
      }),
    };
  }, [selectedSource, damaged, destinations, siteItems, unassignedByItem, itemById]);

  const dateWarnings = useMemo(() => destinations.flatMap((destination) => {
    if (!destination.plannedDate || destinationUnits(destination) === 0) return [];
    const project = projects.find((candidate) => keyOf(candidate.id) === keyOf(destination.projectId));
    const warnings: string[] = [];
    if (selectedSource?.endDate && destination.plannedDate < selectedSource.endDate.slice(0, 10)) {
      warnings.push(`${project?.name ?? "Target project"}: planned date is before ${selectedSource.projectName} ends.`);
    }
    if (project?.startDate && destination.plannedDate > project.startDate.slice(0, 10)) {
      warnings.push(`${project.name}: planned date is after the target project starts.`);
    }
    return warnings;
  }), [destinations, destinationUnits, projects, selectedSource]);

  const chooseSource = (value: string) => {
    setSourceId(value);
    setDamaged({});
    setDestinations([]);
    setActiveDestination("");
    setSearch("");
    setCategory("");
    setDamagedOnly(false);
    setStep(0);
    setError("");
    setNotice("");
  };

  const setDamage = (itemId: string | number, field: "qty" | "reason", value: string) => {
    const id = keyOf(itemId);
    const siteQty = amount(itemById.get(id)?.onSite ?? 0);
    const otherQty = allocatedByItem.get(id) ?? 0;
    setDamaged((current) => {
      const previous = current[id] ?? { qty: 0, reason: "" };
      const qty = field === "qty" ? Math.min(Math.max(0, amount(Number(value))), Math.max(0, siteQty - otherQty)) : previous.qty;
      return { ...current, [id]: { ...previous, [field]: field === "qty" ? qty : value } };
    });
  };

  const updateAllocation = (destinationKey: string, itemId: string | number, value: string, max: number) => {
    setDestinations((current) => current.map((destination) => {
      if (`${keyOf(destination.projectId)}:${keyOf(destination.bomId)}` !== destinationKey) return destination;
      return {
        ...destination,
        quantities: { ...destination.quantities, [keyOf(itemId)]: Math.min(Math.max(0, amount(Number(value))), max) },
      };
    }));
  };

  const addDestination = () => {
    const project = projects.find((candidate) => keyOf(candidate.id) === projectChoice);
    const bom = project?.boms.find((candidate) => keyOf(candidate.id) === bomChoice);
    if (!project || !bom) return;
    const destinationKey = `${keyOf(project.id)}:${keyOf(bom.id)}`;
    if (destinationByKey.has(destinationKey) || getBomReason(bom)) return;
    setDestinations((current) => [...current, {
      projectId: project.id,
      bomId: bom.id,
      plannedDate: "",
      quantities: {},
    }]);
    setActiveDestination(destinationKey);
    setProjectChoice("");
    setBomChoice("");
  };

  const fillAll = () => {
    if (!selectedDestination || !destinationBom) return;
    const destinationKey = activeDestination;
    setDestinations((current) => {
      const target = current.find((destination) => `${keyOf(destination.projectId)}:${keyOf(destination.bomId)}` === destinationKey);
      if (!target) return current;
      const changed = { ...target.quantities };
      const heldByOtherDestinations = new Map<string, number>();
      for (const destination of current) {
        if (destination === target) continue;
        for (const [id, qty] of Object.entries(destination.quantities)) {
          heldByOtherDestinations.set(id, (heldByOtherDestinations.get(id) ?? 0) + amount(qty));
        }
      }
      for (const line of destinationBom.lines) {
        const id = keyOf(line.itemId);
        const currently = amount(changed[id] ?? 0);
        const needed = Math.max(0, amount(line.required) - amount(line.fromStore) - amount(line.onPR) - amount(line.otherPlans) - currently);
        const available = Math.max(0, amount(itemById.get(id)?.onSite ?? 0) - (damagedByItem.get(id) ?? 0) - (heldByOtherDestinations.get(id) ?? 0) - currently);
        changed[id] = currently + Math.min(needed, available);
      }
      return current.map((destination) => destination === target ? { ...destination, quantities: changed } : destination);
    });
  };

  const clearDestination = () => {
    setDestinations((current) => current.map((destination) =>
      `${keyOf(destination.projectId)}:${keyOf(destination.bomId)}` === activeDestination
        ? { ...destination, quantities: {} }
        : destination,
    ));
  };

  const removeDestination = (destinationKey: string) => {
    setDestinations((current) => current.filter((destination) => `${keyOf(destination.projectId)}:${keyOf(destination.bomId)}` !== destinationKey));
    if (activeDestination === destinationKey) setActiveDestination("");
  };

  const goTo = (nextStep: number) => {
    if (nextStep < 0 || nextStep > 3) return;
    if (nextStep > 0 && (!selectedSource || hasInvalidDamage)) {
      setError(!selectedSource ? "Select a source project before continuing." : "Choose a reason for every damaged or lost quantity.");
      return;
    }
    if (nextStep > 2 && hasDateError) {
      setError("Enter a planned date for every project BOM with an allocation.");
      return;
    }
    setError("");
    setStep(nextStep);
  };

  const skipProjects = () => {
    setDestinations([]);
    setActiveDestination("");
    setStep(2);
    setError("");
  };

  const save = async (confirm: boolean) => {
    if (!payload) return;
    if (hasInvalidDamage) {
      setError("Choose a reason for every damaged or lost quantity.");
      return;
    }
    if (hasDateError) {
      setError("Enter a planned date for every project BOM with an allocation.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (onSave) {
        await onSave(payload, confirm);
      } else {
        await api.post(API_ROOT, { ...payload, confirm });
      }
      setNotice(confirm ? "Return schedule confirmed." : "Draft saved.");
    } catch (cause) {
      setError(errorMessage(cause, "Could not save the return schedule."));
    } finally {
      setSaving(false);
    }
  };

  const unassignedItems = useMemo(() => siteItems.filter((item) => (unassignedByItem.get(keyOf(item.itemId)) ?? 0) > 0), [siteItems, unassignedByItem]);
  const filteredStoreItems = useMemo(() => unassignedItems.filter((item) => {
    const query = storeSearch.trim().toLowerCase();
    return (!query || item.name.toLowerCase().includes(query) || keyOf(item.itemId).toLowerCase().includes(query))
      && (!storeCategory || item.category === storeCategory);
  }), [unassignedItems, storeSearch, storeCategory]);
  const summaryRows = useMemo(() => {
    const rows: Array<{ key: string; title: string; subtitle: string; units: number; items: Array<{ name: string; itemId: string | number; qty: number; unit: string; reason?: string }> }> = [];
    const storeItems = siteItems.flatMap((item) => {
      const qty = unassignedByItem.get(keyOf(item.itemId)) ?? 0;
      return qty > 0 ? [{ name: item.name, itemId: item.itemId, qty, unit: item.unit }] : [];
    });
    rows.push({ key: "store", title: selectedSource?.storeName ?? "Parent store", subtitle: "Supplied this project", units: totals.toStore, items: storeItems });
    for (const destination of destinations) {
      const items = Object.entries(destination.quantities).flatMap(([id, qty]) => {
        if (amount(qty) === 0) return [];
        const item = itemById.get(id);
        return [{ name: item?.name ?? `Item ${id}`, itemId: id, qty: amount(qty), unit: item?.unit ?? "" }];
      });
      if (items.length === 0) continue;
      const project = projects.find((candidate) => keyOf(candidate.id) === keyOf(destination.projectId));
      const bom = project?.boms.find((candidate) => keyOf(candidate.id) === keyOf(destination.bomId));
      rows.push({
        key: `${keyOf(destination.projectId)}:${keyOf(destination.bomId)}`,
        title: `${project?.name ?? "Project"} · ${bom?.name ?? "BOM"}`,
        subtitle: `Planned ${dateLabel(destination.plannedDate)}`,
        units: destinationUnits(destination),
        items,
      });
    }
    const damageItems = Object.entries(damaged).flatMap(([id, entry]) => {
      if (amount(entry.qty) === 0) return [];
      const item = itemById.get(id);
      return [{ name: item?.name ?? `Item ${id}`, itemId: id, qty: amount(entry.qty), unit: item?.unit ?? "", reason: entry.reason }];
    });
    if (damageItems.length) {
      rows.push({ key: "damaged", title: "Damaged / lost", subtitle: "Written off with recorded reasons", units: totals.damaged, items: damageItems });
    }
    return rows;
  }, [siteItems, unassignedByItem, selectedSource, totals, destinations, damaged, itemById, projects, destinationUnits]);
  const summaryDetail = summaryRows.find((row) => row.key === summarySelection);
  const emptyDestinations = destinations.filter((destination) => destinationUnits(destination) === 0);

  return (
    <main className="crs" ref={layoutRef}>
      <style>{`
        .crs{--bg:#f5f7fa;--surface:#fff;--surface2:#f8fafc;--text:#17212f;--muted:#667386;--line:#dce3eb;--accent:#2563a6;--accent-soft:#eaf3fb;--good:#16794b;--warn:#9b5b00;--bad:#b43b38;min-height:100vh;background:var(--bg);color:var(--text);font:14px/1.45 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;padding-bottom:100px}
        .crs *{box-sizing:border-box}.crs button,.crs input,.crs select{font:inherit;color:inherit}.crs button{cursor:pointer}.crs button:disabled{cursor:not-allowed;opacity:.5}.crs-header{max-width:1280px;margin:auto;padding:30px 28px 18px}.crs-eyebrow{font-size:11px;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:var(--accent)}.crs h1{font-size:27px;letter-spacing:-.03em;line-height:1.2;margin:5px 0 7px}.crs-header p{margin:0;color:var(--muted);max-width:740px}.crs-steps{max-width:1280px;margin:0 auto 18px;padding:0 28px;display:grid;grid-template-columns:repeat(4,1fr)}
        .crs-step{position:relative;display:flex;align-items:center;gap:10px;padding:12px 10px;border:0;background:transparent;text-align:left;color:var(--muted)}.crs-step:not(:last-child):after{content:"";position:absolute;height:1px;background:var(--line);left:44px;right:-6px;top:24px;z-index:0}.crs-step-number{z-index:1;display:grid;place-items:center;width:27px;height:27px;border:1px solid var(--line);border-radius:50%;background:var(--surface);font-size:12px;font-weight:700}.crs-step.active{color:var(--text)}.crs-step.active .crs-step-number,.crs-step.completed .crs-step-number{border-color:var(--accent);background:var(--accent);color:white}.crs-step.completed{color:var(--good)}.crs-step-label{z-index:1;background:var(--bg);padding-right:7px;font-size:12px;font-weight:650}.crs-step:focus-visible,.crs button:focus-visible,.crs input:focus-visible,.crs select:focus-visible,.crs [tabindex]:focus-visible{outline:3px solid #70aee8;outline-offset:2px}
        .crs-panel{max-width:1224px;margin:0 auto;padding:24px 26px;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:0 3px 14px #17212f0a;min-height:440px}.crs-panel-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:20px}.crs-panel-heading h2{font-size:19px;letter-spacing:-.02em;margin:0}.crs-panel-heading p{margin:5px 0 0;color:var(--muted)}.crs-field{display:flex;flex-direction:column;gap:6px;min-width:0}.crs-label{font-size:12px;font-weight:650}.crs input,.crs select{border:1px solid var(--line);border-radius:7px;background:var(--surface);padding:9px 11px;min-height:38px;width:100%}.crs input[type=number]{text-align:right;font-variant-numeric:tabular-nums}.crs-select-source{max-width:540px}.crs-info-grid{display:flex;gap:26px;margin:16px 0 22px;padding:13px 15px;border:1px solid var(--line);border-radius:8px;background:var(--surface2)}.crs-info-item{display:flex;flex-direction:column;gap:2px}.crs-info-item span:first-child{color:var(--muted);font-size:11px}.crs-info-item strong{font-size:13px}.crs-toolbar{display:flex;align-items:end;gap:10px;flex-wrap:wrap;margin:15px 0 12px}.crs-search{flex:1 1 220px}.crs-toolbar .crs-field{min-width:160px}.crs-check{display:flex;align-items:center;gap:7px;min-height:38px;color:var(--muted)}.crs-check input{width:15px;min-height:15px}.crs-table-wrap{border:1px solid var(--line);border-radius:8px;overflow:hidden}.crs-table{width:100%;border-collapse:collapse;font-size:12px}.crs-table th{text-align:left;color:var(--muted);font-size:10px;letter-spacing:.04em;text-transform:uppercase;font-weight:700;background:var(--surface2);padding:10px 12px;white-space:nowrap}.crs-table td{border-top:1px solid var(--line);padding:9px 12px;vertical-align:middle}.crs-table tr{height:68px}.crs-table td.numeric,.crs-table th.numeric{text-align:right;font-variant-numeric:tabular-nums}.crs-item-name{font-weight:650}.crs-item-meta{display:block;color:var(--muted);font-size:11px;margin-top:2px}.crs-cell-control{width:110px!important;min-height:34px!important;padding:6px 8px!important}.crs-damage-cell{display:flex;align-items:center;gap:7px}.crs-damage-cell select{max-width:132px}.crs-virtual{overflow:auto;position:relative;overscroll-behavior:contain}.crs-virtual .crs-table{table-layout:fixed}.crs-empty{position:absolute;inset:0;display:grid;place-items:center;color:var(--muted);background:var(--surface)}.crs-note{padding:10px 12px;border-radius:7px;color:var(--muted);background:var(--surface2);margin-top:12px;font-size:12px}.crs-destination-layout{display:grid;grid-template-columns:240px minmax(0,1fr);gap:18px}.crs-destination-list{display:flex;flex-direction:column;gap:8px}.crs-chip{padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--surface2)}.crs-chip.active{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}.crs-chip-top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.crs-chip-title{font-weight:650;font-size:12px}.crs-chip-units{color:var(--muted);font-size:11px;white-space:nowrap}.crs-chip input{margin-top:8px;min-height:34px;padding:6px 8px}.crs-chip-actions{display:flex;gap:8px;align-items:center;margin-top:8px}.crs-link{border:0;background:transparent;color:var(--accent);padding:3px 0;font-size:12px;font-weight:650}.crs-icon-button{border:0;background:transparent;color:var(--muted);padding:3px 5px}.crs-add-card{padding:14px;border:1px dashed var(--line);border-radius:8px;margin-top:6px}.crs-add-card h3{margin:0 0 12px;font-size:13px}.crs-add-fields{display:grid;grid-template-columns:1fr 1fr auto;gap:9px;align-items:end}.crs-add-fields .crs-field{min-width:0}.crs-btn{border:1px solid var(--line);background:var(--surface);border-radius:7px;padding:9px 13px;font-size:12px;font-weight:650;white-space:nowrap}.crs-btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}.crs-btn.ghost{color:var(--accent);border-color:transparent;background:transparent}.crs-btn.danger{color:var(--bad)}.crs-actions{display:flex;gap:8px;flex-wrap:wrap}.crs-max{border:0;background:transparent;color:var(--accent);font-weight:700;font-size:11px;padding:4px}.crs-available{font-size:11px;color:var(--muted)}.crs-unassigned{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:11px 13px;background:var(--accent-soft);border-radius:8px;margin:16px 0;color:var(--text)}.crs-unassigned strong{font-variant-numeric:tabular-nums}.crs-store-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 16px;background:var(--accent-soft);border-radius:8px;margin-bottom:16px}.crs-store-header strong{display:block;font-size:15px}.crs-store-header span{color:var(--muted);font-size:12px}.crs-total-pill{font-size:12px;font-weight:700;color:var(--accent)!important;white-space:nowrap}.crs-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}.crs-tile{padding:15px;border:1px solid var(--line);border-radius:9px;background:var(--surface2)}.crs-tile span{display:block;color:var(--muted);font-size:11px}.crs-tile strong{display:block;font-size:22px;margin-top:5px;font-variant-numeric:tabular-nums}.crs-summary-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(260px,.9fr);gap:16px}.crs-summary-row{cursor:pointer}        .crs-summary-row:hover,.crs-summary-row.selected{background:var(--accent-soft)}.crs-warning{padding:11px 13px;border:1px solid #e8c996;background:#fff8e9;color:var(--warn);border-radius:8px;margin:10px 0;font-size:12px}.crs-error{color:var(--bad);background:#fff0ef;border:1px solid #efc8c5;padding:10px 12px;border-radius:7px;margin:0 auto 10px;max-width:1224px}.crs-success{color:var(--good);background:#edf8f1;border:1px solid #c5e7d2;padding:10px 12px;border-radius:7px;margin:0 auto 10px;max-width:1224px}.crs-footer{position:fixed;z-index:10;bottom:0;left:0;right:0;background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -4px 14px #17212f0a}.crs-footer-inner{max-width:1224px;margin:auto;padding:13px 26px;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}.crs-footer-message{width:100%;color:var(--bad);font-size:12px}.crs-footer-note{color:var(--muted);font-size:12px}.crs-footer-actions{display:flex;gap:8px}.crs-loading{padding:60px;text-align:center;color:var(--muted)}.crs-empty-hint{padding:26px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:8px}.crs-subtitle{color:var(--muted);font-size:11px}.crs-inline{display:flex;align-items:center;gap:7px}.crs-qty{font-weight:650;font-variant-numeric:tabular-nums}.crs-tooltip{cursor:help;text-decoration:underline dotted;text-underline-offset:3px}
        @media(prefers-color-scheme:dark){.crs{--bg:#111820;--surface:#18222d;--surface2:#1d2935;--text:#e7edf4;--muted:#a3afbd;--line:#334150;--accent:#75b9f1;--accent-soft:#20374a;--good:#75d29e;--warn:#f0bb62;--bad:#ff8b82;box-shadow:none}.crs-warning{background:#332b1c;border-color:#66502b}.crs-error{background:#381f20;border-color:#713b3c}.crs-success{background:#1b3328;border-color:#315e46}.crs-footer{box-shadow:0 -4px 14px #0003}.crs-step-label{background:var(--bg)}}
        @media(max-width:850px){.crs-header{padding:22px 18px 15px}.crs-steps{padding:0 12px}.crs-step{padding:10px 5px;gap:6px}.crs-step-label{font-size:10px}.crs-panel{margin:0 12px;padding:18px 14px}.crs-destination-layout{grid-template-columns:1fr}.crs-destination-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}.crs-summary-layout{grid-template-columns:1fr}.crs-tiles{grid-template-columns:repeat(2,1fr)}}
        @media(max-width:560px){.crs-header{padding:20px 14px 12px}.crs h1{font-size:23px}.crs-steps{padding:0 5px}.crs-step{justify-content:center}.crs-step-label{display:none}.crs-step:not(:last-child):after{left:34px;right:-12px}.crs-panel{margin:0 8px;padding:16px 10px;min-height:0}.crs-info-grid{gap:14px;flex-wrap:wrap}.crs-table th,.crs-table td{padding:8px;font-size:11px}.crs-cell-control{width:80px!important}.crs-add-fields{grid-template-columns:1fr}.crs-footer-inner{padding:10px 12px}.crs-footer-note{display:none}.crs-footer-actions{width:100%;justify-content:flex-end}.crs-btn{padding:9px 10px}.crs-footer-actions .crs-btn:first-child{margin-right:auto}.crs-toolbar .crs-field{min-width:130px}}
        .crs-footer{left:0;right:auto;width:100%;transform:none;border:1px solid var(--line);border-bottom:0;border-radius:12px 12px 0 0}
      `}</style>

      <header className="crs-header">
        <div className="crs-eyebrow">Materials · Planning</div>
        <h1>Create return schedule</h1>
        <p>Plan where materials from a finishing project site will go next. Saving this schedule does not move stock or create a dispatch.</p>
      </header>

      <nav className="crs-steps" aria-label="Return schedule steps">
        {STEPS.map((title, index) => {
          const canVisit = index <= step || (index === 1 && Boolean(selectedSource) && !hasInvalidDamage);
          return (
            <button
              type="button"
              key={title}
              className={`crs-step ${step === index ? "active" : ""} ${index < step ? "completed" : ""}`}
              disabled={!canVisit}
              onClick={() => goTo(index)}
              aria-current={step === index ? "step" : undefined}
            >
              <span className="crs-step-number">{index < step ? "✓" : index + 1}</span>
              <span className="crs-step-label">{title}</span>
            </button>
          );
        })}
      </nav>

      {notice && <div className="crs-success" role="status">{notice}</div>}

      {loading ? <section className="crs-panel crs-loading" aria-live="polite">Loading return schedule data…</section> : (
        <section className="crs-panel">
          {step === 0 && (
            <>
              <div className="crs-panel-heading">
                <div><h2>Choose a source project</h2><p>Select the finishing site whose materials are being planned for return.</p></div>
              </div>
              <div className="crs-field crs-select-source">
                <label className="crs-label" htmlFor="crs-source">Source project</label>
                <select id="crs-source" value={sourceId} onChange={(event) => chooseSource(event.target.value)}>
                  <option value="">Select a project</option>
                  {sources.map((source) => <option key={keyOf(source.id)} value={keyOf(source.id)}>{source.projectName} · ends {dateLabel(source.endDate)}</option>)}
                </select>
              </div>
              {selectedSource && (
                <>
                  <div className="crs-info-grid">
                    <div className="crs-info-item"><span>Supplying store</span><strong>{selectedSource.storeName}</strong></div>
                    <div className="crs-info-item"><span>Items on site</span><strong>{itemsLoading ? "Loading…" : siteItems.length.toLocaleString()}</strong></div>
                    <div className="crs-info-item"><span>Project ends</span><strong>{dateLabel(selectedSource.endDate)}</strong></div>
                  </div>
                  <div className="crs-toolbar">
                    <div className="crs-field crs-search"><label htmlFor="crs-item-search" className="crs-label">Search items</label><input id="crs-item-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by item name or ID" /></div>
                    <div className="crs-field"><label htmlFor="crs-category" className="crs-label">Category</label><select id="crs-category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
                    <div className="crs-field"><label htmlFor="crs-damage-filter" className="crs-label">Items</label><select id="crs-damage-filter" value={damagedOnly ? "damaged" : "all"} onChange={(event) => setDamagedOnly(event.target.value === "damaged")}><option value="all">All items</option><option value="damaged">Damaged / lost</option></select></div>
                  </div>
                  {itemsLoading ? <div className="crs-empty-hint">Loading site items…</div> : (
                    <div className="crs-table-wrap">
                      <table className="crs-table" aria-label="Source project site items">
                        <thead><tr><th>Item</th><th className="numeric">On site</th><th>Damaged / lost qty and reason</th></tr></thead>
                      </table>
                      <VirtualList
                        rows={filteredItems}
                        rowHeight={68}
                        columnCount={3}
                        label="Source items"
                        renderRow={(item) => {
                          const id = keyOf(item.itemId);
                          const entry = damaged[id] ?? { qty: 0, reason: "" };
                          return <tr key={id}>
                            <td><span className="crs-item-name">{item.name}</span><span className="crs-item-meta">ID {id}{item.category ? ` · ${item.category}` : ""}</span></td>
                            <td className="numeric">{amount(item.onSite).toLocaleString()} {item.unit}</td>
                            <td><div className="crs-damage-cell">
                              <label className="crs-subtitle" htmlFor={`damage-${id}`}>Qty</label>
                              <input className="crs-cell-control" id={`damage-${id}`} type="number" min={0} max={Math.max(0, amount(item.onSite) - (allocatedByItem.get(id) ?? 0))} step={1} value={entry.qty || ""} aria-label={`Damaged or lost quantity for ${item.name}`} onChange={(event) => setDamage(item.itemId, "qty", event.target.value)} />
                              {entry.qty > 0 && <select aria-label={`Reason for ${item.name}`} value={entry.reason} onChange={(event) => setDamage(item.itemId, "reason", event.target.value)}><option value="">Choose reason</option>{REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}</select>}
                            </div></td>
                          </tr>;
                        }}
                      />
                    </div>
                  )}
                  <div className="crs-note">Every item on site is considered available. Damaged, lost, or consumed quantities cannot be allocated to a project and require a reason.</div>
                </>
              )}
              {sources.length === 0 && <div className="crs-empty-hint">No source projects were returned by the API.</div>}
            </>
          )}

          {step === 1 && (
            <>
              <div className="crs-panel-heading">
                <div><h2>Allocate to other projects</h2><p>Split quantities across destination BOMs. Remaining quantities return to {selectedSource?.storeName ?? "the supplying store"}.</p></div>
              </div>
              <div className="crs-unassigned"><span><strong>{remainingTotal.toLocaleString()} units</strong> remain unassigned and will return to the store.</span><span>{destinations.length} destination{destinations.length === 1 ? "" : "s"}</span></div>
              <div className="crs-destination-layout">
                <aside>
                  <div className="crs-destination-list">
                    {destinations.map((destination) => {
                      const destinationKey = `${keyOf(destination.projectId)}:${keyOf(destination.bomId)}`;
                      const project = projects.find((candidate) => keyOf(candidate.id) === keyOf(destination.projectId));
                      const bom = project?.boms.find((candidate) => keyOf(candidate.id) === keyOf(destination.bomId));
                      const isActive = activeDestination === destinationKey;
                      return <div key={destinationKey} className={`crs-chip ${isActive ? "active" : ""}`}>
                        <div className="crs-chip-top">
                          <button type="button" className="crs-link crs-chip-title" onClick={() => setActiveDestination(destinationKey)}>{project?.name} · {bom?.name}</button>
                          <span className="crs-chip-units">{destinationUnits(destination)} units</span>
                        </div>
                        <label className="crs-subtitle" htmlFor={`date-${destinationKey}`}>Planned date {destinationUnits(destination) > 0 ? "*" : ""}</label>
                        <input id={`date-${destinationKey}`} type="date" value={destination.plannedDate} onChange={(event) => setDestinations((current) => current.map((row) => `${keyOf(row.projectId)}:${keyOf(row.bomId)}` === destinationKey ? { ...row, plannedDate: event.target.value } : row))} />
                        <div className="crs-chip-actions">
                          <button type="button" className="crs-link" onClick={() => removeDestination(destinationKey)}>Remove</button>
                        </div>
                      </div>;
                    })}
                  </div>
                  <div className="crs-add-card">
                    <h3>+ Add project BOM</h3>
                    <div className="crs-add-fields">
                      <div className="crs-field">
                        <label className="crs-label" htmlFor="crs-project-choice">Project</label>
                        <select id="crs-project-choice" value={projectChoice} onChange={(event) => { setProjectChoice(event.target.value); setBomChoice(""); }}>
                          <option value="">Choose project</option>
                          {projects.filter((project) => keyOf(project.id) !== keyOf(selectedSource?.id ?? "")).map((project) => {
                            const reason = projectReason(project);
                            return <option key={keyOf(project.id)} value={keyOf(project.id)} disabled={Boolean(reason)}>{project.name}{reason ? ` — ${reason}` : ""}</option>;
                          })}
                        </select>
                      </div>
                      <div className="crs-field">
                        <label className="crs-label" htmlFor="crs-bom-choice">BOM</label>
                        <select id="crs-bom-choice" value={bomChoice} onChange={(event) => setBomChoice(event.target.value)} disabled={!selectedProjectForPicker}>
                          <option value="">Choose BOM</option>
                          {(selectedProjectForPicker?.boms ?? []).map((bom) => {
                            const key = `${keyOf(selectedProjectForPicker?.id ?? "")}:${keyOf(bom.id)}`;
                            const reason = destinationByKey.has(key) ? "Already added" : getBomReason(bom);
                            return <option key={keyOf(bom.id)} value={keyOf(bom.id)} disabled={Boolean(reason)}>{bom.name}{reason ? ` — ${reason}` : ""}</option>;
                          })}
                        </select>
                      </div>
                      <button type="button" className="crs-btn primary" onClick={addDestination} disabled={!projectChoice || !bomChoice}>Add</button>
                    </div>
                  </div>
                </aside>
                <div>
                  {!selectedDestination || !destinationBom ? <div className="crs-empty-hint">Add a project BOM to start allocating items.</div> : (
                    <>
                      <div className="crs-toolbar">
                        <div className="crs-field crs-search"><label className="crs-label" htmlFor="crs-dest-search">Search</label><input id="crs-dest-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search item name or ID" /></div>
                        <div className="crs-field"><label className="crs-label" htmlFor="crs-dest-category">Category</label><select id="crs-dest-category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
                        <label className="crs-check"><input type="checkbox" checked={onlyAvailable} onChange={(event) => setOnlyAvailable(event.target.checked)} />Only items on site</label>
                        <div className="crs-actions">
                          <button className="crs-btn" type="button" onClick={fillAll}>Fill all available</button>
                          <button className="crs-btn" type="button" onClick={clearDestination}>Clear</button>
                        </div>
                      </div>
                      <div className="crs-table-wrap">
                        <table className="crs-table" aria-label="Destination BOM lines">
                          <thead><tr><th>Item</th><th className="numeric">BOM qty</th><th className="numeric">Already covered</th><th className="numeric">Still needed</th><th className="numeric">Available here</th><th className="numeric">Send</th></tr></thead>
                        </table>
                        <VirtualList
                          rows={filteredDestinationLines}
                          rowHeight={68}
                            columnCount={6}
                          label="Destination BOM lines"
                          renderRow={(line) => {
                            const id = keyOf(line.itemId);
                            const item = itemById.get(id);
                            const state = getBomLineState(line, selectedDestination);
                            const assigned = amount(selectedDestination.quantities[id] ?? 0);
                            const covered = amount(line.fromStore) + amount(line.onPR) + amount(line.otherPlans);
                            return <tr key={`${keyOf(destinationBom.id)}-${id}`}>
                              <td><span className="crs-item-name">{item?.name ?? `Item ${id}`}</span><span className="crs-item-meta">ID {id}{item?.category ? ` · ${item.category}` : ""}</span></td>
                              <td className="numeric">{amount(line.required)}</td>
                              <td className="numeric"><span className="crs-tooltip" title={`Store: ${amount(line.fromStore)} · PR: ${amount(line.onPR)} · Other plans: ${amount(line.otherPlans)}`}>{covered}{line.otherPlans > 0 ? <span className="crs-item-meta">{line.otherPlans} in other plans</span> : null}</span></td>
                              <td className="numeric">{Math.max(0, state.remainingNeed)}</td>
                              <td className="numeric">{state.available}</td>
                              <td className="numeric"><div className="crs-inline" style={{ justifyContent: "flex-end" }}>
                                <input className="crs-cell-control" type="number" min={0} max={state.max} step={1} value={assigned || ""} aria-label={`Send quantity for ${item?.name ?? id}`} onChange={(event) => updateAllocation(activeDestination, line.itemId, event.target.value, state.max)} />
                                <button type="button" className="crs-max" aria-label={`Set maximum quantity for ${item?.name ?? id}`} onClick={() => updateAllocation(activeDestination, line.itemId, String(state.max), state.max)}>Max</button>
                              </div></td>
                            </tr>;
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="crs-panel-heading">
                <div><h2>Return to store</h2><p>Any available quantity not allocated to a project returns automatically to the supplying store.</p></div>
              </div>
              <div className="crs-store-header">
                <div><strong>{selectedSource?.storeName ?? "Parent store"}</strong><span>This is the store that supplied {selectedSource?.projectName ?? "the project"}.</span></div>
                <span className="crs-total-pill">{remainingTotal.toLocaleString()} units to return</span>
              </div>
              <div className="crs-toolbar">
                <div className="crs-field crs-search"><label htmlFor="crs-store-search" className="crs-label">Search items</label><input id="crs-store-search" value={storeSearch} onChange={(event) => setStoreSearch(event.target.value)} placeholder="Search by item name or ID" /></div>
                <div className="crs-field"><label htmlFor="crs-store-category" className="crs-label">Category</label><select id="crs-store-category" value={storeCategory} onChange={(event) => setStoreCategory(event.target.value)}><option value="">All categories</option>{categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
              </div>
              <div className="crs-table-wrap">
                <table className="crs-table" aria-label="Return to store breakdown">
                  <thead><tr><th>Item</th><th className="numeric">On site</th><th className="numeric">Damaged / lost</th><th className="numeric">To projects</th><th className="numeric">To store</th></tr></thead>
                </table>
                <VirtualList
                  rows={filteredStoreItems}
                  rowHeight={68}
                  columnCount={5}
                  label="Items returning to store"
                  renderRow={(item) => {
                    const id = keyOf(item.itemId);
                    return <tr key={id}>
                      <td><span className="crs-item-name">{item.name}</span><span className="crs-item-meta">ID {id}{item.category ? ` · ${item.category}` : ""}</span></td>
                      <td className="numeric">{amount(item.onSite)} {item.unit}</td>
                      <td className="numeric">{damagedByItem.get(id) ?? 0}</td>
                      <td className="numeric">{allocatedByItem.get(id) ?? 0}</td>
                      <td className="numeric crs-qty">{unassignedByItem.get(id) ?? 0}</td>
                    </tr>;
                  }}
                />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="crs-panel-heading">
                <div><h2>Review return schedule</h2><p>Check quantities and destinations before saving. Stock and transport are not moved or booked by this plan.</p></div>
              </div>
              <div className="crs-tiles">
                <div className="crs-tile"><span>Units on site</span><strong>{totals.onSite.toLocaleString()}</strong></div>
                <div className="crs-tile"><span>To projects</span><strong>{totals.toProjects.toLocaleString()}</strong></div>
                <div className="crs-tile"><span>To store</span><strong>{totals.toStore.toLocaleString()}</strong></div>
                <div className="crs-tile"><span>Damaged / lost</span><strong>{totals.damaged.toLocaleString()}</strong></div>
              </div>
              {dateWarnings.map((warning) => <div className="crs-warning" key={warning} role="status">Date conflict: {warning} This is a warning; you can still save.</div>)}
              {emptyDestinations.length > 0 && <div className="crs-warning" role="status">{emptyDestinations.length} BOM{emptyDestinations.length === 1 ? " was" : "s were"} added with no allocated quantity and will be left out of the saved schedule.</div>}
              <div className="crs-summary-layout">
                <div className="crs-table-wrap">
                  <table className="crs-table" aria-label="Return destinations">
                    <thead><tr><th>Destination</th><th>Plan detail</th><th className="numeric">Lines</th><th className="numeric">Units</th></tr></thead>
                  </table>
                  <VirtualList
                    rows={summaryRows}
                    rowHeight={68}
                    columnCount={4}
                    label="Return destinations"
                    renderRow={(row) => <tr key={row.key} className={`crs-summary-row ${summarySelection === row.key ? "selected" : ""}`} onClick={() => setSummarySelection(row.key)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setSummarySelection(row.key); }} tabIndex={0} aria-label={`${row.title}, ${row.units} units`}>
                        <td><span className="crs-item-name">{row.title}</span></td><td>{row.subtitle}</td><td className="numeric">{row.items.length}</td><td className="numeric crs-qty">{row.units.toLocaleString()}</td>
                    </tr>}
                  />
                </div>
                <div>
                  <h3 style={{ margin: "2px 0 10px", fontSize: 14 }}>{summaryDetail?.title ?? "Destination items"}</h3>
                  {summaryDetail?.items.length ? (
                    <div className="crs-table-wrap">
                      <table className="crs-table" aria-label="Selected destination items"><thead><tr><th>Item</th><th>Reason</th><th className="numeric">Qty</th></tr></thead></table>
                      <VirtualList
                        rows={summaryDetail.items}
                        rowHeight={68}
                        columnCount={3}
                        label="Selected destination items"
                        renderRow={(item) => <tr key={keyOf(item.itemId)}>
                          <td>{item.name}<span className="crs-item-meta">ID {keyOf(item.itemId)}</span></td>
                          <td>{item.reason ?? "—"}</td>
                          <td className="numeric">{item.qty} {item.unit}</td>
                        </tr>}
                      />
                    </div>
                  ) : <div className="crs-empty-hint">No items in this destination.</div>}
                </div>
              </div>
              <div className="crs-note">Damaged / lost quantities are written off with their selected reason. Project allocations are grouped by project BOM and planned date.</div>
            </>
          )}
        </section>
      )}

      <footer
        className="crs-footer"
        style={footerBounds ? { left: footerBounds.left, width: footerBounds.width } : undefined}
      >
        <div className="crs-footer-inner">
          {error && <div className="crs-footer-message" role="alert">{error}</div>}
          <div className="crs-footer-note">{step === 0 ? "Choose a source and record any damaged or lost quantities." : step === 1 ? `${remainingTotal.toLocaleString()} units will return to the supplying store.` : step === 2 ? `Returning to ${selectedSource?.storeName ?? "the supplying store"}.` : "Save as a draft or confirm this plan."}</div>
          <div className="crs-footer-actions">
            {step > 0 && <button type="button" className="crs-btn" onClick={() => goTo(step - 1)} disabled={saving}>Back</button>}
            {step === 0 && <button type="button" className="crs-btn primary" onClick={() => goTo(1)} disabled={!selectedSource || itemsLoading || hasInvalidDamage}>Next</button>}
            {step === 1 && <>
              <button type="button" className="crs-btn ghost" onClick={skipProjects}>Skip, send everything to store</button>
              <button type="button" className="crs-btn primary" onClick={() => goTo(2)} disabled={hasDateError}>Next</button>
            </>}
            {step === 2 && <button type="button" className="crs-btn primary" onClick={() => goTo(3)}>Review summary</button>}
            {step === 3 && <>
              <button type="button" className="crs-btn" onClick={() => save(false)} disabled={saving || !payload}>{saving ? "Saving…" : "Save draft"}</button>
              <button type="button" className="crs-btn primary" onClick={() => save(true)} disabled={saving || !payload}>{saving ? "Saving…" : "Confirm schedule"}</button>
            </>}
          </div>
        </div>
      </footer>
    </main>
  );
}
