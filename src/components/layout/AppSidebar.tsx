import type { MouseEvent } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { authService } from "@/services/authService";
import { getAllowedMenuNames, hasMenuPermission } from "@/lib/menuPermissions";
import {
  LayoutDashboard,
  FolderOpen,
  Package,
  Users,
  ShoppingCart,
  FileText,
  ClipboardList,
  Truck,
  BarChart3,
  Settings,
  ChevronLeft,
  Building2,
  Activity,
  CogIcon,
  ChartBarStackedIcon,
  PencilRulerIcon,
  FileQuestionIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  Shield,
  Store,
  Factory,
  PanelTop,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
// Project Manager

// Project Supervisor
const getMenuItems = (userRole: string) => {
  const baseItems = [
    { title: "Dashboard", url: "/", icon: LayoutDashboard },
    { title: 'Store', url: '/stores', icon: Store },
    { title: "Inventory", url: "/inventory", icon: Package },
    { title: "Projects", url: "/projects", icon: FolderOpen },
    { title: "Bill of Materials", url: "/bom", icon: FileText },
    { title: "BOM Allocation", url: "/bom-action", icon: Activity },
    { title: "Purchase Requests", url: "/purchase-requests", icon: ShoppingCart },
    { title: "Purchase Orders", url: "/purchase-orders", icon: FileText },
    { title: "Outsourcing Requests", url: "/outsourcing-requests", icon: Factory },
    { title: "Service Request", url: "/", icon: CogIcon },
    { title: "Service Order", url: "/", icon: CogIcon },
    { title: "Work Request", url: "/work-requests", icon: ClipboardList },
    { title: "Work Order", url: "/work-orders", icon: ClipboardList },
    { title: "Return Schedule", url: "/return-schedule", icon: ClipboardList },
    { title: "Intra-Store Allocation", url: "/material-request", icon: Building2 },
    { title: "MRN List/Challan", url: "/mrn-list", icon: ReceiptTextIcon },
    { title: "Vehicle Request", url: "/vehicle-request", icon: Truck },
    { title: "Gate Pass", url: "/gate-pass", icon: Truck },
    { title: "Change Request", url: "/", icon: PencilLineIcon },
    { title: "Vendors", url: "/vendors", icon: Building2 },
    { title: "Users", url: "/users", icon: Users },
    { title: "Role Management", url: "/role-management", icon: Shield },
    { title: "Query/Issue Log", url: "/query-issue-log", icon: FileQuestionIcon },
    { title: "Reports", url: "/reports", icon: BarChart3 },
    { title: "Project Status Report", url: "/project-report", icon: ChartBarStackedIcon },
    { title: "Measurment Report", url: "/", icon: PencilRulerIcon },
  ];

  // Add BOM Action for Project Supervisor users
  if (userRole === 'Project Supervisor') {
    const arr = [
      { title: "Inventory", url: "/inventory", icon: Activity },
      { title: "BOM Allocation", url: "/bom-action", icon: Activity },
      { title: "Purchase Request", url: "/purchase-requests", icon: ShoppingCart },
      { title: "Purchase Orders", url: "/purchase-orders", icon: FileText },
      { title: "Work Request", url: "/work-requests", icon: ClipboardList },
      { title: "Work Order", url: "/work-orders", icon: ClipboardList },
      { title: "Service Order", url: "/", icon: CogIcon },
      { title: "Intra-Store Allocation", url: "/material-request", icon: Building2 },
      { title: "Vendors", url: "/vendors", icon: Building2 },
      { title: "Users", url: "/users", icon: Activity },
      { title: "Role Management", url: "/role-management", icon: Shield },
    ];
    arr.forEach(item => {
      const index = baseItems.findIndex(i => i.title === item.title);
      if (index !== -1) {
        baseItems.splice(index, 1);
      }
    });
  }

  if (userRole === 'Store Supervisor') {
    const arr = [
      { title: "Projects", url: "/projects", icon: Activity },
      { title: "Purchase Orders", url: "/purchase-orders", icon: FileText },
      { title: "Work Order", url: "/work-orders", icon: ClipboardList },
      { title: "Service Order", url: "/", icon: CogIcon },
      { title: "Project Status Report", url: "/project-report", icon: ChartBarStackedIcon },
      { title: "Measurment Report", url: "/", icon: PencilRulerIcon },
      { title: "Change Request", url: "/", icon: PencilLineIcon },
      { title: "Vendors", url: "/vendors", icon: Building2 },
      { title: "Users", url: "/users", icon: Activity },
      { title: "Role Management", url: "/role-management", icon: Shield },
    ];
    arr.forEach(item => {
      const index = baseItems.findIndex(i => i.title === item.title);
      if (index !== -1) {
        baseItems.splice(index, 1);
      }
    });
  }

  if (userRole === 'Purchase') {
    // const arr[] : array of menu which needs to be remove 
    const arr = [
        { title: "Projects", url: "/projects", icon: Activity },
        { title: "Inventory", url: "/inventory", icon: Package },
        { title: "Bill of Materials", url: "/bom", icon: FileText },
        { title: "BOM Allocation", url: "/bom-action", icon: Activity },
        { title: "Purchase Request", url: "/purchase-requests", icon: ShoppingCart },
        { title: "Work Request", url: "/work-requests", icon: ClipboardList },
        { title: "Service Request", url: "/", icon: CogIcon },
        { title: "Vehicle Request", url: "/vehicle-request", icon: Truck },
        { title: "Gate Pass", url: "/gate-pass", icon: Truck },
        { title: "Intra-Store Allocation", url: "/material-request", icon: Building2 },
        { title: "Users", url: "/users", icon: Users },
        { title: "Role Management", url: "/role-management", icon: Shield },
        { title: "Project Status Report", url: "/project-report", icon: ChartBarStackedIcon },
    ];
    arr.forEach(item => {
      const index = baseItems.findIndex(i => i.title === item.title);
      if (index !== -1) {
        baseItems.splice(index, 1);
      }
    });
  }

  return baseItems;
};

export function AppSidebar() {
  const { state, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const location = useLocation();
  const currentPath = location.pathname;
  const collapsed = state === "collapsed";
  const user = authService.getCurrentUser();
  let menuItems = getMenuItems(user?.role || '');

  // If permissions are available on the user, filter menu items to allowed ones
  const allowedMenuNames = getAllowedMenuNames(user);
  if (allowedMenuNames.length > 0) {
    menuItems = menuItems.filter(item => hasMenuPermission(allowedMenuNames, item.title));
  }

  const isActive = (path: string) => {
    if (path === "/") return currentPath === "/";
    return currentPath.startsWith(path);
  };

  // Function to handle menu item click and auto-close mobile menu
  const handleMenuClick = (event: MouseEvent<HTMLAnchorElement>, targetPath: string) => {
    if (isMobile) {
      setOpenMobile(false);
    }
    if (location.pathname === targetPath) {
      event.preventDefault();
      window.location.reload();
    }
  };

  const labelStateClass = !collapsed
    ? "max-w-[12rem] opacity-100 translate-x-0"
    : "max-w-0 opacity-0 -translate-x-1";
  const collapsedClass = collapsed
    ? "justify-center gap-0 !h-10 !w-10 !p-0 mx-auto"
    : "h-10 gap-3 px-3";

  // Sidebar primitives can handle the active styling.
  const resolveIsActive = (item: { url: string }) => isActive(item.url);

  const getNavClassName = ({ isActive: active }: { isActive: boolean }) => {
    return active
      ? `nav-pill nav-pill-active text-white ${collapsedClass}`
      : `nav-pill hover:border-sidebar-border/70 hover:bg-sidebar-accent/70 hover:text-white ${collapsedClass}`;
  };


  return (
    <Sidebar
      collapsible="icon"
      className={`${collapsed ? "w-14" : "w-[16rem]"} transition-smooth border-r-0 bg-transparent`}
    >
      <div className="sidebar-shell flex h-full flex-col overflow-hidden">
        <div className={`relative flex h-16 items-center border-b border-sidebar-border ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
          <div className= { `${collapsed ? "" : "gap-3"} flex items-center` }>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <PanelTop className="h-5 w-5 text-sidebar-primary-foreground" />
            </div>
            <div className={`overflow-hidden transition-all duration-300 ease-out ${labelStateClass}`}>
              <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.24em] text-sidebar-foreground/60">
                Project Control
              </p>
              <h1 className="whitespace-nowrap text-base font-semibold tracking-[0.01em] text-sidebar-foreground">
                Pavillions and Interiors
              </h1>
            </div>
          </div>
          {!collapsed && (
            <button
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              className="rounded-md border border-sidebar-border bg-sidebar-accent p-2 text-sidebar-foreground transition-colors hover:bg-sidebar-accent/80 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4 transition-transform" />
            </button>
          )}
        </div>

        <SidebarContent className={`${collapsed ? "px-2 py-3" : "p-4"} [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-primary/25 [&::-webkit-scrollbar-track]:bg-transparent scrollbar-thin`}>
          <SidebarGroup className={collapsed ? "p-0" : undefined}>
            <SidebarGroupLabel
              className={`mb-2 overflow-hidden px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-sidebar-foreground/55 transition-all duration-300 ease-out ${labelStateClass}`}
            >
              Operations
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="space-y-1">
                {menuItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={resolveIsActive(item)} tooltip={item.title}>
                      <NavLink 
                        to={item.url} 
                        end={item.url === "/"} 
                        className={getNavClassName}
                        onClick={(event) => handleMenuClick(event, item.url)}
                      >
                        <item.icon className="h-5 w-5 flex-shrink-0" />
                        <span
                          className={`inline-block overflow-hidden whitespace-nowrap font-medium tracking-[0.01em] transition-all duration-300 ease-out ${labelStateClass}`}
                        >
                          {item.title}
                        </span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <div className="mt-auto pt-6">
            <SidebarGroup className={collapsed ? "p-0" : undefined}>
              <SidebarGroupLabel
                className={`mb-2 overflow-hidden px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-sidebar-foreground/55 transition-all duration-300 ease-out ${labelStateClass}`}
              >
                Preferences
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={currentPath.startsWith("/settings")} tooltip="Settings">
                      <NavLink 
                        to="/settings" 
                        className={getNavClassName}
                        onClick={(event) => handleMenuClick(event, "/settings")}
                      >
                        <Settings className="h-5 w-5 flex-shrink-0" />
                        <span
                          className={`inline-block overflow-hidden whitespace-nowrap font-medium transition-all duration-300 ease-out ${labelStateClass}`}
                        >
                          Settings
                        </span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </div>
      </SidebarContent>
      </div>
    </Sidebar>
  );
}
