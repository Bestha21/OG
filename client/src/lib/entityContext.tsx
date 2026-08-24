import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Entity } from "@shared/schema";

interface EntityContextType {
  entities: Entity[];
  selectedEntityId: number | null;
  selectedEntityIds: number[];
  setSelectedEntityId: (id: number | null) => void;
  setSelectedEntityIds: (ids: number[]) => void;
  selectedEntity: Entity | undefined;
  isLoading: boolean;
  entityFilterParam: string;
}

const EntityContext = createContext<EntityContextType>({
  entities: [],
  selectedEntityId: null,
  selectedEntityIds: [],
  setSelectedEntityId: () => {},
  setSelectedEntityIds: () => {},
  selectedEntity: undefined,
  isLoading: false,
  entityFilterParam: "",
});

function safeLS() {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}

function storageKeyFor(email: string) {
  return `selectedEntityIds:${email.toLowerCase()}`;
}

export function EntityProvider({ children }: { children: ReactNode }) {
  const [selectedEntityIds, setSelectedEntityIdsState] = useState<number[]>([]);
  const [initializedFor, setInitializedFor] = useState<string | null>(null);

  const { data: authUser } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    queryFn: async () => {
      const res = await fetch("/api/auth/user", { credentials: "include" });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error(`${res.status}: ${res.statusText}`);
      return res.json();
    },
    retry: false,
    staleTime: 1000 * 60 * 5,
  });
  const userEmail: string | null = authUser?.email || authUser?.claims?.email || null;

  const { data: selfEmployee } = useQuery<any>({
    queryKey: ["/api/me/employee"],
    queryFn: async () => {
      const res = await fetch("/api/me/employee", { credentials: "include" });
      if (res.status === 404 || res.status === 401) return null;
      if (!res.ok) throw new Error("Failed to fetch current employee");
      return res.json();
    },
    enabled: !!userEmail,
  });

  const { data: entities = [], isLoading } = useQuery<Entity[]>({
    queryKey: ["/api/entities"],
  });

  // Initialize the selection once per logged-in user:
  // 1. That user's own saved selection (per-user key), if any.
  // 2. Otherwise default to the user's own entity.
  // 3. Otherwise "All Entities" (empty selection).
  useEffect(() => {
    if (!userEmail || initializedFor === userEmail) return;
    if (selfEmployee === undefined) return; // wait for the self record to resolve
    const ls = safeLS();
    let ids: number[] | null = null;
    if (ls) {
      const stored = ls.getItem(storageKeyFor(userEmail));
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) ids = parsed.filter((n: any) => typeof n === "number" && !isNaN(n));
        } catch {}
      }
      // Clean up legacy shared keys so one user's choice never leaks to another
      ls.removeItem("selectedEntityIds");
      ls.removeItem("selectedEntityId");
    }
    if (ids === null) {
      ids = selfEmployee?.entityId ? [selfEmployee.entityId] : [];
    }
    setSelectedEntityIdsState(ids);
    setInitializedFor(userEmail);
  }, [userEmail, selfEmployee, initializedFor]);

  const setSelectedEntityIds = (ids: number[]) => {
    setSelectedEntityIdsState(ids);
    const ls = safeLS();
    if (!ls || !userEmail) return;
    if (ids.length === 0) {
      ls.setItem(storageKeyFor(userEmail), JSON.stringify([]));
    } else {
      ls.setItem(storageKeyFor(userEmail), JSON.stringify(ids));
    }
  };

  const setSelectedEntityId = (id: number | null) => {
    if (id === null) {
      setSelectedEntityIds([]);
    } else {
      setSelectedEntityIds([id]);
    }
  };

  const selectedEntityId = selectedEntityIds.length === 1 ? selectedEntityIds[0] : (selectedEntityIds.length === 0 ? null : selectedEntityIds[0]);
  const selectedEntity = entities.find(e => e.id === selectedEntityId);

  const entityFilterParam = selectedEntityIds.length > 0
    ? `entityId=${selectedEntityIds.join(',')}`
    : "";

  return (
    <EntityContext.Provider value={{
      entities,
      selectedEntityId,
      selectedEntityIds,
      setSelectedEntityId,
      setSelectedEntityIds,
      selectedEntity,
      isLoading,
      entityFilterParam,
    }}>
      {children}
    </EntityContext.Provider>
  );
}

export function useEntity() {
  return useContext(EntityContext);
}
