import { useState, useEffect, useMemo, useRef } from "react";
import { Search, MessageCircle, Plus, Pencil, Trash2, X, Lock, Package, Tag, Upload, ShoppingCart, Check } from "lucide-react";
import { collection, doc, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "firebase/auth";
import { db, auth } from "./firebase";
import { useCart, cartLines, CartButton, CartDrawer } from "./cart.jsx";
import VideoSlideshow from "./VideoSlideshow.jsx";

// STARTER_CATEGORIES / STARTER_PRODUCTS moved to src/seedData.js and
// dynamically imported only when needed (see useCatalog below) — keeps
// them out of the main bundle that ships to every visitor.
const STOCK_LABEL = { in: "In stock", low: "Low stock", out: "Out of stock" };
const STOCK_COLOR = { in: "#5A7D63", low: "#B8863F", out: "#A14B3F" };

const WHATSAPP_NUMBER = "256756154361"; // Luutu's WhatsApp number (0756154361 in international format)

function formatUGX(n) {
  return "UGX " + Number(n).toLocaleString("en-UG");
}

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function compressImage(file, maxSize = 600, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function useCatalog() {
  const [products, setProducts] = useState(null);
  const [categories, setCategories] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const productsRef = useRef([]);

  useEffect(() => {
    let seeded = false;

    const unsubProducts = onSnapshot(
      collection(db, "products"),
      async (snap) => {
        if (snap.empty && !seeded) {
          // First-ever load with an empty database: seed it once from the
          // built-in starter catalog so nobody has to re-enter products.
          // Loaded on demand so this data never ships to every visitor.
          seeded = true;
          try {
            const { STARTER_PRODUCTS } = await import("./seedData.js");
            const batch = writeBatch(db);
            STARTER_PRODUCTS.forEach((p) => batch.set(doc(db, "products", p.id), p));
            await batch.commit();
          } catch (e) {
            console.error("Failed to seed products", e);
          }
          return; // the batch write will trigger this listener again with real data
        }
        const list = snap.docs.map((d) => d.data());
        productsRef.current = list;
        setProducts(list);
        setLoaded(true);
      },
      async (e) => {
        console.error("Failed to load products", e);
        const { STARTER_PRODUCTS } = await import("./seedData.js");
        setProducts(STARTER_PRODUCTS);
        setLoaded(true);
      }
    );

    const unsubCategories = onSnapshot(
      doc(db, "meta", "categories"),
      async (snap) => {
        if (snap.exists()) {
          setCategories(snap.data().list || []);
        } else {
          const { STARTER_CATEGORIES } = await import("./seedData.js");
          try {
            await setDoc(doc(db, "meta", "categories"), { list: STARTER_CATEGORIES });
          } catch (e) {
            console.error("Failed to seed categories", e);
          }
          setCategories(STARTER_CATEGORIES);
        }
      },
      async (e) => {
        console.error("Failed to load categories", e);
        const { STARTER_CATEGORIES } = await import("./seedData.js");
        setCategories(STARTER_CATEGORIES);
      }
    );

    return () => {
      unsubProducts();
      unsubCategories();
    };
  }, []);

  const saveProducts = async (next) => {
    setProducts(next);
    try {
      const prevIds = new Set(productsRef.current.map((p) => p.id));
      const nextIds = new Set(next.map((p) => p.id));
      const batch = writeBatch(db);
      next.forEach((p) => batch.set(doc(db, "products", p.id), p));
      prevIds.forEach((id) => {
        if (!nextIds.has(id)) batch.delete(doc(db, "products", id));
      });
      await batch.commit();
      productsRef.current = next;
    } catch (e) {
      console.error("Failed to save products", e);
    }
  };

  const saveCategories = async (next) => {
    setCategories(next);
    try {
      await setDoc(doc(db, "meta", "categories"), { list: next });
    } catch (e) {
      console.error("Failed to save categories", e);
    }
  };

  return { products, categories, loaded, saveProducts, saveCategories };
}

function FabricTexture({ color }) {
  const size = 64;
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} preserveAspectRatio="none">
      <rect width={size} height={size} fill={color} />
      <g opacity="0.18">
        {Array.from({ length: 8 }).map((_, i) => (
          <line key={"h" + i} x1="0" y1={i * (size / 8)} x2={size} y2={i * (size / 8)} stroke="#2B2826" strokeWidth="0.5" />
        ))}
        {Array.from({ length: 8 }).map((_, i) => (
          <line key={"v" + i} x1={i * (size / 8)} y1="0" x2={i * (size / 8)} y2={size} stroke="#2B2826" strokeWidth="0.5" />
        ))}
      </g>
    </svg>
  );
}

