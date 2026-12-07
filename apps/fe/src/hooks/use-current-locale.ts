import { useLocale } from "next-intl";
import type { AppLocale } from "@shiftly/shared";

export function useCurrentLocale(): AppLocale {
  return useLocale() as AppLocale;
}
