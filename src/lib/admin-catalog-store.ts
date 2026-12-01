import { DEFAULT_TKPI_FOODS } from "@/lib/mock-fallback";
import type { TkpiFood } from "@/types/nutrition.types";

declare global {
  // eslint-disable-next-line no-var
  var __takarRuntimeTkpiCatalog: TkpiFood[] | undefined;
}

export function getRuntimeTkpiCatalog(): TkpiFood[] {
  if (!globalThis.__takarRuntimeTkpiCatalog) {
    globalThis.__takarRuntimeTkpiCatalog = DEFAULT_TKPI_FOODS.map((f) => ({
      ...f,
      aliases: [...f.aliases],
    }));
  }
  return globalThis.__takarRuntimeTkpiCatalog;
}

export function upsertRuntimeTkpiFood(food: TkpiFood): TkpiFood {
  const list = getRuntimeTkpiCatalog();
  const idx = list.findIndex((item) => item.id === food.id);
  if (idx >= 0) {
    list[idx] = food;
  } else {
    list.unshift(food);
  }
  return food;
}

export function deleteRuntimeTkpiFood(id: string): boolean {
  const list = getRuntimeTkpiCatalog();
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) return false;
  list.splice(idx, 1);
  return true;
}
