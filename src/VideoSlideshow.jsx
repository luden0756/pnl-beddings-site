import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from "lucide-react";

// Reads /videos/manifest.json, e.g.
// [{ "src": "/videos/duvets.mp4", "title": "Cozy duvets", "poster": "/videos/duvets.jpg" }]
// With no videos listed, nothing is shown on the page at all.
export default function VideoSlideshow() {
  const [videos, setVideos] = useState([]);
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const visibleRef = useRef(true);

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
        visibleRef.current = entry.isIntersecting;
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

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.muted = muted;
  }, [muted, index, videos.length]);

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
    width: "36px",
    height: "36px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    padding: 0,
  };

  return (
    <div style={{ maxWidth: "1080px", margin: "0 auto", padding: "28px 24px 0" }}>
      <h2 style={{ margin: "0 0 12px", textAlign: "center", fontFamily: "'Fraunces', serif", fontSize: "20px", color: "#2B2826" }}>
        See our products
      </h2>
      <div
        ref={wrapRef}
        style={{ position: "relative", maxWidth: "440px", margin: "0 auto", borderRadius: "16px", overflow: "hidden", background: "#2B2826" }}
      >
        <video
          key={index}
          ref={videoRef}
          src={current.src}
          poster={current.poster}
          autoPlay
          muted={muted}
          playsInline
          loop={count === 1}
          preload="metadata"
          onEnded={() => count > 1 && go(index + 1)}
          onError={() => count > 1 && go(index + 1)}
          style={{ display: "block", width: "100%", maxHeight: "72vh", objectFit: "contain", margin: "0 auto" }}
        />

        {current.title && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "28px 14px 34px", background: "linear-gradient(transparent, rgba(43,40,38,0.75))", color: "#F7F2EA", fontSize: "14px", fontWeight: 600, pointerEvents: "none" }}>
            {current.title}
          </div>
        )}

        <button
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Turn sound on" : "Turn sound off"}
          style={{ ...navBtn, top: "12px", right: "12px", transform: "none" }}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>

        {count > 1 && (
          <>
            <button onClick={() => go(index - 1)} aria-label="Previous video" style={{ ...navBtn, left: "10px" }}>
              <ChevronLeft size={20} />
            </button>
            <button onClick={() => go(index + 1)} aria-label="Next video" style={{ ...navBtn, right: "10px" }}>
              <ChevronRight size={20} />
            </button>
            <div style={{ position: "absolute", left: 0, right: 0, bottom: "12px", display: "flex", justifyContent: "center", gap: "6px" }}>
              {videos.map((_, i) => (
                <button
                  key={i}
                  onClick={() => go(i)}
                  aria-label={"Go to video " + (i + 1)}
                  style={{ width: i === index ? "20px" : "8px", height: "8px", borderRadius: "999px", border: "none", padding: 0, cursor: "pointer", background: i === index ? "#F7F2EA" : "rgba(247,242,234,0.5)", transition: "width 0.2s ease" }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
