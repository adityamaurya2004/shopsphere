"use client";

import React, { useEffect, useState } from "react";
import { ImagePlus, RefreshCw, X } from "lucide-react";
import { ApiError, apiFetch, formatCurrency } from "@/lib/api";
import type { Category, Product, TargetGender } from "@/lib/types";

interface ProductFormModalProps {
  editingProduct: Product | null;
  categories: Category[];
  categoriesLoading: boolean;
  onReloadCategories: () => Promise<Category[]>;
  onCategoriesUpdated: (updater: (prev: Category[]) => Category[]) => void;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
  onErrorBanner: (message: string) => void;
}

export function ProductFormModal({
  editingProduct,
  categories,
  categoriesLoading,
  onReloadCategories,
  onCategoriesUpdated,
  onClose,
  onSaved,
  onErrorBanner,
}: ProductFormModalProps) {
  const [title, setTitle] = useState(editingProduct?.title ?? "");
  const [categoryId, setCategoryId] = useState(
    editingProduct ? String(editingProduct.category) : ""
  );
  const [price, setPrice] = useState(editingProduct?.price ?? "");
  const [discountPercent, setDiscountPercent] = useState(
    editingProduct ? String(editingProduct.discount_percent ?? 0) : "0"
  );
  const [targetGender, setTargetGender] = useState<TargetGender>(
    editingProduct?.target_gender ?? "unisex"
  );
  const [stock, setStock] = useState(
    editingProduct ? String(editingProduct.stock) : "10"
  );
  const [description, setDescription] = useState(
    editingProduct?.description ?? ""
  );
  const [imageUrl, setImageUrl] = useState(editingProduct?.image_url ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isActive, setIsActive] = useState(editingProduct?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);

  const selectedCategoryId =
    categoryId || (categories[0] ? String(categories[0].id) : "");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleCreateCategory() {
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setModalError("Category name must be at least 2 characters.");
      return;
    }
    setModalError(null);
    setCreatingCategory(true);
    try {
      const { category } = await apiFetch<{ category: Category }>(
        "/api/seller/categories/",
        {
          method: "POST",
          body: JSON.stringify({ name: trimmed }),
        }
      );
      const updated = await onReloadCategories();
      if (!updated.some((c) => c.id === category.id)) {
        onCategoriesUpdated((prev) => [...prev, category]);
      }
      setCategoryId(String(category.id));
      setNewCategoryName("");
      setShowNewCategoryInput(false);
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Could not add category."
      );
    } finally {
      setCreatingCategory(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);

    if (!selectedCategoryId) {
      setModalError("Please select a category for your product.");
      return;
    }
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("category", selectedCategoryId);
      formData.append("price", price.trim());
      formData.append("discount_percent", discountPercent.trim() || "0");
      formData.append("target_gender", targetGender);
      formData.append("stock", stock.trim());
      formData.append("description", description.trim());
      formData.append("is_active", isActive ? "true" : "false");
      if (imageUrl.trim()) {
        formData.append("image_url", imageUrl.trim());
      } else if (!editingProduct) {
        formData.append("image_url", "");
      }
      if (imageFile) {
        formData.append("image", imageFile);
      }

      if (editingProduct) {
        await apiFetch(`/api/seller/products/${editingProduct.id}/`, {
          method: "PATCH",
          body: formData,
        });
        await onSaved("Product updated successfully.");
      } else {
        await apiFetch("/api/seller/products/", {
          method: "POST",
          body: formData,
        });
        await onSaved("New product listed on ShopSphere!");
      }
      onClose();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to save product.";
      setModalError(msg);
      onErrorBanner(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="animate-scale-in glass-modal max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200/70 pb-4 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {editingProduct ? "Edit Product Listing" : "List a New Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="interactive-btn rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {modalError && (
            <div
              role="alert"
              className="animate-slide-down rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {modalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Product Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Leather Laptop Sleeve"
              className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>

          <div className="ss-subtle rounded-2xl p-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="seller-product-category"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Product Category <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-3">
                {categories.length === 0 && (
                  <button
                    type="button"
                    onClick={() => void onReloadCategories()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reload
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNewCategoryInput((prev) => !prev)}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                >
                  {showNewCategoryInput ? "Close" : "+ New Category"}
                </button>
              </div>
            </div>

            <select
              id="seller-product-category"
              required
              value={selectedCategoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="ss-input mt-2 w-full rounded-xl px-3 py-2.5 text-sm font-medium outline-none focus:border-emerald-600"
            >
              <option value="" disabled className="dark:bg-slate-900">
                {categoriesLoading
                  ? "Fetching categories..."
                  : categories.length === 0
                    ? "No categories loaded — click Reload or + New Category"
                    : "Choose a category"}
              </option>
              {categories.map((cat) => (
                <option
                  key={cat.id}
                  value={String(cat.id)}
                  className="dark:bg-slate-900"
                >
                  {cat.name}
                </option>
              ))}
            </select>

            {categories.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={`pill-${cat.id}`}
                    type="button"
                    onClick={() => setCategoryId(String(cat.id))}
                    className={`interactive-btn rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      selectedCategoryId === String(cat.id)
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "ss-card text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}

            {showNewCategoryInput && (
              <div className="animate-slide-down ss-card mt-2.5 flex items-center gap-2 rounded-xl border-emerald-200 p-2 dark:border-emerald-500/30">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="New category name (e.g. Beauty)"
                  className="ss-input flex-1 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  disabled={creatingCategory}
                  onClick={handleCreateCategory}
                  className="interactive-btn glow-btn-emerald rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {creatingCategory ? "Adding..." : "Add"}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Price (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                step="0.01"
                min="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="999.00"
                className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Stock Qty <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Discount (%) &middot; Deals appear at top
              </label>
              <input
                type="number"
                min="0"
                max="90"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                placeholder="0"
                className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
              />
              {Number(price) > 0 && Number(discountPercent) > 0 && (
                <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Sale price:{" "}
                  {formatCurrency(
                    Number(price) *
                      (1 - Math.min(90, Number(discountPercent)) / 100)
                  )}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Target Audience
              </label>
              <select
                value={targetGender}
                onChange={(e) =>
                  setTargetGender(e.target.value as TargetGender)
                }
                className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
              >
                <option value="unisex" className="dark:bg-slate-900">
                  All / Unisex
                </option>
                <option value="male" className="dark:bg-slate-900">
                  Men / Male
                </option>
                <option value="female" className="dark:bg-slate-900">
                  Women / Female
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe specs, materials, dimensions, and warranty..."
              className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Upload Product Photo (JPG, PNG, WEBP &le; 5MB)
            </label>
            <label className="ss-subtle mt-1 flex cursor-pointer items-center gap-2 rounded-xl border-dashed px-3.5 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <ImagePlus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {imageFile ? imageFile.name : "Choose an image file from device"}
              </span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Or External HTTPS Image URL (Optional)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://images.unsplash.com/..."
              className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-stone-300 text-emerald-600 focus:ring-emerald-500"
            />
            Visible on public marketplace
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="interactive-btn ss-subtle rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="interactive-btn glow-btn-emerald rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving
                ? "Publishing..."
                : editingProduct
                  ? "Save Changes"
                  : "Publish Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
