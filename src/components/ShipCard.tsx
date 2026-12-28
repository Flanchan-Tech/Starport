import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import type { Ship } from "../types";
import { ShipImage } from "./ShipImage";
import { classNames, fmtInt } from "../lib/format";

interface ShipCardProps {
  ship: Ship;
  favorite?: boolean;
  onToggleFavorite?: (id: string) => void;
}

export function ShipCard({ ship, favorite = false, onToggleFavorite }: ShipCardProps) {
  const crew = ship.crewMax ?? ship.crewMin ?? 0;
  return (
    <article className={classNames("ship-card glass", favorite && "is-favorite")}>
      <Link to={`/ships/${ship.id}`} className="ship-card-main" aria-label={`查看 ${ship.name}`}>
        <div className="ship-card-media">
          <ShipImage ship={ship} />
        </div>
        <div className="ship-card-body">
          <div className="ship-card-top">
            <span className="ship-manu">{ship.manufacturerZh}</span>
            <span className="ship-size">{ship.sizeLabel}</span>
          </div>
          <h3 className="ship-card-name">{ship.name}</h3>
          <div className="ship-card-meta">
            <span>{ship.roleZh}</span>
            <i aria-hidden="true">·</i>
            <span>{fmtInt(ship.cargo)} SCU</span>
            <i aria-hidden="true">·</i>
            <span>{crew} 人</span>
          </div>
        </div>
      </Link>
      {onToggleFavorite && (
        <button
          type="button"
          className={classNames("ship-fav", favorite && "active")}
          aria-label={favorite ? `取消收藏 ${ship.name}` : `收藏 ${ship.name}`}
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(ship.id)}
        >
          <Star size={18} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      )}
    </article>
  );
}