function variantSummary(variants) {
  const inStock = variants.filter((v) => v.stock !== "out");
  if (inStock.length === 0) return { status: "out", price: null };
  const prices = inStock.map((v) => v.price);
  const anyLow = inStock.some((v) => v.stock === "low");
  return {
    status: anyLow ? "low" : "in",
    min: Math.min(...prices),
    max: Math.max(...prices),
  };
}

function ProductCard({ product, onOrder, onAddToCart }) {
  const [added, setAdded] = useState(false);
  const [selected, setSelected] = useState(product.variants[0]?.id || null);
  const variant = product.variants.find((v) => v.id === selected) || product.variants[0];
  const hasMultiple = product.variants.length > 1;

  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1px solid #E4DCCB",
        borderRadius: "14px",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        transition: "transform 0.18s ease, box-shadow 0.18s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-3px)";
        e.currentTarget.style.boxShadow = "0 10px 24px rgba(43,40,38,0.10)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "none";
      }}
    >
      <div style={{ height: "140px", position: "relative", background: "#EDE6D8" }}>
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : (
          <FabricTexture color={product.swatch} />
        )}
        <div
          style={{
            position: "absolute",
            bottom: "10px",
            left: "10px",
            background: "rgba(43,40,38,0.78)",
            color: "#F7F2EA",
            fontSize: "10px",
            fontWeight: 600,
            padding: "3px 9px",
            borderRadius: "20px",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          {product.category}
        </div>
      </div>

      <div style={{ padding: "16px 16px 18px", display: "flex", flexDirection: "column", gap: "8px", flex: 1 }}>
        <h3 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontSize: "17px", fontWeight: 600, color: "#2B2826", lineHeight: 1.3 }}>
          {product.name}
        </h3>
        <p style={{ margin: 0, fontSize: "13px", color: "#6B6459", lineHeight: 1.5, whiteSpace: "pre-line" }}>
          {typeof product.desc === "string" ? product.desc.replace(/\\n/g, "\n") : product.desc}
        </p>

        {hasMultiple && (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "2px" }}>
            {product.variants.map((v) => {
              const isOut = v.stock === "out";
              const isActive = v.id === selected;
              return (
                <button
                  key={v.id}
                  onClick={() => !isOut && setSelected(v.id)}
                  disabled={isOut}
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 600,
                    padding: "5px 10px",
                    borderRadius: "16px",
                    border: "1px solid " + (isActive ? "#3D5A6C" : "#E4DCCB"),
                    background: isActive ? "#3D5A6C" : "#FFFFFF",
                    color: isOut ? "#C2BBAC" : isActive ? "#F7F2EA" : "#2B2826",
                    cursor: isOut ? "not-allowed" : "pointer",
                    textDecoration: isOut ? "line-through" : "none",
                  }}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "4px" }}>
          <span style={{ fontFamily: "'Fraunces', serif", fontSize: "18px", fontWeight: 600, color: "#3D5A6C" }}>
            {variant && variant.stock !== "out" ? formatUGX(variant.price) : "Unavailable"}
          </span>
          {variant && (
            <span style={{ fontSize: "11px", fontWeight: 600, color: STOCK_COLOR[variant.stock] }}>
              {STOCK_LABEL[variant.stock]}
            </span>
          )}
        </div>

        {(() => {
          const unavailable = !variant || variant.stock === "out";
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
              <button
                onClick={() => {
                  if (unavailable) return;
                  onAddToCart(product, variant);
                  setAdded(true);
                  setTimeout(() => setAdded(false), 1200);
                }}
                disabled={unavailable}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: unavailable ? "#E4DCCB" : added ? "#5A7D63" : "#3D5A6C",
                  color: unavailable ? "#9C9385" : "#F7F2EA",
                  border: "none",
                  borderRadius: "10px",
                  padding: "10px 14px",
                  fontSize: "13.5px",
                  fontWeight: 600,
                  cursor: unavailable ? "not-allowed" : "pointer",
                  transition: "background 0.15s ease",
                }}
              >
                {added ? <Check size={15} /> : <ShoppingCart size={15} />}
                {unavailable ? "Out of stock" : added ? "Added to cart" : "Add to cart"}
              </button>
              {!unavailable && (
                <button
                  onClick={() => onOrder(product, variant)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "7px",
                    background: "transparent",
                    color: "#3D5A6C",
                    border: "1px solid #3D5A6C",
                    borderRadius: "10px",
                    padding: "8px 14px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <MessageCircle size={14} /> Order this on WhatsApp
                </button>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

const inputStyle = {
  display: "block",
  width: "100%",
  marginTop: "6px",
  padding: "10px 12px",
  borderRadius: "8px",
  border: "1px solid #E4DCCB",
  fontSize: "14px",
  fontFamily: "'Inter', sans-serif",
  color: "#2B2826",
  background: "#FFFFFF",
  boxSizing: "border-box",
};

function ImageUpload({ image, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputId = "img-upload-" + Math.random().toString(36).slice(2, 8);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const dataUrl = await compressImage(file);
      onChange(dataUrl);
    } catch {
      setError("Couldn't process that image — try a different photo.");
    }
    setUploading(false);
  };

  return (
    <div>
      <div style={{ fontSize: "13px", fontWeight: 600, color: "#2B2826", marginBottom: "8px" }}>
        Product photo
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
        <div
          style={{
            width: "84px",
            height: "84px",
            borderRadius: "10px",
            overflow: "hidden",
            background: "#EDE6D8",
            border: "1px solid #E4DCCB",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {image ? (
            <img src={image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <Package size={22} color="#C2BBAC" />
          )}
        </div>
        <div style={{ flex: 1 }}>
          <label
            htmlFor={inputId}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#FFFFFF",
              border: "1px solid #E4DCCB",
              borderRadius: "8px",
              padding: "8px 14px",
              fontSize: "13px",
              fontWeight: 600,
              color: "#3D5A6C",
              cursor: "pointer",
            }}
          >
            <Upload size={14} />
            {uploading ? "Processing..." : image ? "Replace photo" : "Upload photo"}
          </label>
          <input id={inputId} type="file" accept="image/*" onChange={handleFile} style={{ display: "none" }} />
          {image && (
            <button
              onClick={() => onChange(null)}
              style={{ display: "block", marginTop: "6px", background: "none", border: "none", color: "#A14B3F", fontSize: "12.5px", fontWeight: 600, cursor: "pointer", padding: 0 }}
            >
              Remove photo
            </button>
          )}
          {error && <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#A14B3F" }}>{error}</p>}
          {!image && !error && (
            <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#9C9385" }}>
              No photo yet — the swatch color below will show instead.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function VariantEditor({ variants, onChange }) {
  const update = (id, field, value) => {
    onChange(variants.map((v) => (v.id === id ? { ...v, [field]: value } : v)));
  };
  const remove = (id) => {
    if (variants.length === 1) return;
    onChange(variants.filter((v) => v.id !== id));
  };
  const add = () => {
    onChange([...variants, { id: uid(), label: "", price: "", stock: "in" }]);
  };

  return (
    <div>
      <div style={{ fontSize: "13px", fontWeight: 600, color: "#2B2826", marginBottom: "8px" }}>
        Variants (e.g. sizes) — each has its own price and stock
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {variants.map((v) => (
          <div key={v.id} style={{ display: "flex", gap: "6px", alignItems: "center", background: "#FFFFFF", border: "1px solid #E4DCCB", borderRadius: "8px", padding: "8px" }}>
            <input
              value={v.label}
              onChange={(e) => update(v.id, "label", e.target.value)}
              placeholder="Queen, King, Medium..."
              style={{ ...inputStyle, marginTop: 0, flex: "1 1 100px" }}
            />
            <input
              type="number"
              value={v.price}
              onChange={(e) => update(v.id, "price", e.target.value)}
              placeholder="Price"
              style={{ ...inputStyle, marginTop: 0, flex: "1 1 90px" }}
            />
            <select value={v.stock} onChange={(e) => update(v.id, "stock", e.target.value)} style={{ ...inputStyle, marginTop: 0, flex: "1 1 100px" }}>
              <option value="in">In stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
            <button
              onClick={() => remove(v.id)}
              disabled={variants.length === 1}
              style={{ background: "none", border: "none", cursor: variants.length === 1 ? "not-allowed" : "pointer", color: variants.length === 1 ? "#D9D2C4" : "#A14B3F", padding: "4px" }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <button
        onClick={add}
        style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "6px", background: "none", border: "1px dashed #C2BBAC", borderRadius: "8px", padding: "8px 12px", fontSize: "13px", fontWeight: 600, color: "#3D5A6C", cursor: "pointer" }}
      >
        <Plus size={14} /> Add variant
      </button>
    </div>
  );
}

function CategoryManager({ categories, products, onSave, onClose }) {
  const [list, setList] = useState(categories);
  const [newCat, setNewCat] = useState("");
  const [error, setError] = useState("");

  const addCategory = () => {
    const name = newCat.trim();
    if (!name) return;
    if (list.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setError("That category already exists.");
      return;
    }
    setList([...list, name]);
    setNewCat("");
    setError("");
  };

  const removeCategory = (name) => {
    const inUse = products.some((p) => p.category === name);
    if (inUse) {
      setError(`"${name}" has products in it — move or delete those first.`);
      return;
    }
    setList(list.filter((c) => c !== name));
    setError("");
  };

  const save = () => {
    onSave(list);
    onClose();
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(43,40,38,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: "20px" }}>
      <div style={{ background: "#F7F2EA", borderRadius: "16px", width: "100%", maxWidth: "440px", maxHeight: "80vh", overflow: "auto", padding: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h2 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontSize: "20px", color: "#2B2826" }}>Manage categories</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#6B6459" }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "8px", marginBottom: "14px" }}>
          <input
            value={newCat}
            onChange={(e) => { setNewCat(e.target.value); setError(""); }}
            onKeyDown={(e) => e.key === "Enter" && addCategory()}
            placeholder="New category name"
            style={{ ...inputStyle, marginTop: 0 }}
          />
          <button onClick={addCategory} style={{ background: "#3D5A6C", color: "#F7F2EA", border: "none", borderRadius: "8px", padding: "0 16px", fontSize: "14px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>
            Add
          </button>
        </div>

        {error && <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "#A14B3F" }}>{error}</p>}

        <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "20px" }}>
          {list.map((c) => (
            <div key={c} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#FFFFFF", border: "1px solid #E4DCCB", borderRadius: "8px", padding: "9px 12px" }}>
              <span style={{ fontSize: "14px", color: "#2B2826", fontWeight: 500 }}>{c}</span>
              <button onClick={() => removeCategory(c)} style={{ background: "none", border: "none", cursor: "pointer", color: "#A14B3F", padding: "4px" }}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        <button onClick={save} style={{ width: "100%", background: "#3D5A6C", color: "#F7F2EA", border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}>
          Save categories
        </button>
      </div>
    </div>
  );
}

function AdminPanel({ products, categories, onSaveProducts, onSaveCategories, onClose, onSignOut }) {
  const [items, setItems] = useState(products);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);

  const blank = {
    id: "", name: "", category: categories[0] || "", swatch: "#A8C5D6", image: null, desc: "",
    variants: [{ id: uid(), label: "Standard", price: "", stock: "in" }],
  };
  const [form, setForm] = useState(blank);

  const startAdd = () => { setForm({ ...blank, id: "p" + Date.now(), variants: [{ id: uid(), label: "Standard", price: "", stock: "in" }] }); setEditing(null); setShowForm(true); };
  const startEdit = (p) => { setForm(JSON.parse(JSON.stringify(p))); setEditing(p.id); setShowForm(true); };

  const submitForm = () => {
    if (!form.name || form.variants.some((v) => !v.label || v.price === "")) return;
    const cleaned = { ...form, variants: form.variants.map((v) => ({ ...v, price: Number(v.price) })) };
    let next;
    if (editing) {
      next = items.map((i) => (i.id === editing ? cleaned : i));
    } else {
      next = [...items, cleaned];
    }
    setItems(next);
    onSaveProducts(next);
    setShowForm(false);
    setForm(blank);
    setEditing(null);
  };

  const removeItem = (id) => {
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    onSaveProducts(next);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(43,40,38,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "20px" }}>
      <div style={{ background: "#F7F2EA", borderRadius: "16px", width: "100%", maxWidth: "640px", maxHeight: "86vh", overflow: "auto", padding: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
          <h2 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontSize: "22px", color: "#2B2826" }}>Manage products</h2>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <button onClick={onSignOut} style={{ background: "none", border: "none", cursor: "pointer", color: "#6B6459", fontSize: "13px", fontWeight: 600 }}>
              Sign out
            </button>
            <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#6B6459" }}>
              <X size={22} />
            </button>
          </div>
        </div>

        {!showForm && (
          <>
            <div style={{ display: "flex", gap: "10px", marginBottom: "16px", flexWrap: "wrap" }}>
              <button
                onClick={startAdd}
                style={{ display: "flex", alignItems: "center", gap: "8px", background: "#3D5A6C", color: "#F7F2EA", border: "none", borderRadius: "10px", padding: "10px 16px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}
              >
                <Plus size={16} /> Add product
              </button>
              <button
                onClick={() => setShowCategoryManager(true)}
                style={{ display: "flex", alignItems: "center", gap: "8px", background: "#FFFFFF", border: "1px solid #E4DCCB", color: "#2B2826", borderRadius: "10px", padding: "10px 16px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}
              >
                <Tag size={16} /> Manage categories
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {items.map((p) => (
                <div key={p.id} style={{ display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", border: "1px solid #E4DCCB", borderRadius: "10px", padding: "10px 12px" }}>
                  <div style={{ width: "36px", height: "36px", borderRadius: "8px", background: p.image ? "none" : p.swatch, overflow: "hidden", flexShrink: 0 }}>
                    {p.image && <img src={p.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "14px", fontWeight: 600, color: "#2B2826", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</div>
                    <div style={{ fontSize: "12px", color: "#6B6459" }}>
                      {p.category} · {p.variants.length} variant{p.variants.length !== 1 ? "s" : ""} ({p.variants.map((v) => v.label).join(", ")})
                    </div>
                  </div>
                  <button onClick={() => startEdit(p)} style={{ background: "none", border: "none", cursor: "pointer", color: "#3D5A6C", padding: "6px" }}>
                    <Pencil size={16} />
                  </button>
                  <button onClick={() => removeItem(p.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#A14B3F", padding: "6px" }}>
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {showForm && (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <label style={{ fontSize: "13px", fontWeight: 600, color: "#2B2826" }}>
              Product name
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={inputStyle} placeholder="e.g. Cotton Blend Bedsheet Set" />
            </label>

            <label style={{ fontSize: "13px", fontWeight: 600, color: "#2B2826" }}>
              Category
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={inputStyle}>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {categories.length === 0 && (
                <span style={{ display: "block", fontSize: "12px", color: "#A14B3F", marginTop: "4px" }}>
                  No categories yet — add one in "Manage categories" first.
                </span>
              )}
            </label>

            <ImageUpload image={form.image} onChange={(img) => setForm({ ...form, image: img })} />

            <label style={{ fontSize: "13px", fontWeight: 600, color: "#2B2826" }}>
              Swatch color (used as a fallback if no photo is uploaded)
              <input type="color" value={form.swatch} onChange={(e) => setForm({ ...form, swatch: e.target.value })} style={{ ...inputStyle, height: "40px", padding: "4px", cursor: "pointer" }} />
            </label>

            <label style={{ fontSize: "13px", fontWeight: 600, color: "#2B2826" }}>
              Short description
              <textarea value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} style={{ ...inputStyle, minHeight: "60px", resize: "vertical" }} placeholder="Queen size, fitted sheet + 2 pillowcases..." />
            </label>

            <VariantEditor variants={form.variants} onChange={(v) => setForm({ ...form, variants: v })} />

            <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
              <button
                onClick={submitForm}
                disabled={categories.length === 0}
                style={{ flex: 1, background: categories.length === 0 ? "#E4DCCB" : "#3D5A6C", color: categories.length === 0 ? "#9C9385" : "#F7F2EA", border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 600, cursor: categories.length === 0 ? "not-allowed" : "pointer" }}
              >
                {editing ? "Save changes" : "Add product"}
              </button>
              <button
                onClick={() => { setShowForm(false); setForm(blank); setEditing(null); }}
                style={{ flex: 1, background: "#E4DCCB", color: "#2B2826", border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {showCategoryManager && (
        <CategoryManager
          categories={categories}
          products={items}
          onSave={onSaveCategories}
          onClose={() => setShowCategoryManager(false)}
        />
      )}
    </div>
  );
}

function AdminGate({ onSuccess, onClose }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pw);
      onSuccess();
    } catch (e) {
      setError("Incorrect email or password — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(43,40,38,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "20px" }}>
      <div style={{ background: "#F7F2EA", borderRadius: "16px", width: "100%", maxWidth: "360px", padding: "28px", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: "12px" }}>
          <div style={{ background: "#3D5A6C", borderRadius: "50%", width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Lock size={20} color="#F7F2EA" />
          </div>
        </div>
        <h3 style={{ margin: "0 0 4px", fontFamily: "'Fraunces', serif", fontSize: "19px", color: "#2B2826" }}>Admin access</h3>
        <p style={{ margin: "0 0 16px", fontSize: "13px", color: "#6B6459" }}>Sign in to manage products.</p>
        <input
          type="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setError(""); }}
          style={{ ...inputStyle, marginTop: 0, marginBottom: "10px", textAlign: "center" }}
          placeholder="Email"
          autoFocus
        />
        <input
          type="password"
          value={pw}
          onChange={(e) => { setPw(e.target.value); setError(""); }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          style={{ ...inputStyle, marginTop: 0, marginBottom: error ? "6px" : "16px", textAlign: "center" }}
          placeholder="Password"
        />
        {error && <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "#A14B3F" }}>{error}</p>}
        <div style={{ display: "flex", gap: "10px" }}>
          <button onClick={submit} disabled={busy} style={{ flex: 1, background: "#3D5A6C", color: "#F7F2EA", border: "none", borderRadius: "10px", padding: "11px", fontSize: "14px", fontWeight: 600, cursor: busy ? "default" : "pointer", opacity: busy ? 0.7 : 1 }}>
            {busy ? "Signing in..." : "Enter"}
          </button>
          <button onClick={onClose} style={{ flex: 1, background: "#E4DCCB", color: "#2B2826", border: "none", borderRadius: "10px", padding: "11px", fontSize: "14px", fontWeight: 600, cursor: "pointer" }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PnLBeddingsCatalog() {
  const { products, categories, loaded, saveProducts, saveCategories } = useCatalog();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [showGate, setShowGate] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const cart = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [adminEntryVisible, setAdminEntryVisible] = useState(
    typeof window !== "undefined" && window.location.hash === "#admin"
  );

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === "#admin") setAdminEntryVisible(true);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => setSignedIn(!!user));
    return unsub;
  }, []);

  // Each time someone opens the site, products are shown in a fresh random
  // order (stable while they browse) instead of always the same order —
  // so nobody has to manually reshuffle products in Admin.
  const shuffleSeed = useRef(Math.random());
  const orderedProducts = useMemo(() => {
    if (!products) return [];
    const seed = shuffleSeed.current;
    const hash = (str) => {
      let h = 0;
      for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
      return h / 4294967295;
    };
    return [...products].sort((a, b) => hash(a.id + seed) - hash(b.id + seed));
  }, [products]);

  const filtered = useMemo(() => {
    if (!orderedProducts.length) return [];
    return orderedProducts.filter((p) => {
      const matchesCat = category === "All" || p.category === category;
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.desc.toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [orderedProducts, search, category]);

  const lines = useMemo(() => cartLines(cart.items, products || []), [cart.items, products]);
  const cartCount = lines.filter((l) => !l.unavailable).reduce((n, l) => n + l.qty, 0);
  const handleAddToCart = (product, variant) => cart.add(product.id, variant.id);

  const handleOrder = (product, variant) => {
    const msg = `Hello P&L Beddings! I'd like to order:\n\n*${product.name}* (${variant.label})\nCategory: ${product.category}\nPrice: ${formatUGX(variant.price)}\n\nPlease confirm availability and delivery details.`;
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
  };

  const allCategories = ["All", ...(categories || [])];

  return (
    <div style={{ fontFamily: "'Inter', sans-serif", background: "#F7F2EA", minHeight: "100%", color: "#2B2826" }}>
      <style>{`
        * { box-sizing: border-box; }
        .hero-row { display: flex; align-items: center; flex-wrap: wrap; gap: 28px 40px; }
        .hero-text { flex: 1 1 320px; min-width: 0; }
        .hero-video { flex: 0 0 auto; margin-left: auto; }
        @media (max-width: 640px) { .hero-video { margin-left: 0; } }
        input:focus, select:focus, textarea:focus, button:focus-visible {
          outline: 2px solid #3D5A6C;
          outline-offset: 1px;
        }
        @media (prefers-reduced-motion: reduce) {
          * { transition: none !important; }
        }
      `}</style>

      <header style={{ background: "#2B2826", color: "#F7F2EA", padding: "48px 24px 40px", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, opacity: 0.06 }}>
          <svg width="100%" height="100%" preserveAspectRatio="none">
            <pattern id="weave" width="14" height="14" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="14" y2="14" stroke="#F7F2EA" strokeWidth="0.6" />
              <line x1="14" y1="0" x2="0" y2="14" stroke="#F7F2EA" strokeWidth="0.6" />
            </pattern>
            <rect width="100%" height="100%" fill="url(#weave)" />
          </svg>
        </div>
        <div className="hero-row" style={{ maxWidth: "880px", margin: "0 auto", position: "relative" }}>
          <div className="hero-text">
          <div style={{ display: "inline-block", fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: "#C97B63", fontWeight: 700, marginBottom: "12px" }}>
            Kampala, Uganda
          </div>
          <h1 style={{ margin: "0 0 12px", fontFamily: "'Fraunces', serif", fontSize: "clamp(32px, 6vw, 48px)", fontWeight: 700, lineHeight: 1.1 }}>
            P&amp;L Beddings
          </h1>
          <p style={{ margin: 0, fontSize: "16px", color: "#D9D2C4", maxWidth: "520px", lineHeight: 1.6 }}>
            Bedsheets, duvets, towels and more — browse the catalog, then order straight to WhatsApp. No accounts, no waiting.
          </p>
          </div>
          <div className="hero-video">
            <VideoSlideshow />
          </div>
        </div>
      </header>

      <div style={{ maxWidth: "1080px", margin: "0 auto", padding: "28px 24px 0" }}>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", marginBottom: "18px" }}>
          <div style={{ position: "relative", flex: "1 1 240px" }}>
            <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "#9C9385" }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              style={{ width: "100%", padding: "11px 12px 11px 36px", borderRadius: "10px", border: "1px solid #E4DCCB", fontSize: "14px", background: "#FFFFFF", boxSizing: "border-box" }}
            />
          </div>
          {adminEntryVisible && (
            <button
              onClick={() => (signedIn ? setShowAdmin(true) : setShowGate(true))}
              style={{ display: "flex", alignItems: "center", gap: "6px", background: "transparent", border: "1px solid #E4DCCB", borderRadius: "10px", padding: "10px 14px", fontSize: "13px", fontWeight: 600, color: "#6B6459", cursor: "pointer", whiteSpace: "nowrap" }}
            >
              <Lock size={14} /> Admin
            </button>
          )}
        </div>

        <div style={{ display: "flex", gap: "8px", overflowX: "auto", paddingBottom: "20px" }}>
          {allCategories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              style={{
                flexShrink: 0,
                background: category === c ? "#3D5A6C" : "#FFFFFF",
                color: category === c ? "#F7F2EA" : "#2B2826",
                border: "1px solid " + (category === c ? "#3D5A6C" : "#E4DCCB"),
                borderRadius: "20px",
                padding: "8px 16px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <main style={{ maxWidth: "1080px", margin: "0 auto", padding: "0 24px 60px" }}>
        {!loaded && <div style={{ textAlign: "center", padding: "60px 0", color: "#9C9385" }}>Loading catalog...</div>}

        {loaded && filtered.length === 0 && (
          <div style={{ textAlign: "center", padding: "60px 0", color: "#9C9385" }}>
            <Package size={32} style={{ marginBottom: "10px" }} />
            <div style={{ fontSize: "15px" }}>No products match that search.</div>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "18px" }}>
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} onOrder={handleOrder} onAddToCart={handleAddToCart} />
          ))}
        </div>
      </main>

      <footer style={{ borderTop: "1px solid #E4DCCB", padding: "20px 24px", textAlign: "center", fontSize: "12.5px", color: "#9C9385" }}>
        P&amp;L Beddings · Kampala, Uganda · Orders confirmed via WhatsApp
      </footer>

      <CartButton count={cartCount} onClick={() => setCartOpen(true)} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lines={lines}
        onQty={cart.setQty}
        onRemove={cart.remove}
        onClear={cart.clear}
        whatsappNumber={WHATSAPP_NUMBER}
      />
      {showGate && (
        <AdminGate onSuccess={() => { setShowGate(false); setShowAdmin(true); }} onClose={() => setShowGate(false)} />
      )}
      {showAdmin && products && categories && (
        <AdminPanel
          products={products}
          categories={categories}
          onSaveProducts={saveProducts}
          onSaveCategories={saveCategories}
          onClose={() => setShowAdmin(false)}
          onSignOut={() => { signOut(auth); setShowAdmin(false); }}
        />
      )}
    </div>
  );
}
