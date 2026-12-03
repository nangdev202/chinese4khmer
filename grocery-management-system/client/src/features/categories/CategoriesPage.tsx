import { Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Category, PaginationMeta } from "@grocery/shared";
import { ApiRequestError } from "../../lib/api-client";
import { categoriesApi, type CategoryFilters } from "./categories.api";

const PAGE_SIZE = 20;

function errorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "Something went wrong. Please try again.";
}

function CategoryForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await categoriesApi.create({ name, description });
      setName("");
      setDescription("");
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel inline-form" onSubmit={handleSubmit}>
      <div className="panel-header"><div><h2>New category</h2><p>Categories group products on shelves, reports, and receipts.</p></div></div>
      <div className="form-row">
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Frozen" maxLength={80} required />
        </label>
        <label className="field field-grow">
          <span>Description <small>(optional)</small></span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What belongs here" maxLength={500} />
        </label>
        <button type="submit" className="button button-primary" disabled={saving || !name.trim()}>
          <Plus size={16} /> {saving ? "Saving…" : "Add category"}
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}

export function CategoriesPage() {
  const [filters, setFilters] = useState<CategoryFilters>({ search: "", status: "all", page: 1, pageSize: PAGE_SIZE });
  const [searchInput, setSearchInput] = useState("");
  const [rows, setRows] = useState<Category[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  // Debounce the search box so we don't hit the API on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    categoriesApi
      .list(filters, controller.signal)
      .then((result) => {
        setRows(result.data);
        setMeta(result.meta);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, reloadKey]);

  async function toggleActive(category: Category) {
    try {
      const updated = await categoriesApi.update(category.id, { isActive: !category.isActive });
      setRows((current) => current.map((row) => (row.id === updated.id ? updated : row)));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove(category: Category) {
    if (!window.confirm(`Delete the "${category.name}" category? This cannot be undone.`)) return;
    try {
      await categoriesApi.remove(category.id);
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const page = meta?.page ?? 1;
  const totalPages = meta?.totalPages ?? 1;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MANAGE</div>
          <h1>Categories</h1>
          <p>{meta ? `${meta.total} categor${meta.total === 1 ? "y" : "ies"}` : "Group your products"}</p>
        </div>
        <button type="button" className="button button-secondary" onClick={reload} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <CategoryForm onCreated={reload} />

      <section className="panel list-panel">
        <div className="toolbar">
          <label className="search-field">
            <Search size={15} />
            <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search categories" aria-label="Search categories" />
          </label>
          <select
            className="select-input"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as CategoryFilters["status"], page: 1 }))}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={reload}>Try again</button>
          </div>
        )}

        <div className="table-scroll">
          <table>
            <thead><tr><th>NAME</th><th>DESCRIPTION</th><th>PRODUCTS</th><th>STATUS</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {loading && rows.length === 0 && <tr><td colSpan={5} className="empty-cell">Loading categories…</td></tr>}
              {!loading && !error && rows.length === 0 && (
                <tr><td colSpan={5} className="empty-cell">{filters.search ? `No categories match "${filters.search}".` : "No categories yet. Add your first one above."}</td></tr>
              )}
              {rows.map((category) => (
                <tr key={category.id} className={loading ? "row-loading" : undefined}>
                  <td className="amount-cell">{category.name}</td>
                  <td className="items-cell">{category.description ?? "—"}</td>
                  <td>{category.productCount}</td>
                  <td>
                    <button
                      type="button"
                      className={`status-pill status-toggle ${category.isActive ? "status-completed" : "status-pending"}`}
                      onClick={() => toggleActive(category)}
                      title={category.isActive ? "Click to deactivate" : "Click to activate"}
                    >
                      <i />{category.isActive ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="actions-cell">
                    <button
                      type="button"
                      className="icon-button danger"
                      onClick={() => remove(category)}
                      disabled={category.productCount > 0}
                      title={category.productCount > 0 ? "Move or remove its products first" : "Delete category"}
                      aria-label={`Delete ${category.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="pagination">
            <button type="button" className="button button-secondary" disabled={page <= 1 || loading} onClick={() => setFilters((f) => ({ ...f, page: page - 1 }))}>Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button type="button" className="button button-secondary" disabled={page >= totalPages || loading} onClick={() => setFilters((f) => ({ ...f, page: page + 1 }))}>Next</button>
          </div>
        )}
      </section>
    </>
  );
}
