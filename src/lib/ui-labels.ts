export const FREQUENCY_LABEL: Record<string, string> = {
  once: "একবার",
  daily: "প্রতিদিন",
  weekly: "প্রতি সপ্তাহে",
  monthly: "প্রতি মাসে",
};

export const PLAN_STATUS_LABEL: Record<string, string> = {
  active: "চালু",
  paused: "বন্ধ",
  completed: "সম্পন্ন",
};

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  pending: "অপেক্ষমাণ",
  sending: "পাঠানো হচ্ছে",
  sent: "পাঠানো হয়েছে",
  failed: "ব্যর্থ",
};

export function bnNumber(value: number) {
  return new Intl.NumberFormat("bn-BD").format(value);
}

export function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  return "কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।";
}
