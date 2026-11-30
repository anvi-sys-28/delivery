import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import type { CategoryDto } from "@flp/shared-types";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, LoadingBlock } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Draft {
  name: string;
  description: string;
  parentId: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: string;
}

const empty: Draft = { name: "", description: "", parentId: "", imageUrl: "", isActive: true, sortOrder: "0" };

export function CategoriesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["categories", "admin"], queryFn: () => api.categories({ includeInactive: true }) });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDraft(
      editing
        ? {
            name: editing.name,
            description: editing.description ?? "",
            parentId: editing.parentId ?? "",
            imageUrl: editing.imageUrl ?? "",
            isActive: editing.isActive,
            sortOrder: String(editing.sortOrder),
          }
        : empty,
    );
  }, [open, editing]);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: draft.name,
        description: draft.description || null,
        parentId: draft.parentId || null,
        imageUrl: draft.imageUrl || null,
        isActive: draft.isActive,
        sortOrder: Number(draft.sortOrder) || 0,
      };
      return editing
        ? api.generic<CategoryDto>("PATCH", `/api/v1/categories/${editing.id}`, payload)
        : api.generic<CategoryDto>("POST", "/api/v1/categories", payload);
    },
    onSuccess: () => {
      toast({ title: editing ? "Category updated" : "Category created" });
      setOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to save category"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.generic("DELETE", `/api/v1/categories/${id}`),
    onSuccess: () => {
      toast({ title: "Category deleted" });
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (err) => toast({ title: "Delete failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Taxonomy used by the catalogue, pricing rules and mobile filters."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> New category
          </Button>
        }
      />

      <Card>
        {isLoading ? <LoadingBlock /> : null}
        {!isLoading && (data ?? []).length === 0 ? <EmptyState title="No categories yet" /> : null}
        {!isLoading && (data ?? []).length > 0 ? (
          <div className="divide-y">
            {data!.map((category) => (
              <div key={category.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-900">{category.name}</p>
                    {!category.isActive ? <StatusBadge status="INACTIVE" /> : null}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    /{category.slug} · {category.productCount ?? 0} products · order {category.sortOrder}
                  </p>
                  {category.description ? <p className="mt-0.5 line-clamp-1 text-xs text-slate-600">{category.description}</p> : null}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setEditing(category);
                      setOpen(true);
                    }}
                    aria-label="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (window.confirm(`Delete ${category.name}?`)) remove.mutate(category.id);
                    }}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New category"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Name</Label>
            <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </div>
          <div>
            <Label>Parent category</Label>
            <Select value={draft.parentId} onChange={(event) => setDraft({ ...draft, parentId: event.target.value })}>
              <option value="">None (top level)</option>
              {(data ?? [])
                .filter((category) => category.id !== editing?.id)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </Select>
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </div>
          <div>
            <Label>Image URL</Label>
            <Input value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} />
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
              Active
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600">Sort order</span>
              <Input type="number" className="w-20" value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })} />
            </div>
          </div>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
