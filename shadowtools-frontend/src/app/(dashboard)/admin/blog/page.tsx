"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionButton } from "@/components/button/action-button";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination, TableColumn } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { usePagination } from "@/redux/store/use-pagination";
import { useAppDispatch } from "@/redux/store";
import { useAdminBlogState } from "@/redux/features/tooladmin/store/selectors/tooladmin-selectors";
import { blogActions } from "@/redux/features/tooladmin/store/slice/tooladmin-slices";
import { createAdminBlogService, deleteAdminBlogService, fetchAdminBlogPostService, fetchAdminBlogService, updateAdminBlogService } from "@/redux/features/tooladmin/store/thunks/tooladmin-thunks";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { BlogSummary } from "@/types/catalog";

const EMPTY = { title: "", summary: "", body: "", status: "DRAFT", seoTitle: "", seoDescription: "", relatedToolSlugs: "" };

export default function AdminBlogPage() {
  const dispatch = useAppDispatch();
  const { content, isLoading, filters, pagination } = useAdminBlogState();
  const { handlePageChange } = usePagination({ baseRoute: ROUTES.DASHBOARD.BLOG, defaultPageSize: 15 });
  const [editor, setEditor] = useState<{ open: boolean; id: string | null }>({ open: false, id: null });
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<BlogSummary | null>(null);

  const load = () => dispatch(fetchAdminBlogService({ pageNo: filters.pageNo, pageSize: 15 }));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [dispatch, filters.pageNo]);

  const openEditor = async (id: string | null) => {
    setForm(EMPTY);
    setEditor({ open: true, id });
    if (id) {
      try {
        const p = await dispatch(fetchAdminBlogPostService(id)).unwrap();
        setForm({ title: p.title, summary: p.summary ?? "", body: p.body, status: p.status, seoTitle: p.seoTitle ?? "", seoDescription: p.seoDescription ?? "", relatedToolSlugs: p.relatedToolSlugs ?? "" });
      } catch (e) { showToast.error((e as string) || "Could not load the post"); setEditor({ open: false, id: null }); }
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      if (editor.id) await dispatch(updateAdminBlogService({ id: editor.id, body: form })).unwrap();
      else await dispatch(createAdminBlogService(form)).unwrap();
      showToast.success("Post saved");
      setEditor({ open: false, id: null });
      load();
    } catch (e) { showToast.error((e as string) || "Could not save the post"); } finally { setSaving(false); }
  };

  const columns = useMemo<TableColumn<BlogSummary>[]>(() => [
    { key: "title", label: "Title", render: (p) => <div><div className="text-sm font-medium">{p.title}</div><div className="text-xs text-muted-foreground">/blog/{p.slug}</div></div> },
    { key: "status", label: "Status", render: (p) => <Badge variant={p.status === "PUBLISHED" ? "default" : "secondary"}>{p.status}</Badge> },
    { key: "published", label: "Published", render: (p) => <span className="text-xs">{p.publishedAt ? dateTimeFormat(p.publishedAt) : "—"}</span> },
    { key: "actions", label: "Actions", render: (p) => (<div className="flex gap-2"><ActionButton icon={<Pencil className="h-4 w-4" />} tooltip="Edit" onClick={() => openEditor(p.id)} /><ActionButton icon={<Trash className="h-4 w-4" />} tooltip="Delete" variant="destructive" onClick={() => setDel(p)} /></div>) },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], []);

  const field = (k: keyof typeof EMPTY, label: string, multi = false, rows = 3) => (
    <div className="space-y-1">
      <Label htmlFor={`b-${k}`} className="text-sm">{label}</Label>
      {multi ? <Textarea id={`b-${k}`} rows={rows} placeholder={`Enter ${label.toLowerCase()}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /> : <Input id={`b-${k}`} placeholder={`Enter ${label.toLowerCase()}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />}
    </div>
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Blog & SEO", href: "" }]} title="Blog & SEO content" buttonText="New post" buttonIcon={<Plus className="h-3 w-3" />} openModal={() => openEditor(null)} />
      <DataTableWithPagination data={content} columns={columns} loading={isLoading} emptyMessage="No posts yet" getRowKey={(p) => p.id}
        currentPage={filters.pageNo} totalPages={pagination.totalPages} onPageChange={(p) => { dispatch(blogActions.setPageNo(p)); handlePageChange(p); }} />

      <Dialog open={editor.open} onOpenChange={(o) => !o && setEditor({ open: false, id: null })}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editor.id ? "Edit post" : "New post"}</DialogTitle><DialogDescription>Write original, useful content. Plain text; separate paragraphs with a blank line.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            {field("title", "Title")}{field("summary", "Summary (shown in lists)", true, 2)}{field("body", "Body", true, 12)}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1"><Label htmlFor="b-status" className="text-sm">Status</Label>
                <select id="b-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-9 w-full rounded-md border bg-background px-2 text-sm"><option>DRAFT</option><option>PUBLISHED</option></select></div>
              {field("relatedToolSlugs", "Related tool slugs (comma separated)")}
            </div>
            {field("seoTitle", "SEO title")}{field("seoDescription", "SEO description (max ~155 chars)", true, 2)}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setEditor({ open: false, id: null })}>Cancel</Button><Button onClick={save} disabled={saving || !form.title || !form.body}>{saving ? "Saving…" : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmationModal isOpen={!!del} onClose={() => setDel(null)} title="Delete post" description="The post is removed from the site." itemName={del?.title}
        onDelete={async () => { if (!del) return; try { await dispatch(deleteAdminBlogService(del.id)).unwrap(); showToast.success("Post deleted"); setDel(null); load(); } catch (e) { showToast.error((e as string) || "Could not delete"); } }} />
    </div>
  );
}
