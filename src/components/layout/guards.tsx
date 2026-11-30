import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/stores/auth.store";
import { EmptyState } from "@/components/ui/misc";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((state) => state.accessToken);
  const location = useLocation();
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const can = useAuthStore((state) => state.can);
  if (!can(permission)) {
    return (
      <EmptyState
        title="You do not have access to this area"
        description="Ask a Super Admin to grant the required permission to your role."
      />
    );
  }
  return <>{children}</>;
}
