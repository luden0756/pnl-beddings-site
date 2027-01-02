import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Small silent product-video player that sits in the header beside the company
// name. Reads /videos/manifest.json, e.g.
// [{ "src": "/videos/nets.mp4", "title": "Bed nets", "poster": "/videos/nets.jpg" }]
// Videos play one after another and loop. With no videos listed, nothing shows.
export default function VideoSlideshow() {
  const [videos, setVideos] = useState([]);
  const [index, setIndex] = useState(0);
  const videoRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/videos/manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setVideos(data.filter((v) => v && typeof v.src === "string"));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Pause when scrolled out of view (saves mobile data and battery), resume when back.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !("IntersectionObserver" in window)) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        const v = videoRef.current;
        if (!v) return;
        if (entry.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [videos.length]);

  if (videos.length === 0) return null;

  const count = videos.length;
  const go = (i) => setIndex(((i % count) + count) % count);
  const current = videos[index];

  const navBtn = {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    background: "rgba(43,40,38,0.55)",
    color: "#F7F2EA",
    border: "none",
    borderRadius: "50%",
    width: "26px",
    height: "26px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    padding: 0,
  };

  return (
    <div
      ref={wrapRef}
      style={{
        position: "relative",
        width: "clamp(120px, 14vw, 150px)",
        aspectRatio: "9 / 16",
        borderRadius: "14px",
        overflow: "hidden",
        background: "#1F1D1B",
        boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
      }}
    >
      <video
        key={index}
        ref={videoRef}
        src={current.src}
        poster={current.poster}
        autoPlay
        muted
        playsInline
        loop={count === 1}
        preload="metadata"
        onEnded={() => count > 1 && go(index + 1)}
        onError={() => count > 1 && go(index + 1)}
        style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
      />

      {current.title && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            padding: "22px 8px 20px",
            background: "linear-gradient(transparent, rgba(31,29,27,0.8))",
            color: "#F7F2EA",
            fontSize: "11.5px",
            fontWeight: 600,
            textAlign: "center",
            pointerEvents: "none",
          }}
        >
          {current.title}
        </div>
      )}

      {count > 1 && (
        <>
          <button onClick={() => go(index - 1)} aria-label="Previous video" style={{ ...navBtn, left: "4px" }}>
            <ChevronLeft size={16} />
          </button>
          <button onClick={() => go(index + 1)} aria-label="Next video" style={{ ...navBtn, right: "4px" }}>
            <ChevronRight size={16} />
          </button>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: "7px", display: "flex", justifyContent: "center", gap: "5px" }}>
            {videos.map((_, i) => (
              <button
                key={i}
                onClick={() => go(i)}
                aria-label={"Go to video " + (i + 1)}
                style={{
                  width: i === index ? "14px" : "6px",
                  height: "6px",
                  borderRadius: "999px",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  background: i === index ? "#F7F2EA" : "rgba(247,242,234,0.5)",
                  transition: "width 0.2s ease",
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
