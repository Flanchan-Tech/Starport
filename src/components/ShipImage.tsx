import { useState } from "react";
import type { Ship } from "../types";
import { classNames } from "../lib/format";

interface ShipImageProps {
  ship: Pick<Ship, "name" | "imageLocal" | "image">;
  className?: string;
  loading?: "lazy" | "eager";
}

/**
 * Ship art with an offline-first chain: bundled WebP, remote Wiki CDN,
 * then a clean typographic fallback so a missing image never breaks a card.
 */
export function ShipImage({ ship, className, loading = "lazy" }: ShipImageProps) {
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const src = stage === 0 ? ship.imageLocal : stage === 1 && ship.image ? ship.image : "";

  if (stage === 2 || !src) {
    return (
      <div className={classNames("ship-img-fallback", className)} aria-label={`${ship.name} 暂无图片`}>
        <svg viewBox="0 0 120 64" width="88" height="47" fill="none" aria-hidden="true">
          <path d="M8 42 44 28 78 18 112 22 86 34 66 38 44 52 24 46Z" fill="currentColor" opacity=".18" />
          <path d="M8 42 44 28 78 18 112 22 86 34 66 38 44 52 24 46Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M48 36 70 27 82 30 64 38Z" fill="currentColor" opacity=".55" />
        </svg>
        <span>{ship.name}</span>
      </div>
    );
  }

  return (
    <img
      className={classNames("ship-img", className)}
      src={src}
      alt={ship.name}
      loading={loading}
      decoding="async"
      draggable={false}
      onError={() => setStage((s) => (s === 0 ? 1 : 2))}
    />
  );
}
