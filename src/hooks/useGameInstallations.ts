import { useCallback, useEffect, useState } from "react";
import {
  detectGameInstallations,
  errorMessage,
  inspectGameInstallation,
  withTimeout,
  type GameModeInfo,
} from "../lib/gameDesktop";
import { isTauriDesktop } from "../lib/platform";

/**
 * Shared installation discovery for the Windows game-tool pages.
 * Auto-selects LIVE (or the first detected mode) and accepts a manually
 * pasted directory after validating it through the Rust backend.
 */
export function useGameInstallations() {
  const [installations, setInstallations] = useState<GameModeInfo[]>([]);
  const [root, setRoot] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isTauriDesktop()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await withTimeout(
        detectGameInstallations(),
        15_000,
        "检测游戏目录超时（15 秒）。请点击「重新检测」，或直接粘贴游戏目录后点击「读取目录」。",
      );
      setInstallations(result.installations);
      setError(
        result.installations.length === 0
          ? "未在常见安装路径中找到《星际公民》。请在下方粘贴游戏目录（例如 E:\\Roberts Space Industries\\StarCitizen\\LIVE）。"
          : null,
      );
      setRoot((previous) => {
        if (previous && result.installations.some((item) => item.root === previous)) return previous;
        if (previous && result.installations.length === 0) return previous;
        const preferred =
          result.installations.find((item) => item.mode.toUpperCase() === "LIVE") ?? result.installations[0];
        return preferred?.root ?? previous;
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isTauriDesktop()) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [refresh]);

  const selectManual = useCallback(async (input: string) => {
    const info = await withTimeout(
      inspectGameInstallation(input.trim()),
      15_000,
      "读取游戏目录超时（15 秒），请确认路径可访问后重试。",
    );
    setInstallations((previous) => {
      const exists = previous.some((item) => item.root === info.root);
      return exists ? previous.map((item) => (item.root === info.root ? info : item)) : [...previous, info];
    });
    setRoot(info.root);
    setError(null);
  }, []);

  return { installations, root, setRoot, loading, error, setError, refresh, selectManual };
}
