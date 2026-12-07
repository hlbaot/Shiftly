import { AppLocale } from "../enums/locale.enum";

export const APP_NAME = "Shiftly";
export const APP_TIMEZONE = "Asia/Seoul";
export const APP_CURRENCY = "KRW";

export const SUPPORTED_LOCALES = [AppLocale.EN, AppLocale.KO] as const;
export const DEFAULT_LOCALE = AppLocale.EN;

export const MAX_SHIFT_GROSS_MINUTES = 24 * 60;
export const MINUTES_PER_HOUR = 60;
