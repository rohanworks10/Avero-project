"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type UserRole = "traveller" | "business" | "admin";

export type User = {
  name: string;
  email: string;
  role: UserRole;
  hasChosenRole?: boolean;
};

type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  login: (email: string, role?: UserRole) => User;
  signup: (name: string, email: string, role?: UserRole) => User;
  setUserRole: (role: "traveller" | "business") => void;
  logout: () => void;
};

const STORAGE_KEY = "avero-user";
const USERS_REGISTRY_KEY = "avero_users_registry";
const BUSINESS_DRAFT_STORAGE_KEY = "avero_business_draft";

const AuthContext = createContext<AuthContextValue | null>(null);

function clearBusinessDraft() {
  try {
    sessionStorage.removeItem(BUSINESS_DRAFT_STORAGE_KEY);
  } catch {
    // Session storage can be unavailable in private mode or during SSR.
  }
}

function isUser(value: unknown): value is User {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const hasValidChosenRole =
    record.hasChosenRole === undefined || typeof record.hasChosenRole === "boolean";
  return (
    typeof record.name === "string" &&
    typeof record.email === "string" &&
    (record.role === "traveller" || record.role === "business" || record.role === "admin") &&
    hasValidChosenRole
  );
}

function readRegisteredUsers(): Record<string, User> {
  try {
    const raw = localStorage.getItem(USERS_REGISTRY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, User>;
    }
    return {};
  } catch {
    return {};
  }
}

function saveRegisteredUser(user: User) {
  try {
    const registry = readRegisteredUsers();
    registry[user.email.trim().toLowerCase()] = user;
    localStorage.setItem(USERS_REGISTRY_KEY, JSON.stringify(registry));
  } catch {
    // Storage can be unavailable in private mode or during SSR.
  }
}

function getRegisteredUser(email: string): User | null {
  const registry = readRegisteredUsers();
  const entry = registry[email.trim().toLowerCase()];
  return isUser(entry) ? entry : null;
}

function readStoredUser(): User | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    return isUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredUser(user: User | null) {
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable in private mode or during SSR.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = readStoredUser();
    queueMicrotask(() => {
      if (stored) {
        setUser(stored);
      }
      setIsLoading(false);
    });
  }, []);

  const login = useCallback((email: string, role: UserRole = "traveller"): User => {
    clearBusinessDraft();
    const normalizedEmail = email.trim().toLowerCase();
    const isAdmin = normalizedEmail === "admin@avero.com";
    if (isAdmin) {
      const adminUser: User = {
        name: "Admin",
        email: "admin@avero.com",
        role: "admin",
        hasChosenRole: true,
      };
      setUser(adminUser);
      writeStoredUser(adminUser);
      saveRegisteredUser(adminUser);
      return adminUser;
    }

    const registered = getRegisteredUser(normalizedEmail);
    if (registered) {
      const existingUser: User = {
        name: registered.name,
        email: registered.email,
        role: registered.role,
        hasChosenRole: registered.hasChosenRole !== undefined ? registered.hasChosenRole : true,
      };
      setUser(existingUser);
      writeStoredUser(existingUser);
      return existingUser;
    }

    const name = email.split("@")[0] || "Traveller";
    const next: User = {
      name,
      email,
      role,
      hasChosenRole: true,
    };
    setUser(next);
    writeStoredUser(next);
    saveRegisteredUser(next);
    return next;
  }, []);

  const signup = useCallback((name: string, email: string, role: UserRole = "traveller"): User => {
    clearBusinessDraft();
    // Normal signup must never be able to create an admin
    const effectiveRole: UserRole = role === "admin" ? "traveller" : role;
    const next: User = {
      name,
      email,
      role: effectiveRole,
      hasChosenRole: false,
    };
    setUser(next);
    writeStoredUser(next);
    saveRegisteredUser(next);
    return next;
  }, []);

  const setUserRole = useCallback((newRole: UserRole) => {
    // It must ONLY accept 'traveller' or 'business'. If anything else is passed (especially 'admin'), it must refuse and do nothing.
    if (newRole !== "traveller" && newRole !== "business") {
      return;
    }

    setUser((currentUser) => {
      if (!currentUser) return null;
      // It must not work on the admin account
      if (
        currentUser.email.trim().toLowerCase() === "admin@avero.com" ||
        currentUser.role === "admin"
      ) {
        return currentUser;
      }

      const updated: User = {
        ...currentUser,
        role: newRole,
        hasChosenRole: true,
      };
      writeStoredUser(updated);
      saveRegisteredUser(updated);
      return updated;
    });
  }, []);

  const logout = useCallback(() => {
    console.log("[avero] logout called — clearing user, wizard and current trip");
    clearBusinessDraft();
    setUser(null);
    writeStoredUser(null);
    // Clear wizard and current-trip data so the next login starts with a blank wizard.
    // We cannot call useWizard() here (AuthProvider wraps WizardProvider in layout),
    // so we clear the localStorage keys directly.
    try {
      localStorage.removeItem("avero_wizard_data");
      localStorage.removeItem("avero_current_trip");
    } catch {
      // ignore private/quota errors
    }
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, login, signup, setUserRole, logout }),
    [user, isLoading, login, signup, setUserRole, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
