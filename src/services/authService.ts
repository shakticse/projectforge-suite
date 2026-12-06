import api from '@/lib/api';
//import { apiService } from "@/lib/api"; 
import { roleService } from '@/services/roleService';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignupData {
  name: string;
  email: string;
  password: string;
  role: string;
}

export interface User {
  id?: string;
  name: string;
  email: string;
  role: string;
  department?: string;
  storeId?: number;
  avatar?: string;
}

export const authService = {
  async login(credentials: LoginCredentials) {
    // Demo credentials for different user roles
    const demoUsers = [
      {
        email: 'pm@projecthub.com',
        password: 'password',
        user: {
          id: '1',
          name: 'John Doe',
          email: 'pm@projecthub.com',
          role: 'Project Manager',
          department: 'Admin',
          avatar: 'JD'
        }
      },
      {
        email: 'supervisor@projecthub.com',
        password: 'password',
        user: {
          id: '2',
          name: 'Jane Smith',
          email: 'supervisor@projecthub.com',
          role: 'Project Supervisor',
          department: 'Operations',
          avatar: 'JS'
        }
      },
      {
        email: 'store@projecthub.com',
        password: 'password',
        user: {
          id: '3',
          name: 'Mike Wilson',
          email: 'store@projecthub.com',
          role: 'Store Supervisor',
          department: 'Store',
          avatar: 'MW'
        }
      },
      {
        email: 'purchase@projecthub.com',
        password: 'password',
        user: {
          id: '4',
          name: 'Dave',
          email: 'purchase@projecthub.com',
          role: 'Purchase',
          department: 'Store',
          avatar: 'DS'
        }
      }
    ];

    // // Check for demo credentials
    // const demoUser = demoUsers.find(
    //   demo => demo.email === credentials.email && demo.password === credentials.password
    // );

    // if (demoUser) {
    //   const token = `demo-jwt-token-${demoUser.user.id}`;
    //   localStorage.setItem('auth_token', token);
    //   localStorage.setItem('user', JSON.stringify(demoUser.user));
    //   return { token, user: demoUser.user };
    // }

    // For other credentials, make API call
    const response = await api.post('/api/auth/login', credentials);
    const data = response.data || {};

    // If backend signals MFA required, forward that to the caller so the UI can redirect to the MFA step
    if (data.message == "MFA_REQUIRED") {
      return { mfaRequired: true, mfaToken: data.mfaToken, email: credentials.email };
    }

    const { token, refreshToken, name, email, role, department, avatar, message, permissions, storeId } = data;
    if (token) {
      const user = {
        name: name,
        email: email,
        role: role,
        department: department,
        storeId: storeId,
        avatar: avatar,
        permissions: permissions
      };
      this.setSession(token, user, refreshToken);
      // Fetch role permissions and menus to build allowed paths (best-effort)
      try {
        const menus: any = await roleService.getAllMenu();

        // // Determine role id when available
        // let roleId: string | number | undefined = undefined;
        // if (typeof role === 'number' || /^[0-9]+$/.test(String(role))) roleId = role;
        // // If role appears to be a name, try to find it in roles list
        // if (!roleId) {
        //   try {
        //     const allRoles: any = await roleService.getAllRoles();
        //     const found = (allRoles || []).find((r: any) => (r.Name ?? r.name ?? '').toLowerCase() === String(role).toLowerCase());
        //     if (found) roleId = found.RoleId ?? found.id ?? found.roleId;
        //   } catch (e) {
        //     // ignore
        //   }
        // }

        // let permissions: any[] = [];
        // if (roleId) {
        //   try {
        //     const roleDetails: any = await roleService.getRoleById(roleId);
        //     permissions = roleDetails?.Permissions || roleDetails?.permissions || [];
        //   } catch (e) {
        //     // ignore
        //   }
        // }

        // Build allowed menu names and attach
        const allowedMenus = (permissions || []).filter(p => p.canCreate || p.canView || p.canUpdate || p.canDelete).map((p: any) => Number(p.MenuId ?? p.menuId ?? p.menu_id));
        const allowedMenuNames = (menus || []).filter((m: any) => allowedMenus.includes(Number(m.id))).map((m: any) => m.menuName);
        (user as any).allowedMenuNames = allowedMenuNames;
        // Also attach raw permissions for later checks
        (user as any).permissions = permissions;
      } catch (e) {
        // best-effort: if fetching menu/permissions fails, don't block login
        console.warn('Failed to fetch role permissions on login', e);
      }
      localStorage.setItem('user', JSON.stringify(user));
      return { token, user };
    }
    else {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
      throw (message);
    }
  },

  async signup(data: SignupData) {
    const response = await api.post('/auth/signup', data);
    return response.data;
  },

  async logout() {
    const refreshToken = localStorage.getItem('refresh_token');
    try {
      await api.post('/api/auth/logout', { refreshToken });
    } catch (error) {
      // Log the error but don't throw - we still want to clear local storage
      console.warn('Logout API call failed, but continuing with local cleanup:', error);
    } finally {
      // Always clear local storage regardless of API call success/failure
      localStorage.removeItem('auth_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
    }
  },

  getCurrentUser(): User | null {
    const user = localStorage.getItem('user');
    if (!user) return null;
    try {
      return JSON.parse(user) as User;
    } catch (error) {
      console.error('Stored user session is invalid.', error);
      localStorage.removeItem('user');
      localStorage.removeItem('auth_token');
      localStorage.removeItem('refresh_token');
      return null;
    }
  },

  getToken(): string | null {
    return localStorage.getItem('auth_token');
  },

  isAuthenticated(): boolean {
    return !!this.getToken();
  },

  // programmatically set session (used after MFA verification)
  setSession(token: string, user: User, refreshToken?: string) {
    if (token) localStorage.setItem('auth_token', token); else localStorage.removeItem('auth_token');
    if (user) localStorage.setItem('user', JSON.stringify(user)); else localStorage.removeItem('user');
    if (refreshToken) localStorage.setItem('refresh_token', refreshToken);
    else localStorage.removeItem('refresh_token');
  }
};