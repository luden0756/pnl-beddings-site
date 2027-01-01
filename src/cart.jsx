import { useState, useEffect } from "react";
import { ShoppingCart, X, Minus, Plus, Trash2, MessageCircle } from "lucide-react";

const CART_KEY = "pnl:cart";

function formatUGX(n) {
  return "UGX " + Number(n).toLocaleString("en-UG");
}

// The cart only remembers WHICH product/variant and HOW MANY. Names and prices
// are looked up from the live catalog every time, so a price change in Admin
// is always reflected and deleted products quietly drop out.
export function useCart() {
  const [items, setItems] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(parsed)
        ? parsed.filter((i) => i && i.productId && i.variantId && i.qty > 0)
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // storage unavailable: the cart still works for this visit
    }
  }, [items]);

  const same = (a, productId, variantId) => a.productId === productId && a.variantId === variantId;

  const add = (productId, variantId) =>
    setItems((prev) => {
      const i = prev.findIndex((x) => same(x, productId, variantId));
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], qty: Math.min(next[i].qty + 1, 99) };
        return next;
      }
      return [...prev, { productId, variantId, qty: 1 }];
    });

  const setQty = (productId, variantId, qty) =>
    setItems((prev) =>
      qty <= 0
        ? prev.filter((x) => !same(x, productId, variantId))
        : prev.map((x) => (same(x, productId, variantId) ? { ...x, qty: Math.min(qty, 99) } : x))
    );

  const remove = (productId, variantId) =>
    setItems((prev) => prev.filter((x) => !same(x, productId, variantId)));

  const clear = () => setItems([]);

  return { items, add, setQty, remove, clear };
}

export function cartLines(items, products) {
  const lines = [];
  items.forEach((item) => {
    const product = products.find((p) => p.id === item.productId);
    const variant = product && product.variants.find((v) => v.id === item.variantId);
    if (!product || !variant) return;
    const unavailable = variant.stock === "out";
    lines.push({
      product,
      variant,
      qty: item.qty,
      unavailable,
      lineTotal: unavailable ? 0 : variant.price * item.qty,
    });
  });
  return lines;
}

export function CartButton({ count, onClick }) {
  if (count <= 0) return null;
  return (
    <button
      onClick={onClick}
      aria-label={"Open cart, " + count + " item" + (count === 1 ? "" : "s")}
      style={{
        position: "fixed",
        right: "18px",
        bottom: "18px",
        zIndex: 40,
        display: "flex",
        alignItems: "center",
        gap: "8px",
        background: "#3D5A6C",
        color: "#F7F2EA",
        border: "none",
        borderRadius: "999px",
        padding: "13px 18px",
        fontSize: "14px",
        fontWeight: 700,
        cursor: "pointer",
        boxShadow: "0 8px 22px rgba(43,40,38,0.28)",
      }}
    >
      <ShoppingCart size={18} />
      Cart
      <span
        style={{
          background: "#C97B63",
          color: "#FFFFFF",
          borderRadius: "999px",
          minWidth: "22px",
          height: "22px",
          padding: "0 6px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "12px",
        }}
      >
        {count}
      </span>
    </button>
  );
}

const fieldStyle = {
  display: "block",
  width: "100%",
  padding: "10px 12px",
  borderRadius: "8px",
  border: "1px solid #E4DCCB",
  fontSize: "14px",
  fontFamily: "'Inter', sans-serif",
  color: "#2B2826",
  background: "#FFFFFF",
  boxSizing: "border-box",
};

const stepBtn = {
  width: "28px",
  height: "28px",
  borderRadius: "8px",
  border: "1px solid #E4DCCB",
  background: "#FFFFFF",
  color: "#2B2826",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  padding: 0,
};

