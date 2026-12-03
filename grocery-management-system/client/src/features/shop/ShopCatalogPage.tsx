import type { ShopProduct } from "@grocery/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Info, PackageSearch, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, SearchInput, Spinner } from "../../components/ui/Common";
import { Pagination } from "../../components/ui/DataTable";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { errorMessage } from "../../lib/api-client";
import { formatKhr, formatNumber, formatUsd } from "../../lib/format";
import { shopApi } from "./shopApi";
import { useCart, useShopAuth } from "./ShopProviders";
import { QuantityStepper } from "./shopUi";

function ProductCard({ product, usdRate, showQuantity }: { product: ShopProduct; usdRate: number; showQuantity: boolean }) {
  const cart = useCart();
  const [unitId, setUnitId] = useState(product.units[0]?.productUnitId ?? "");
  const unit = product.units.find((u) => u.productUnitId === unitId) ?? product.units[0];
  if (!unit) return null;
  const inCart = cart.quantityOf(unit.productUnitId);
  const soldOut = product.stockStatus === "out_of_stock";
  return (
    <article className={`shop-card${soldOut ? " sold-out" : ""}`}>
      <div className="shop-card-art" aria-hidden="true">{product.name.slice(0, 1).toUpperCase()}</div>
      <div className="shop-card-body">
        <div className="shop-card-meta">
          {product.category && <span>{product.category.name}</span>}
          {product.brand && <span>{product.brand}</span>}
        </div>
        <h3>{product.name}</h3>
        {product.description && <p className="shop-card-desc">{product.description}</p>}
        {product.units.length > 1 ? (
          <div className="unit-pills" role="radiogroup" aria-label="Unit">
            {product.units.map((u) => (
              <button key={u.productUnitId} type="button" role="radio" aria-checked={u.productUnitId === unit.productUnitId} className={u.productUnitId === unit.productUnitId ? "active" : ""} onClick={() => setUnitId(u.productUnitId)}>
                {u.unitName}
                {u.conversionToBase !== 1 && <small> ×{formatNumber(u.conversionToBase)}</small>}
              </button>
            ))}
          </div>
        ) : (
          <div className="shop-card-unit">per {unit.unitName}</div>
        )}
        <div className="shop-card-price">
          <strong>{formatKhr(unit.priceKhr)}</strong>
          {usdRate > 0 && <small>≈ {formatUsd(unit.priceKhr / usdRate)}</small>}
        </div>
        <div className="shop-card-stock">
          {soldOut ? (
            <span className="text-negative">Sold out</span>
          ) : product.stockStatus === "low_stock" ? (
            <span className="stock-low">{showQuantity && product.available !== null ? `Only ${formatNumber(product.available)} ${product.baseUnitSymbol} left` : "Few left"}</span>
          ) : (
            <span className="text-positive">In stock{showQuantity && product.available !== null ? ` · ${formatNumber(product.available)} ${product.baseUnitSymbol}` : ""}</span>
          )}
        </div>
        <div className="shop-card-actions">
          {inCart > 0 ? (
            <QuantityStepper label={`${product.name} quantity`} value={inCart} onChange={(q) => cart.setQuantity(unit.productUnitId, q)} />
          ) : (
            <button type="button" className="button button-primary button-block" disabled={soldOut} onClick={() => cart.add(product, unit)}>
              <ShoppingBag size={15} /> Add to cart
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ShopCatalogPage() {
  const { info, customer } = useShopAuth();
  const cart = useCart();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sort, setSort] = useState<"name" | "newest">("name");
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search.trim(), 300);

  const categories = useQuery({ queryKey: ["shop", "categories"], queryFn: shopApi.categories, staleTime: 5 * 60_000 });
  const products = useQuery({
    queryKey: ["shop", "products", { debounced, categoryId, sort, page }],
    queryFn: () => shopApi.products({ search: debounced, categoryId, sort, page, pageSize: 24 }),
    placeholderData: keepPreviousData,
  });

  const choose = (id: string) => {
    setCategoryId(id);
    setPage(1);
  };

  return (
    <div className="shop-page">
      <section className="shop-hero">
        <div>
          <h1>Fresh groceries, ready when you are</h1>
          <p>
            Order online and {info?.pickup && info?.delivery ? "pick up at the store or get it delivered" : info?.delivery ? "get it delivered" : "pick up at the store"}.
            {customer?.priceType === "WHOLESALE" && " You're seeing wholesale prices."}
          </p>
        </div>
        {cart.count > 0 && (
          <Link to="/shop/cart" className="button button-primary button-lg">
            <ShoppingBag size={17} /> View cart · {formatKhr(cart.estimateKhr)}
          </Link>
        )}
      </section>
      {info?.notice && (
        <div className="alert alert-info shop-notice"><Info size={16} /> {info.notice}</div>
      )}

      <div className="shop-filters">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search products, brands or barcodes" />
        <select className="select-input" value={sort} onChange={(e) => { setSort(e.target.value as "name" | "newest"); setPage(1); }} aria-label="Sort">
          <option value="name">A–Z</option>
          <option value="newest">Newest</option>
        </select>
      </div>
      {(categories.data?.length ?? 0) > 0 && (
        <div className="category-pills" role="tablist" aria-label="Categories">
          <button type="button" className={!categoryId ? "active" : ""} onClick={() => choose("")}>All</button>
          {categories.data!.filter((c) => !c.parentId).map((c) => (
            <button key={c.id} type="button" className={categoryId === c.id ? "active" : ""} onClick={() => choose(c.id)}>
              {c.name} <small>{c.productCount}</small>
            </button>
          ))}
        </div>
      )}

      {products.isPending ? (
        <Spinner />
      ) : products.error ? (
        <div className="alert alert-error">{errorMessage(products.error)}</div>
      ) : products.data.data.length === 0 ? (
        <EmptyState icon={PackageSearch} title="Nothing found" description={debounced ? `No products match “${debounced}”.` : "No products are available online yet."} />
      ) : (
        <>
          <div className={`shop-grid${products.isPlaceholderData ? " is-loading" : ""}`}>
            {products.data.data.map((p) => (
              <ProductCard key={p.id} product={p} usdRate={info?.usdRate ?? 0} showQuantity={info?.showStockQuantity ?? false} />
            ))}
          </div>
          <Pagination meta={products.data.meta} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
        </>
      )}
    </div>
  );
}
