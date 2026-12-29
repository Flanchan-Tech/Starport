import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { classNames } from "../lib/format";

interface TopBarProps {
  title?: string;
  back?: boolean;
  overlay?: boolean;
  right?: ReactNode;
  onBack?: () => void;
}

export function TopBar({ title, back = false, overlay = false, right, onBack }: TopBarProps) {
  const navigate = useNavigate();
  const goBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (window.history.length > 1) navigate(-1);
    else navigate("/");
  };

  return (
    <header className={classNames("topbar", overlay && "overlay")}>
      {back ? (
        <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
      ) : (
        <Link to="/" className="icon-btn brand-btn" aria-label="回到首页">
          <BrandMark size={24} />
        </Link>
      )}
      {title ? (
        <div className={classNames("topbar-title", title === "星港" && "topbar-title-home")}>{title}</div>
      ) : (
        <div className="topbar-title" />
      )}
      <div className="topbar-right">{right}</div>
    </header>
  );
}