export function CartDrawer({ open, onClose, lines, onQty, onRemove, onClear, whatsappNumber }) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");

  if (!open) return null;

  const available = lines.filter((l) => !l.unavailable);
  const total = available.reduce((sum, l) => sum + l.lineTotal, 0);

  const sendOrder = () => {
    if (available.length === 0) return;
    const list = available
      .map(
        (l, i) =>
          `${i + 1}. *${l.product.name.trim()}* (${l.variant.label.trim()}) x${l.qty} - ${formatUGX(l.lineTotal)}`
      )
      .join("\n");
    let msg = `Hello P&L Beddings! I'd like to order:\n\n${list}\n\n*Total: ${formatUGX(total)}*`;
    if (name.trim()) msg += `\n\nName: ${name.trim()}`;
    if (location.trim()) msg += `\nDelivery location: ${location.trim()}`;
    msg += "\n\nPlease confirm availability and delivery details.";
    window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(43,40,38,0.55)", zIndex: 60, display: "flex", justifyContent: "flex-end" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#F7F2EA",
          width: "min(420px, 100vw)",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          boxShadow: "-10px 0 30px rgba(43,40,38,0.2)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 20px", borderBottom: "1px solid #E4DCCB" }}>
          <h3 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontSize: "20px", color: "#2B2826" }}>Your cart</h3>
          <button onClick={onClose} aria-label="Close cart" style={{ background: "none", border: "none", cursor: "pointer", color: "#6B6459" }}>
            <X size={22} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>
          {lines.length === 0 ? (
            <p style={{ color: "#6B6459", fontSize: "14px" }}>Your cart is empty. Add something you like!</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {lines.map((l) => (
                <div
                  key={l.product.id + l.variant.id}
                  style={{ display: "flex", gap: "12px", background: "#FFFFFF", border: "1px solid #E4DCCB", borderRadius: "12px", padding: "10px", opacity: l.unavailable ? 0.6 : 1 }}
                >
                  <div
                    style={{
                      width: "64px",
                      height: "64px",
                      borderRadius: "8px",
                      flexShrink: 0,
                      background: l.product.image ? `center / cover no-repeat url(${l.product.image})` : l.product.swatch || "#E4DCCB",
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "13.5px", fontWeight: 600, color: "#2B2826", lineHeight: 1.3 }}>{l.product.name}</div>
                    <div style={{ fontSize: "12px", color: "#6B6459", marginTop: "2px" }}>{l.variant.label}</div>
                    {l.unavailable ? (
                      <div style={{ fontSize: "12px", color: "#A14B3F", marginTop: "6px", fontWeight: 600 }}>Out of stock - not included in your order</div>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <button aria-label="Decrease quantity" style={stepBtn} onClick={() => onQty(l.product.id, l.variant.id, l.qty - 1)}>
                            <Minus size={14} />
                          </button>
                          <span style={{ minWidth: "18px", textAlign: "center", fontSize: "14px", fontWeight: 600 }}>{l.qty}</span>
                          <button aria-label="Increase quantity" style={stepBtn} onClick={() => onQty(l.product.id, l.variant.id, l.qty + 1)}>
                            <Plus size={14} />
                          </button>
                        </div>
                        <span style={{ fontFamily: "'Fraunces', serif", fontSize: "14.5px", fontWeight: 600, color: "#3D5A6C" }}>{formatUGX(l.lineTotal)}</span>
                      </div>
                    )}
                  </div>
                  <button
                    aria-label={"Remove " + l.product.name}
                    onClick={() => onRemove(l.product.id, l.variant.id)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "#9C9385", alignSelf: "flex-start", padding: "2px" }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {lines.length > 0 && (
          <div style={{ borderTop: "1px solid #E4DCCB", padding: "16px 20px 20px", background: "#FFFFFF" }}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name (optional)"
              style={{ ...fieldStyle, marginBottom: "8px" }}
            />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Delivery location (optional)"
              style={{ ...fieldStyle, marginBottom: "14px" }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "12px" }}>
              <span style={{ fontSize: "14px", color: "#6B6459" }}>Total</span>
              <span style={{ fontFamily: "'Fraunces', serif", fontSize: "22px", fontWeight: 700, color: "#2B2826" }}>{formatUGX(total)}</span>
            </div>
            <button
              onClick={sendOrder}
              disabled={available.length === 0}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                background: available.length === 0 ? "#E4DCCB" : "#3D5A6C",
                color: available.length === 0 ? "#9C9385" : "#F7F2EA",
                border: "none",
                borderRadius: "10px",
                padding: "13px",
                fontSize: "14.5px",
                fontWeight: 700,
                cursor: available.length === 0 ? "not-allowed" : "pointer",
              }}
            >
              <MessageCircle size={17} /> Send order on WhatsApp
            </button>
            <p style={{ margin: "8px 0 0", fontSize: "11.5px", color: "#9C9385", textAlign: "center" }}>
              We'll confirm availability and delivery with you on WhatsApp.
            </p>
            <button
              onClick={onClear}
              style={{ display: "block", margin: "10px auto 0", background: "none", border: "none", color: "#9C9385", fontSize: "12.5px", cursor: "pointer", textDecoration: "underline" }}
            >
              Clear cart
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
